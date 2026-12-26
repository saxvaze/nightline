import * as THREE from 'three';
import { Batcher } from '../world/Batcher';
import { CollisionWorld, type Box } from '../world/Collision';
import { LightPool, type Lamp } from '../world/LightPool';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import { PadField } from '../world/pads';
import { crate as crateShape, trainSeat } from '../world/props';
import { clamp, damp, pick, seeded } from '../world/random';
import { ScreenWall, screenMaterial } from '../world/screens';
import { SURF, Sculpt } from '../world/sculpt';
import { SignAtlas } from '../world/signs';
import { JP, LATIN, canvas, texture } from '../world/textures';
import { Weather } from '../world/Weather';
import type { GameMap } from './GameMap';
import { SNOW_FOG, TrainExterior } from './trainExterior';
import { TRAIN_SPEED, sectionAt, tunnelFactor, type Section } from './trainRoute';

export const CAR_LENGTH = 22, CAR_STEP = 23.6, HALF = 2.3, ROOF = 2.95;
/** Carriage order from the rear. The player walks towards -z. */
export const CARS = ['lounge', 'coach', 'dining', 'cargo', 'flatcar', 'engine'] as const;
export type CarName = (typeof CARS)[number];
export const carZ = (i: number) => -i * CAR_STEP - CAR_LENGTH / 2;

export class Door {
  open = false;
  locked = true;
  private slide = 0;
  private panels: THREE.Mesh[] = [];
  private box: Box;
  private lampMat = new THREE.MeshBasicMaterial();

  constructor(scene: THREE.Object3D, world: CollisionWorld, mat: THREE.Material, readonly z: number, private onUnlock: () => void) {
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.62, 2.12, 0.07);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.42), 3));
      const p = new THREE.Mesh(g, mat); p.position.set(s * 0.31, 1.06, z); this.panels.push(p); scene.add(p);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.09), this.lampMat); strip.position.x = -s * 0.24; p.add(strip);
    }
    this.box = world.add(0, 0, z, 1.24, 2.12, 0.16, { kind: 'metal' });
    this.tint();
  }

  unlock() {
    if (!this.locked) return;
    this.locked = false; this.box.walkable = true; this.tint(); this.onUnlock();
  }
  private tint() { this.lampMat.color.copy(hdr(this.locked ? '#ff2a3a' : '#38ffb0', 2.4)); }

  /** Opens by itself for anyone close, once unlocked. Returns true on the frame it starts to move. */
  update(dt: number, people: THREE.Vector3[]): boolean {
    const want = !this.locked && people.some((p) => Math.abs(p.z - this.z) < 2.6);
    const changed = want !== this.open;
    if (changed) { this.open = want; this.box.enabled = !want; }
    this.slide = damp(this.slide, this.open ? 1 : 0, 9, dt);
    this.panels.forEach((p, i) => { p.position.x = (i ? 1 : -1) * (0.31 + this.slide * 0.58); });
    return changed;
  }
}

export interface TrainMap extends GameMap {
  doors: Door[];
  /** Metres travelled. */
  distance: number;
  section: Section;
  /** 0..1: how dark it is right now. */
  dark: number;
  console: THREE.Vector3;
  /** True when that z is under a roof. */
  indoors(z: number): boolean;
  onDoor: () => void;
  /** Where the enemies are; unlocked doors open for them too. */
  people: THREE.Vector3[];
}

export function buildTrain(renderer: THREE.WebGLRenderer): TrainMap {
  const r = seeded(414);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SNOW_FOG);
  scene.environment = neonEnvironment(renderer, 'snow');
  scene.environmentIntensity = 0.32;
  const mats = makeMaterials({ wet: 0, rim: 0x16202e }), world = new CollisionWorld(), lights = new LightPool(9);
  const b = new Batcher(), signs = new SignAtlas(), wall = new ScreenWall();
  const hemi = new THREE.HemisphereLight(0x7f97c4, 0x3a3028, 0.85), moon = new THREE.DirectionalLight(0x9fbcf0, 0.35);
  moon.position.set(-55, 62, -35);
  const out = new TrainExterior();
  scene.add(out.sky, out.group, lights.group, hemi, moon);

  // ---- Shared pieces ------------------------------------------------------
  const frost = (() => {
    const [c, g] = canvas(512, 256), q = seeded(3);
    g.clearRect(0, 0, 512, 256);
    for (let i = 0; i < 2600; i++) {
      const e = Math.pow(q(), 2.6) * 70, side = Math.floor(q() * 4), t = q();
      const x = side < 2 ? t * 512 : side === 2 ? e : 512 - e, y = side === 0 ? e * 0.7 : side === 1 ? 256 - e * 1.2 : t * 256;
      g.fillStyle = `rgba(200,222,255,${0.05 + q() * 0.13})`; g.beginPath(); g.arc(x, y, 1 + q() * 6, 0, 7); g.fill();
    }
    return texture(c, true, true);
  })();
  const glass = new THREE.MeshStandardMaterial({ map: frost, vertexColors: true, transparent: true, roughness: 0.08, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.5 });
  /** Lamp covers. Unlike other glowing parts they fade with the power. */
  const fixture = new THREE.MeshBasicMaterial({ vertexColors: true });
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, kind: Box['kind'] = 'metal') => world.add(x, y, z, w, h, d, { kind });

  const props = new Sculpt();
  /** Panelling of one window bay in a passenger carriage. Everything stays within 12 cm of the wall. */
  const bay = (s: number, z: number, len: number, panel: number, cloth: number) => {
    const X = s * HALF, on = (d: number) => X - s * d, dark = new THREE.Color(panel).multiplyScalar(0.62), light = new THREE.Color(panel).multiplyScalar(1.5), brass = 0xc2a266, open = len - 0.36;
    props.box(SURF.wood, 0x3d2618, on(0.02), 0.53, z, 0.05, 0.66, len - 0.04, { r: 0.012 }); for (const e of [-1, 1]) { props.box(SURF.satin, dark, on(0.045), 0.54, z + e * len * 0.245, 0.03, 0.5, len * 0.44, { r: 0.012 }); props.box(SURF.satin, light, on(0.058), 0.54, z + e * len * 0.245, 0.02, 0.36, len * 0.36, { r: 0.009 }); }
    props.box(SURF.chrome, brass, on(0.05), 0.875, z, 0.05, 0.022, len, { r: 0.008 }); props.box(SURF.satin, 0x15171b, on(0.05), 0.1, z, 0.09, 0.16, len - 0.1, { r: 0.02 }); for (let i = 0; i < 9; i++) props.box(SURF.metal, 0x5c5548, on(0.1), 0.1, z + (i / 8 - 0.5) * (len - 0.3), 0.012, 0.11, 0.05, { r: 0.003 });
    // Frame round the glass, rail and gathered curtains
    for (const y of [0.98, 2.1]) props.box(SURF.chrome, brass, on(0.012), y, z, 0.06, 0.035, open, { r: 0.01 }); for (const e of [-1, 1]) props.box(SURF.chrome, brass, on(0.012), 1.54, z + e * open / 2, 0.06, 1.12, 0.035, { r: 0.01 });
    props.rod(SURF.chrome, brass, on(0.09), 2.15, z, 0.011, len - 0.1, { axis: 'z', seg: 8 });
    for (const e of [-1, 1]) { for (let i = 0; i < 5; i++) props.add(new THREE.CylinderGeometry(0.03, 0.036, 1.14, 7, 1), SURF.cloth, new THREE.Color(cloth).multiplyScalar(i % 2 ? 0.8 : 1.1), { x: on(0.085 + (i % 2) * 0.018), y: 1.57, z: z + e * (open / 2 - 0.02 - i * 0.046) }); props.box(SURF.chrome, brass, on(0.1), 1.3, z + e * (open / 2 - 0.11), 0.08, 0.03, 0.26, { r: 0.01 }); }
    // Lamp on the post between two windows
    const zp = z - len / 2; props.box(SURF.chrome, brass, on(0.02), 1.72, zp, 0.05, 0.26, 0.09, { r: 0.02 }); props.limb(SURF.chrome, brass, [on(0.03), 1.66, zp], [on(0.1), 1.74, zp], [[0, 0.01, 0.01], [1, 0.01, 0.01]], { seg: 6, smooth: 1 }); b.cyl(fixture, on(0.105), 1.74, zp, 0.052, 0.13, { top: 0.034, seg: 12, color: hdr('#ffc27a', 1.5) });
    props.bake();
  };
  /** One rib and the wall beside it in a goods carriage. */
  const rib = (s: number, z: number, k: number) => {
    const X = s * HALF, on = (d: number) => X - s * d;
    props.box(SURF.metal, 0x5a6170, on(0.03), ROOF / 2, z, 0.08, ROOF, 0.2, { r: 0.012 }); props.box(SURF.satin, 0x6d7585, on(0.09), ROOF / 2, z, 0.05, ROOF - 0.1, 0.09, { r: 0.012 }); for (let i = 0; i < 6; i++) for (const e of [-1, 1]) props.rod(SURF.metal, 0x8a91a0, on(0.072), 0.3 + i * 0.46, z + e * 0.075, 0.013, 0.012, { axis: 'x', seg: 8 });
    props.box(SURF.metal, 0x767e8d, on(0.05), 1.18, z - 0.8, 0.05, 0.12, 1.4, { r: 0.012 }); for (let i = 0; i < 6; i++) props.box(SURF.rubber, 0x0a0b0e, on(0.078), 1.18, z - 0.25 - i * 0.22, 0.008, 0.05, 0.1, { r: 0.002 });
    props.box(SURF.satin, 0x2c313b, on(0.03), 0.16, z - 0.8, 0.05, 0.3, 1.42, { r: 0.012 }); if (k % 3 === 0) for (let i = 0; i < 9; i++) props.box(SURF.satin, i % 2 ? 0x15161a : 0xc9921c, on(0.06), 0.16, z - 0.2 - i * 0.15, 0.012, 0.2, 0.1, { r: 0.002, rx: 0.5 });
    if (k % 4 === 1) { props.box(SURF.satin, 0x8d95a5, on(0.09), 1.72, z - 0.8, 0.16, 0.56, 0.44, { r: 0.02 }); props.box(SURF.satin, 0xc9921c, on(0.172), 1.86, z - 0.8, 0.006, 0.12, 0.14, { r: 0.002 }); props.box(SURF.glow, hdr(k % 8 === 1 ? '#4dff9d' : '#ffb020', 2.2), on(0.174), 1.6, z - 0.9, 0.006, 0.03, 0.03, { r: 0.002 }); props.rod(SURF.metal, 0x6b717d, on(0.08), 2.45, z - 0.8, 0.022, 0.9, { seg: 8 }); }
    props.bake();
  };
  const shell = (zc: number, o: { trim: number; panel: number; floor: number; windows: boolean; len?: number }) => {
    const L = o.len ?? CAR_LENGTH, z0 = zc + L / 2;
    b.box(mats.metal, 0, -0.35, zc, HALF * 2 + 0.36, 0.35, L, { color: 0x2a2d35 });
    b.box(o.windows ? mats.matte : mats.sheet, 0, -0.006, zc, HALF * 2, 0.01, L, { color: o.floor });
    for (let z = z0 - (L / 8) * (o.windows ? 1 : 0.5); z > z0 - L + 0.4; z -= L / 8) b.box(o.windows ? mats.matte : mats.metal, 0, ROOF - 0.06, z, HALF * 2, 0.06, o.windows ? 0.12 : 0.2, { color: o.windows ? 0x4a2f1e : 0x565e6d });
    b.box(mats.matte, 0, 0.004, zc, 1.15, 0.006, L, { color: o.trim });
    b.box(mats.matte, 0, ROOF, zc, HALF * 2 + 0.3, 0.16, L, { color: 0x4a4d55 });
    b.box(mats.metal, 0, ROOF + 0.16, zc, HALF * 1.7, 0.2, L, { color: 0x8b92a2 });
    for (const s of [-1, 1]) {
      const X = s * (HALF + 0.08);
      if (o.windows) {
        b.box(mats.paint, X, 0, zc, 0.16, 0.92, L, { color: o.panel }); b.box(mats.paint, X, 2.12, zc, 0.16, ROOF - 2.12, L, { color: o.panel });
        b.box(mats.chrome, X - s * 0.1, 0.92, zc, 0.12, 0.04, L, { color: 0xb8a27c });
        for (let i = 0; i <= 8; i++) b.box(mats.paint, X, 0.92, z0 - i * (L / 8), 0.17, 1.2, 0.34, { color: o.panel });
        for (let i = 0; i < 8; i++) b.panel(glass, X, 1.52, z0 - (i + 0.5) * (L / 8), L / 8, 1.2, { ry: Math.PI / 2, color: 0x9fb4d0 });
        for (let i = 0; i < 8; i++) bay(s, z0 - (i + 0.5) * (L / 8), L / 8, o.panel, o.trim);
        b.box(mats.matte, s * (HALF - 0.09), ROOF - 0.24, zc, 0.18, 0.1, L, { color: 0x4a2f1e }); b.box(mats.chrome, s * 0.6, 0.006, zc, 0.03, 0.008, L, { color: 0xb8a27c });
      } else {
        b.box(mats.sheet, X, 0, zc, 0.16, ROOF, L, { color: new THREE.Color(o.panel).multiplyScalar(1.5) });
        let k = 0; for (let z = z0 - 0.8; z > z0 - L + 0.9; z -= 1.6) rib(s, z, k++ + (s > 0 ? 2 : 0));
        for (const [dx, dy, q, c] of [[0.12, 0.2, 0.05, 0x8f6a34], [0.25, 0.14, 0.035, 0x5d6675], [0.34, 0.12, 0.025, 0x7a3a34]] as const) { const g = new THREE.CylinderGeometry(q, q, L - 0.4, 10); g.rotateX(Math.PI / 2); b.geo(mats.metal, g, s * (HALF - dx), ROOF - dy, zc, { color: c }); }
      }
      solid(X + s * 0.1, 0, zc, 0.36, 3.3, L);
      b.box(fixture, s * (HALF - 0.06), ROOF - 0.1, zc, 0.05, 0.03, L - 0.6, { color: hdr(o.windows ? '#ffcf94' : '#bcd6ff', 1.7) });
    }
    solid(0, ROOF, zc, 5, 0.4, L);
  };
  const endWall = (z: number, color: number) => {
    for (const s of [-1, 1]) { b.box(mats.paint, s * (0.62 + (HALF - 0.62) / 2), 0, z, HALF - 0.62, ROOF, 0.16, { color }); solid(s * (0.62 + (HALF - 0.62) / 2 + 0.1), 0, z, HALF - 0.42, 3.1, 0.2); b.box(mats.metal, s * 0.66, 0, z, 0.08, 2.18, 0.24, { color: 0x868d9c }); }
    b.box(mats.paint, 0, 2.14, z, 1.24, ROOF - 2.14, 0.16, { color }); b.box(mats.metal, 0, 2.12, z, 1.4, 0.08, 0.24, { color: 0x868d9c }); solid(0, 2.14, z, 1.24, 0.96, 0.2);
  };
  const lampRow = (zc: number, color: string, power: number, n = 3, flicker = 0): Lamp[] => {
    const list: Lamp[] = [];
    for (let i = 0; i < n; i++) {
      const z = zc + CAR_LENGTH / 2 - ((i + 0.5) * CAR_LENGTH) / n;
      b.box(fixture, 0, ROOF - 0.04, z, 0.5, 0.04, 2.6, { color: hdr(color, 1.5) });
      list.push(lights.add({ x: 0, y: ROOF - 0.75, z, color, power, range: 11, flicker }));
    }
    return list;
  };

  // Door-top display, redrawn a few times a second with the line ahead.
  const [board, bg] = canvas(1024, 160), boardTex = texture(board, true, false);
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex }); boardMat.color.setScalar(1.7);
  const boardAt = (z: number, facing: 1 | -1) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.3), boardMat); p.position.set(0, 2.52, z + facing * 0.1); if (facing < 0) p.rotation.y = Math.PI; scene.add(p); };
  const NAMES = { snow: ['OPEN SNOW', '雪原'], bridge: ['BRIDGE', '鉄橋'], tunnel: ['TUNNEL', '隧道'] } as const;
  const drawBoard = (sec: Section) => {
    bg.fillStyle = '#0a0704'; bg.fillRect(0, 0, 1024, 160);
    const metres = Math.ceil(sec.remaining / 10) * 10, soon = sec.remaining < 220, [en, jp] = NAMES[sec.next];
    bg.fillStyle = soon ? '#ff5a3a' : '#ffb84a'; bg.textBaseline = 'middle';
    bg.font = `700 84px ${JP}`; bg.fillText(jp, 24, 84); bg.font = `700 80px ${LATIN}`; bg.fillText(en, 240, 86, 480); bg.textAlign = 'right'; bg.fillText(`${metres} m`, 1000, 86); bg.textAlign = 'left';
    boardTex.needsUpdate = true;
  };

  // ---- Gangways and doors -------------------------------------------------
  const doors: Door[] = [];
  let onDoor = () => {};
  const nav = () => navGrid.rebuild();
  const colors = [0x33524c, 0x33524c, 0x5a2e2c, 0x4a505d, 0x4a505d, 0x3c4350];
  for (let i = 0; i < CARS.length; i++) {
    const front = carZ(i) - CAR_LENGTH / 2, rear = carZ(i) + CAR_LENGTH / 2;
    if (CARS[i] !== 'flatcar') {
      endWall(rear - 0.1, colors[i]); boardAt(rear - 0.1, -1);
      if (i < CARS.length - 1) { endWall(front + 0.1, colors[i]); boardAt(front + 0.1, 1); }
    }
    if (i === CARS.length - 1) continue;
    const gz = front - 0.8, covered = CARS[i] !== 'flatcar' && CARS[i + 1] !== 'flatcar';
    b.box(mats.metal, 0, -0.14, gz, 1.5, 0.14, 1.7, { color: 0x5c6371 });
    for (const s of [-1, 1]) {
      if (covered) for (let k = 0; k < 8; k++) b.box(mats.rubber, s * (0.82 + (k % 2) * 0.05), 0, gz + 0.7 - k * 0.2, 0.12, 2.4, 0.12, { color: 0x191b20 });
      else { b.box(mats.metal, s * 0.76, 0, gz, 0.05, 1.05, 1.6, { color: 0xc9a02c }); }
      world.add(s * 0.95, 0, gz, 0.34, 4, 1.7, { bulletproof: covered, kind: 'metal' });
    }
    if (covered) for (let k = 0; k < 8; k++) b.box(mats.rubber, 0, 2.36 + (k % 2) * 0.05, gz + 0.7 - k * 0.2, 1.8, 0.12, 0.12, { color: 0x191b20 });
    // The flatcar has no front wall, so its door sits on the engine instead.
    doors.push(new Door(scene, world, mats.metal, CARS[i] === 'flatcar' ? carZ(i + 1) + CAR_LENGTH / 2 - 0.1 : front + 0.1, nav));
  }
  { const z = carZ(0) + CAR_LENGTH / 2 - 0.1; solid(0, 0, z, 1.3, 3, 0.2); b.box(mats.metal, 0, 0, z, 1.24, 2.14, 0.08, { color: 0x4a4f5a }); b.box(mats.glow, 0, 1.0, z - 0.05, 0.9, 0.05, 0.02, { color: hdr('#ff2a3a', 2) }); }

  // ---- 0 and 1: passenger carriages ---------------------------------------
  const seat = (x: number, z: number, back: number, color: number, w = 1.2) => {
    trainSeat(props, x, z, back, color, w);
    solid(x, 0, z, w, 0.46, 0.52, 'soft'); solid(x, 0, z + back * 0.29, w, 1.22, 0.16, 'soft');
  };
  const luggage = (zc: number) => {
    for (const s of [-1, 1]) {
      for (const k of [0, 1]) b.box(mats.chrome, s * (HALF - 0.12 - k * 0.38), 2.2, zc, 0.03, 0.03, CAR_LENGTH - 1.4, { color: 0xb8a27c });
      for (let z = -9; z < 9; z += 1.1 + r() * 2) if (r() < 0.6) b.box(mats.matte, s * (HALF - 0.34), 2.22, zc + z, 0.4, 0.22 + r() * 0.2, 0.5 + r() * 0.4, { color: pick(r, [0x6b3b2a, 0x2c3f55, 0x54575f, 0x7d6a3a, 0x3c5a45]) });
    }
  };
  const poster = (x: number, z: number, ry: number, seed: number) => { b.box(mats.metal, x - Math.sin(ry) * 0.02, 0.98, z, 0.04, 1.08, 0.62); wall.add(x + Math.sin(ry) * 0.05, 1.52, z, 0.5, 1.0, ry, seed); };
  for (const i of [0, 1]) {
    const zc = carZ(i), color = i ? 0x2c4a6e : 0x6e2430;
    shell(zc, { trim: i ? 0x2a3a52 : 0x5a2028, panel: 0x2f4a46, floor: 0x5b4636, windows: true }); luggage(zc);
    lampRow(zc, '#ffd3a0', 15);
    for (let k = 0; k < 7; k++) {
      const z = zc + 8.4 - k * 2.75;
      for (const s of [-1, 1]) {
        if ((k * 3 + (s > 0 ? 1 : 0) + i) % 5 === 4) continue;
        seat(s * 1.62, z + 0.55, 1, color); seat(s * 1.62, z - 0.95, -1, color);
        if (r() < 0.6) { b.box(mats.matte, s * 1.75, 0.68, z - 0.2, 0.9, 0.05, 0.5, { color: 0x4d382a }); b.cyl(mats.glow, s * 2.05, 0.73, z - 0.2, 0.05, 0.14, { seg: 8, color: hdr('#ffc27a', 2.4) }); solid(s * 1.75, 0.6, z - 0.2, 0.9, 0.14, 0.5); }
      }
    }
    for (const s of [-1, 1]) poster(s * (HALF - 0.05), zc + s * 10.4, s * -Math.PI / 2, 20 + i * 2 + s);
  }

  // ---- 2: dining car ------------------------------------------------------
  {
    const zc = carZ(2);
    shell(zc, { trim: 0x3a1518, panel: 0x4c1f22, floor: 0x3a2a22, windows: true }); lampRow(zc, '#ffb26b', 17);
    b.box(mats.matte, 1.05, 0, zc + 1, 0.5, 1.02, 9.5, { color: 0x4a2a1c }); b.box(mats.chrome, 1.02, 1.02, zc + 1, 0.72, 0.05, 9.7, { color: 0xc8a56a }); b.box(mats.glow, 0.78, 0.12, zc + 1, 0.02, 0.05, 9.4, { color: hdr('#ff7a3a', 2.4) });
    solid(1.05, 0, zc + 1, 0.62, 1.08, 9.6);
    b.box(mats.matte, 2.12, 0, zc + 1, 0.34, 2.1, 7.4, { color: 0x3a2018 }); solid(2.12, 0, zc + 1, 0.34, 2.1, 7.4);
    for (let y = 0; y < 3; y++) { b.box(mats.glow, 1.94, 0.98 + y * 0.42, zc + 1, 0.02, 0.02, 7.2, { color: hdr('#ffc27a', 2.2) }); for (let k = 0; k < 24; k++) if (r() < 0.8) b.cyl(mats.darkGlass, 1.92, 0.62 + y * 0.42, zc + 4.4 - k * 0.3, 0.045, 0.28, { top: 0.018, seg: 8, color: pick(r, [0x9affc0, 0xffc890, 0xffffff, 0xff9a9a]) }); }
    for (let k = 0; k < 6; k++) { const z = zc + 5 - k * 1.6; b.cyl(mats.chrome, 0.42, 0, z, 0.04, 0.66, { color: 0xb8a27c }); b.cyl(mats.matte, 0.42, 0.66, z, 0.19, 0.08, { seg: 14, color: 0x8a2a2c }); }
    for (let k = 0; k < 6; k++) {
      const z = zc + 8.6 - k * 3.3;
      if (k === 3) continue;
      seat(-1.72, z + 0.85, 1, 0x7a2a2c, 1.0); seat(-1.72, z - 0.85, -1, 0x7a2a2c, 1.0);
      b.box(mats.matte, -1.72, 0.72, z, 1.0, 0.05, 0.8, { color: 0xeee6d6 }); b.box(mats.metal, -1.72, 0, z, 0.1, 0.72, 0.1, { color: 0x3a3226 }); solid(-1.72, 0.66, z, 1.0, 0.12, 0.8);
      b.cyl(mats.glow, -2.0, 0.77, z, 0.08, 0.2, { top: 0.05, seg: 12, color: hdr('#ff9a4a', 2.6) }); b.cyl(mats.chrome, -1.5, 0.77, z + 0.15, 0.13, 0.015, { seg: 16, color: 0xe8e8ea });
      if (k % 2 === 0) lights.add({ x: -1.8, y: 1.2, z, color: '#ff9a52', power: 6, range: 5 });
    }
    const s = signs.add('食堂車 HAKUGIN', '#ffb052', { size: 64 }); signs.place(b, mats.metal, s, 1.0, 2.62, zc - 5.4, 0.36, 0, 0.1);
  }

  // ---- 3: cargo -----------------------------------------------------------
  const crate = (x: number, z: number, w: number, h: number, d: number, color: number, y = 0) => {
    crateShape(props, h > 1.95 && d > 2.5 ? 'container' : color === 0x7a4a2a ? 'wood' : 'case', x, y, z, w, h, d, color);
    solid(x, y, z, w, h, d);
  };
  {
    const zc = carZ(3);
    shell(zc, { trim: 0x8a6a1a, panel: 0x5a6272, floor: 0x3c4049, windows: false }); lampRow(zc, '#c9dcff', 34, 3, 0.35);
    crate(-1.5, zc + 7.6, 1.5, 1.2, 1.6, 0x35604f); crate(1.45, zc + 6.4, 1.6, 2.0, 1.8, 0x7a4a2a); crate(-1.6, zc + 3.4, 1.3, 1.15, 2.2, 0x55606f); crate(-1.6, zc + 3.6, 1.0, 0.7, 1.1, 0x7a4a2a, 1.15);
    crate(1.5, zc + 1.6, 1.5, 1.2, 1.5, 0x35604f); crate(-1.55, zc - 1.8, 1.4, 1.9, 1.7, 0x55606f); crate(1.6, zc - 3.6, 1.3, 1.15, 2.4, 0x7a4a2a); crate(-1.4, zc - 6.4, 1.7, 1.2, 1.3, 0x35604f); crate(1.5, zc - 8.4, 1.5, 1.7, 1.3, 0x55606f);
    const o = signs.add('ORISON 貨物', '#cfe6ff', { size: 60, plate: '#10141c' });
    signs.place(b, mats.metal, o, -HALF + 0.08, 2.2, zc + 0.6, 0.42, Math.PI / 2, 0.05); signs.place(b, mats.metal, o, HALF - 0.08, 2.35, zc - 0.6, 0.42, Math.PI / 2, 0.05);
  }

  // ---- 4: open flatcar ----------------------------------------------------
  const FC = carZ(4);
  {
    b.box(mats.metal, 0, -0.4, FC, 5.4, 0.4, CAR_LENGTH, { color: 0x3a3e48 }); b.box(mats.matte, 0, -0.01, FC, 5.3, 0.02, CAR_LENGTH, { color: 0x8d9bb0 });
    for (let z = 10.5; z > -11; z -= 1.5) b.box(mats.metal, 0, 0.0, FC + z, 5.3, 0.03, 0.14, { color: 0x596070 });
    for (const s of [-1, 1]) {
      b.box(mats.metal, s * 2.62, 0.95, FC, 0.06, 0.06, CAR_LENGTH, { color: 0xc9a02c }); b.box(mats.metal, s * 2.62, 0.5, FC, 0.04, 0.04, CAR_LENGTH, { color: 0xc9a02c });
      for (let z = 10.8; z >= -10.8; z -= 2.4) b.box(mats.metal, s * 2.62, 0, FC + z, 0.07, 1.0, 0.07, { color: 0xc9a02c });
      for (const z of [8, 0, -8]) { b.box(mats.glow, s * 2.62, 1.02, FC + z, 0.12, 0.12, 0.3, { color: hdr('#ffb35a', 4) }); lights.add({ x: s * 2.3, y: 1.6, z: FC + z, color: '#ffbf7a', power: 11, range: 8 }); }
      world.add(s * 2.85, 0, FC, 0.4, 5, CAR_LENGTH + 1.6, { bulletproof: false, kind: 'metal' });
      for (const z of [CAR_LENGTH / 2 + 0.5, -CAR_LENGTH / 2 - 0.5]) world.add(s * 1.9, 0, FC + z, 1.7, 5, 0.3, { bulletproof: false, kind: 'metal' });
    }
    // Nobody may leap onto the roofs of the next carriages.
    for (const z of [CAR_LENGTH / 2 + 0.5, -CAR_LENGTH / 2 - 0.5]) world.add(0, 2.4, FC + z, 5.6, 6, 0.3, { bulletproof: false });
    crate(-1.35, FC + 6.6, 2.0, 2.1, 3.2, 0x8a3a2a); crate(1.7, FC + 3.6, 1.5, 1.15, 1.6, 0x35604f); crate(1.45, FC - 0.6, 2.0, 2.1, 3.0, 0x2f4d6a); crate(-1.95, FC - 0.4, 1.1, 1.15, 1.5, 0x7a4a2a); crate(-1.4, FC - 5.6, 1.9, 1.2, 1.7, 0x55606f); crate(1.7, FC - 7.4, 1.4, 1.2, 1.6, 0x8a3a2a);
    for (const [x, y, z, w, d] of [[-1.35, 2.1, 6.6, 2.04, 3.24], [1.45, 2.1, -0.6, 2.04, 3.04], [1.7, 1.15, 3.6, 1.54, 1.64], [-1.4, 1.2, -5.6, 1.94, 1.74], [1.7, 1.2, -7.4, 1.44, 1.64]]) b.box(mats.matte, x, y, FC + z, w, 0.1, d, { color: 0xe3ecfa });
  }

  // ---- 5: engine ----------------------------------------------------------
  const EC = carZ(5), consolePos = new THREE.Vector3(0, 0, EC - 8.6);
  {
    shell(EC, { trim: 0x7a5a16, panel: 0x39404e, floor: 0x2c2f37, windows: false }); lampRow(EC, '#b9dcff', 28, 3);
    const z = EC - CAR_LENGTH / 2 + 0.1; // Windscreen: the line ahead fills the view.
    b.box(mats.metal, 0, 0, z, HALF * 2, 0.95, 0.2, { color: 0x39404e }); b.box(mats.metal, 0, 2.35, z, HALF * 2, ROOF - 2.35, 0.2, { color: 0x39404e }); for (const x of [-2.2, 0, 2.2]) b.box(mats.metal, x, 0.95, z, 0.14, 1.4, 0.2, { color: 0x39404e });
    b.panel(glass, 0, 1.65, z, HALF * 2, 1.4, { color: 0x9fb4d0 }); solid(0, 0, z, 5, 4, 0.3);
    b.box(mats.metal, 0, 0, consolePos.z - 0.9, 3.6, 0.95, 0.7, { color: 0x4a5262 }); b.box(mats.metal, 0, 0.95, consolePos.z - 0.85, 3.6, 0.09, 0.8, { rx: 0.25, color: 0x23272f }); solid(0, 0, consolePos.z - 0.9, 3.6, 1.05, 0.7);
    for (let i = 0; i < 7; i++) b.box(mats.glow, -1.5 + i * 0.5, 1.05, consolePos.z - 0.78, 0.36, 0.015, 0.24, { rx: 0.25, color: hdr(pick(r, ['#4fe8ff', '#ffb84a', '#4fe8ff', '#ff5a4a']), 1.7) });
    b.cyl(mats.metal, 0, 1.0, consolePos.z - 0.62, 0.03, 0.26, { color: 0xc9ced8 }); b.geo(mats.paint, new THREE.SphereGeometry(0.065, 12, 10), 0, 1.3, consolePos.z - 0.62, { color: 0xd02a2a });
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const zz = EC + 7.2 - k * 5.2, X = s * 1.72;
      if (s > 0 && k === 1) { crate(1.65, zz, 1.1, 1.1, 1.6, 0x55606f); continue; }
      b.box(mats.metal, X, 0, zz, 1.1, 0.5, 3.0, { color: 0x3a404d }); { const g = new THREE.CylinderGeometry(0.5, 0.5, 2.8, 16); g.rotateX(Math.PI / 2); b.geo(mats.metal, g, X, 0.98, zz, { color: 0x6b7384 }); }
      for (let j = 0; j < 4; j++) { const g = new THREE.TorusGeometry(0.515, 0.035, 6, 20); b.geo(j % 2 ? mats.glow : mats.chrome, g, X, 0.98, zz + 1.05 - j * 0.7, { color: j % 2 ? hdr('#4fd8ff', 2.0) : 0xb0b6c2 }); }
      b.cyl(mats.metal, X + s * 0.3, 1.4, zz, 0.07, 1.5, { color: 0x8f6a34 }); solid(X, 0, zz, 1.15, 1.5, 3.0);
      lights.add({ x: s * 1.0, y: 1.3, z: zz, color: '#4fd8ff', power: 5, range: 5 });
    }
    // Nose of the train, seen from the windscreen and the tunnels' reflections
    b.box(mats.paint, 0, -0.4, z - 1.6, 4.4, 1.2, 3, { rx: 0.12, color: 0x2b3f3b }); for (const x of [-1.4, 1.4]) { b.box(mats.glow, x, 0.35, z - 3.1, 0.5, 0.2, 0.1, { color: hdr('#fff1d6', 6) }); }
  }
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(26, 70), mats.halo.clone());
  (beam.material as THREE.MeshBasicMaterial).vertexColors = false; (beam.material as THREE.MeshBasicMaterial).color.set('#ffe6c0').multiplyScalar(0.5);
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, -1.2, EC - 42); scene.add(beam);

  // Carriages behind the first one, so the train is long both ways
  for (let k = 1; k <= 5; k++) { const z = CAR_LENGTH / 2 + 1.6 + (k - 1) * CAR_STEP; b.box(mats.paint, 0, -0.35, z, 4.9, 3.5, CAR_LENGTH, { color: 0x2f4a46 }); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) b.box(mats.glow, s * 2.46, 0.95, z + 9.6 - i * 2.75, 0.02, 1.1, 2.2, { color: hdr('#ffc98a', 0.8) }); }
  // Boost pads, to one side of the aisle so they can be walked past. The one in the lounge is there to try out; on the open flatcar there is room for a real leap.
  const pads = new PadField(props, world, lights);
  pads.add('dash', 0.45, carZ(0) - 2); pads.add('dash', -0.45, carZ(1) + 4); pads.add('dash', -0.5, carZ(2) - 1.3); pads.add('dash', 1.2, carZ(3) - 0.9); pads.add('dash', 0.5, carZ(5) + 0.4);
  pads.add('leap', 1.3, FC + 7.2); pads.add('leap', -1.4, FC - 2.9);
  props.into(b, mats.model);
  scene.add(pads.build());
  scene.add(b.build(24), wall.build());

  const snow = new Weather({ count: 5600, box: [40, 20, 60], velocity: [1.5, -3.2, 30], width: 0.016, length: 0.34, color: '#dbe8ff', alpha: 0.62, soft: 0.55 });
  snow.mesh.material.uniforms.uRoof.value.set(2.56, 3.4, FC - CAR_LENGTH / 2 - 0.4, FC + CAR_LENGTH / 2 + 0.4);
  scene.add(snow.mesh);

  // Tunnel lamps sweeping past: two real lights that jump from lamp to lamp
  const sweep = [0, 1].map(() => { const l = new THREE.PointLight(0xffb35a, 0, 16, 1.7); scene.add(l); return l; });
  const navGrid = new NavGrid(world, { minX: -2.7, maxX: 2.7, minZ: EC - 11, maxZ: 1 }, 0.36);
  const screens = screenMaterial(); screens.uniforms.uFog.value.set(SNOW_FOG); screens.uniforms.uDensity.value = 0.002; screens.uniforms.uPower.value = 0.55;
  let boardTimer = 0, brown = 1;

  const map: TrainMap = {
    scene, collision: world, nav: navGrid, lights, mats, pads, mirror: null, unmirrored: [], tint: [0.95, 1.0, 1.08], footstep: 'metal',
    doors, distance: 0, section: sectionAt(0), dark: 0, console: consolePos, people: [],
    get onDoor() { return onDoor; }, set onDoor(f) { onDoor = f; },
    indoors: (z) => z > FC + CAR_LENGTH / 2 || z < FC - CAR_LENGTH / 2,
    update(dt, time, eye) {
      map.distance += TRAIN_SPEED * dt;
      const s = map.distance; // Distance at z = 0; the player is a little further up the line.
      map.section = sectionAt(s - eye.z);
      const t = tunnelFactor(s - eye.z);
      map.dark = damp(map.dark, t, 5, dt);
      out.update(s, time, eye);
      // In a tunnel the power sags and the lamps stutter.
      const stutter = t > 0.5 && Math.sin(time * 23) + Math.sin(time * 7.7) + Math.sin(time * 3.1) > 1.35 ? 0.15 : 1;
      brown = damp(brown, t > 0.5 ? 0.3 * stutter : 1, 16, dt);
      lights.master = brown;
      fixture.color.setScalar(0.08 + 0.92 * Math.max(0, (brown - 0.2) / 0.8));
      hemi.intensity = 0.85 - map.dark * 0.72; moon.intensity = 0.35 * (1 - map.dark);
      scene.environmentIntensity = 0.32 - map.dark * 0.2;
      sweep.forEach((l, i) => {
        const gap = 20, phase = ((s + i * 10 - 5) % gap) - gap / 2;
        l.position.set(i ? 3.7 : -3.7, 1.75, eye.z + phase);
        l.intensity = 34 * map.dark;
      });
      snow.mesh.visible = t < 0.5;
      snow.update(dt, eye); pads.update(dt, time);
      screens.uniforms.uTime.value = time;
      for (const d of doors) if (d.update(dt, [eye, ...map.people])) onDoor();
      boardTimer -= dt;
      if (boardTimer <= 0) { boardTimer = 0.25; drawBoard(map.section); }
      lights.update(dt, eye);
    },
  };
  // Tidy numbers for the first frame.
  map.dark = clamp(tunnelFactor(0), 0, 1);
  return map;
}
