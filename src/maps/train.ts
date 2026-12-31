import * as THREE from 'three';
import { Batcher } from '../world/Batcher';
import { CollisionWorld, type Box } from '../world/Collision';
import { LightPool } from '../world/LightPool';
import { LooseThings } from '../world/looseThings';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { Breakables } from '../world/breakables';
import { NavGrid } from '../world/Nav';
import { PadField } from '../world/pads';
import { crate as crateShape } from '../world/props';
import { clamp, damp, pick, seeded } from '../world/random';
import { SURF, Sculpt } from '../world/sculpt';
import { SignAtlas } from '../world/signs';
import { JP, LATIN, canvas, texture } from '../world/textures';
import { Weather } from '../world/Weather';
import type { GameMap } from './GameMap';
import { MOON, SNOW_FOG, TrainExterior } from './trainExterior';
import { container, gangwayGuard, snowCap, tieDown, wagonDeck, DESK_SCREENS, cabScreens, cabinets, cableTray, dieselBlock, driverDesk, flange, generator, pipe, tipUpSeat, transformer, turbine, valve, windscreen, DOME, cage, cratedPump, drums, mailSacks, steelEnd, steelMaterials, steelShell, stencil, tarped, whiteUnit, woodCrate, Assembly, BAY_LEN, BOWL, backBar, barCounter, bottles, dressedTable, espresso, goblet, picture, setting, stool, tumbler, Fragile, HALF, PALETTES, ROOF, Room, SHADE, SWAY, arch, bench, book, bowlMount, cabinEnvironment, carriageMaterials, cup, curtain, doorLeaf, endPanel, floorStrip, foldedCoat, guitarCase, hatBox, hooks, hungCoat, lampFoot, onWall, opal, paneMaterial, paper, post, rack, rucksack, sidePanel, suitcase, tableTop, vault, washRound, windowBay, type CarMats, type Palette } from './trainParts';
import { deckPowder, engineNose } from './trainSnow';
import { CAR_LENGTH, CAR_STEP, TRAIN_SPEED, carZ, sectionAt, tunnelFactor, type Section } from './trainRoute';
import { WALNUT } from '../world/timber';

export { CAR_LENGTH, CAR_STEP, carZ };
export { HALF, ROOF };
/** Carriage order from the rear. The player walks towards -z. */
export const CARS = ['lounge', 'coach', 'dining', 'cargo', 'flatcar', 'engine'] as const;
export type CarName = (typeof CARS)[number];

export class Door {
  open = false;
  locked = true;
  private slide = 0;
  private panels: THREE.Mesh[] = [];
  private box: Box;
  private lampMat = new THREE.MeshBasicMaterial();

  constructor(scene: THREE.Object3D, world: CollisionWorld, mats: CarMats, readonly z: number, private onUnlock: () => void, look: Palette | null) {
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(doorLeaf(mats, look, s), mats.model); p.position.set(s * 0.31, 1.06, z); this.panels.push(p); scene.add(p);
      // Small lamp beside each handle: red is locked
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.09, 12).rotateX(Math.PI / 2), this.lampMat), bar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.084), this.lampMat); lamp.position.set(-s * 0.255, 0.24, 0); bar.position.set(-s * 0.255, 0.36, 0); p.add(lamp, bar);
    }
    this.box = world.add(0, 0, z, 1.24, 2.12, 0.16, { kind: 'metal' });
    this.tint();
  }

  unlock() {
    if (!this.locked) return;
    this.locked = false; this.box.walkable = true; this.tint(); this.onUnlock();
  }
  private tint() { this.lampMat.color.copy(hdr(this.locked ? '#ff2a3a' : '#38ffb0', 2.4)); }

  /** True while there is a gap to look through. */
  get ajar() { return this.slide > 0.004 || this.open; }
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
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SNOW_FOG);
  scene.environment = neonEnvironment(renderer, 'snow');
  scene.environmentIntensity = 0.32; scene.userData.coarse = 40; // The carriages ahead are seen through doors and windows only: from a copy with fewer triangles
  const mats = makeMaterials({ wet: 0, rim: 0x16202e }), world = new CollisionWorld(), lights = new LightPool(9), breakables = new Breakables();
  const cm = carriageMaterials(mats, { wet: 0, rim: 0x0a0c10 }), outdoors = scene.environment, cabin = cabinEnvironment(renderer), sm = steelMaterials(), rooms: Room[] = [];
  const b = new Batcher(), signs = new SignAtlas();
  const hemi = new THREE.HemisphereLight(0x7f97c4, 0x3a3028, 0.85), moon = new THREE.DirectionalLight(0x9fbcf0, 0.35);
  moon.position.copy(MOON).multiplyScalar(90); lights.castMoon(moon, 26);
  const out = new TrainExterior(renderer);
  scene.add(out.sky, out.group, out.casters, lights.group, hemi, moon);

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
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, kind: Box['kind'] = 'metal') => world.add(x, y, z, w, h, d, { kind });

  const props = new Sculpt();
  const endWall = (z: number, color: number) => {
    for (const s of [-1, 1]) { b.box(mats.paint, s * (0.62 + (HALF - 0.62) / 2), 0, z, HALF - 0.62, ROOF, 0.16, { color }); solid(s * (0.62 + (HALF - 0.62) / 2 + 0.1), 0, z, HALF - 0.42, 3.1, 0.2); b.box(mats.metal, s * 0.66, 0, z, 0.08, 2.18, 0.24, { color: 0x868d9c }); }
    b.box(mats.paint, 0, 2.14, z, 1.24, ROOF - 2.14, 0.16, { color }); b.box(mats.metal, 0, 2.12, z, 1.4, 0.08, 0.24, { color: 0x868d9c }); solid(0, 2.14, z, 1.24, 0.96, 0.2);
  };
  // Door-top display, redrawn a few times a second with the line ahead.
  const [board, bg] = canvas(1024, 160), boardTex = texture(board, true, false);
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex }); boardMat.color.setScalar(1.7);
  const boardAt = (z: number, facing: 1 | -1) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.3), boardMat); p.position.set(0, 2.52, z + facing * 0.114); if (facing < 0) p.rotation.y = Math.PI; scene.add(p); };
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
      world.add(s * 0.95, 0, gz, 0.34, 4, 1.7, { bulletproof: covered, kind: 'metal' });
    }
    if (covered) for (let k = 0; k < 8; k++) b.box(mats.rubber, 0, 2.36 + (k % 2) * 0.05, gz + 0.7 - k * 0.2, 1.8, 0.12, 0.12, { color: 0x191b20 });
    // The flatcar has no front wall, so its door sits on the engine instead.
    doors.push(new Door(scene, world, cm, CARS[i] === 'flatcar' ? carZ(i + 1) + CAR_LENGTH / 2 - 0.1 : front + 0.1, nav, i === 0 ? PALETTES.lounge : i === 1 ? PALETTES.coach : i === 2 ? PALETTES.dining : null));
  }
  { const z = carZ(0) + CAR_LENGTH / 2 - 0.1; solid(0, 0, z, 1.3, 3, 0.2); b.box(mats.metal, 0, 0, z, 1.24, 2.14, 0.08, { color: 0x4a4f5a }); b.box(mats.glow, 0, 1.0, z - 0.05, 0.9, 0.05, 0.02, { color: hdr('#ff2a3a', 2) }); }

  // ---- Passenger carriages: the shell -------------------------------------
  const pane = new THREE.PlaneGeometry(1, 1), paneMat = paneMaterial(frost, cabin), bowl = opal(BOWL, '#ffd6a0', [1.75, 0.9]), shade = opal(SHADE, '#ffb868', [1.5, 0.75], 18);
  const mul = (a: THREE.Matrix4, x: number, y: number, z: number, sx = 1, sy = 1) => a.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeScale(sx, sy, 1));
  /** What a passenger carriage is made of before anybody furnishes it. `wins` lists the middle of the windows of each side, `ends` the walls between them. */
  const passenger = (i: number, p: Palette, look: { wins: [number[], number[]]; len: number; ends: [number, number, number, number | null][]; bowls: number[]; power: number; dead?: number; prints: [number | null, number | null][]; cloth: 'lounge' | 'coach' | 'dining' }) => {
    const zc = carZ(i), L = CAR_LENGTH, room = new Room(cm, zc + L / 2, zc - L / 2), rnd = seeded(70 + i), { a } = room, glassy = new Fragile(pane, paneMat), shades = new Fragile(shade, cm.fixture), bowls = new Fragile(bowl, cm.fixture);
    b.box(mats.metal, 0, -0.35, zc, HALF * 2 + 0.36, 0.34, L, { color: 0x2a2d35 }); b.box(mats.matte, 0, ROOF, zc, HALF * 2 + 0.3, 0.16, L, { color: 0x4a4d55 }); b.box(mats.metal, 0, ROOF + 0.16, zc, HALF * 1.7, 0.2, L, { color: 0x8b92a2 });
    floorStrip(a, cm[look.cloth].field, 0, 0.001, HALF * 2, zc + L / 2, zc - L / 2, [0.7, 0.7]); floorStrip(a, cm[look.cloth].runner, 0, 0.009, 1.34, zc + L / 2 - 0.2, zc - L / 2 + 0.2, [1.34, 1.34]);
    vault(a, p, zc); const rib = arch(cm, p.dark), bays = [windowBay(cm, p, look.len, false), windowBay(cm, p, look.len, true)], posts = [post(cm, p, 0.62, false), post(cm, p, 0.62, true)], racks = rack(cm, look.len), hang = [-1, 1].map((e) => [1, 2].map((k) => curtain(cm, p, e, i * 9 + k)));
    for (let k = 0; k <= 8; k++) room.stamp(rib, new THREE.Matrix4().makeTranslation(0, 0, zc + L / 2 - 0.12 - (k / 8) * (L - 0.24)));
    for (const s of [-1, 1]) {
      const X = s * (HALF + 0.09), wins = look.wins[s < 0 ? 0 : 1], open = look.len - 0.62, at = (z: number) => onWall(s, zc + z);
      solid(s * (HALF + 0.08) + s * 0.1, 0, zc, 0.36, 3.3, L);
      // Outer skin, open where the windows are, so moonlight only comes in there
      b.box(mats.paint, X, 0, zc, 0.14, 0.92, L, { color: 0x1c3a33 }); b.box(mats.paint, X, 2.1, zc, 0.14, ROOF - 2.1, L, { color: 0x1c3a33 }); let from = L / 2; for (const w of [...wins, -L / 2 - open / 2]) { const to = w + open / 2; if (from - to > 0.01) b.box(mats.paint, X, 0.92, zc + (from + to) / 2, 0.14, 1.18, from - to, { color: 0x1c3a33 }); from = w - open / 2; }
      wins.forEach((w, k) => {
        room.stamp(bays[(k + (s > 0 ? 1 : 0)) % 3 ? 0 : 1], at(w)); for (const e of [0, 1]) if (rnd() < 0.93) room.stamp(hang[e][rnd() < 0.5 ? 0 : 1], mul(at(w), (e ? 1 : -1) * open / 2, 0, 0), 0.85 + rnd() * 0.3);
        glassy.add(mul(at(w), 0, 1.51, -0.1, open - 0.04, 1.15), { kind: 'pane', hits: 3, color: 0x9fb4c8 });
        // Blinds were left where people wanted them
        const drop = rnd() < 0.45 ? 0.07 : 0.12 + rnd() * rnd() * 0.75, old = a.s.base; a.s.base = at(w); a.s.rod(WALNUT, 0x3a2416, 0, 2.075, -0.045, 0.022, open - 0.03, { axis: 'x', seg: 8 }); a.s.box(SURF.ripstop, p.blind, 0, 2.07 - drop / 2, -0.062, open - 0.06, drop, 0.004); a.s.box(WALNUT, 0x4a2e1c, 0, 2.07 - drop, -0.062, open - 0.05, 0.026, 0.014, { r: 0.005 }); a.s.rod(SURF.webbing, p.tie, (rnd() - 0.5) * 0.3, 2.07 - drop - 0.05, -0.058, 0.004, 0.08, { seg: 5 }); a.s.base = old;
        if (i < 2) room.stamp(racks, at(w));
        // Posts on both sides, with a lamp that is lit here and there
        for (const e of k === 0 || Math.abs(wins[k - 1] - w - look.len) > 0.01 ? [-1, 1] : [-1]) {
          const z = w + e * look.len / 2, lamp = i < 2 || rnd() < 0.7; if (Math.abs(z) > L / 2 - 0.3) continue; room.stamp(posts[lamp ? 1 : 0], at(z)); if (!lamp) continue;
          const on = rnd() < 0.62; if (!on) { a.s.add(opal(SHADE, 0x6a5a44, [1, 1], 18), SURF.velvet, 0x6a5a44, mul(at(z), 0, 1.655, 0.13)); continue; }
          const light = lights.add({ x: s * (HALF - 0.24), y: 1.62, z: zc + z, color: '#ffb468', power: 2.6, range: 3.4 }); shades.add(mul(at(z), 0, 1.655, 0.13), { kind: 'lamp', hits: 1, lamp: light, color: 0xffc27a }); a.s.base = at(z); washRound(a, '#ff9c4a', 0.34, 0.34, { y: 1.72, z: 0.026 }); washRound(a, '#ff9c4a', 0.2, 0.3, { y: 1.4, z: 0.027 }); a.s.base = null;
        }
      });
      for (const [side, z, len, print] of look.ends) if (side === s) room.stamp(sidePanel(cm, p, len, print), at(z));
    }
    solid(0, ROOF, zc, 5, 0.4, L);
    look.prints.forEach((q, k) => room.stamp(endPanel(cm, p, q), k ? new THREE.Matrix4().makeTranslation(0, 0, zc - L / 2 + 0.18) : new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, zc + L / 2 - 0.18)));
    look.bowls.forEach((z, k) => { bowlMount(a, 0, 2.895, zc + z); const light = lights.add({ x: 0, y: 2.5, z: zc + z, color: p.lamp, power: look.power, range: 7.5, flicker: k === look.dead ? 0.8 : 0 }); bowls.add(new THREE.Matrix4().makeTranslation(0, 2.85, zc + z), { kind: 'lamp', hits: 1, lamp: light, color: 0xffd6a0 }); washRound(a, '#ffb468', 0.16, 0.95, { y: 2.862, z: zc + z, rx: Math.PI / 2 }); });
    rooms[i] = room; const done = () => { const g = room.finish(); glassy.into(g, breakables); shades.into(g, breakables); bowls.into(g, breakables); scene.add(g); };
    return { room, a, zc, rnd, shades, done };
  };
  const seated = (room: Room, forms: Assembly[], x: number, z: number, back: number, w: number, tint: number) => {
    solid(x, 0, z, w, 0.46, 0.52, 'soft'); solid(x, 0, z + back * 0.29, w, 1.22, 0.16, 'soft');
    const aisle = -Math.sign(x) * (back < 0 ? -1 : 1); room.stamp(forms[aisle < 0 ? 0 : 1], new THREE.Matrix4().makeRotationY(back < 0 ? Math.PI : 0).setPosition(x, 0, z), tint);
  };

  // ---- 0 and 1: lounge and coach ------------------------------------------
  /** Which booths have a table: side and row. */
  const TABLES = [[[-1, 0], [1, 0], [-1, 2], [1, 2], [1, 4], [-1, 5]], [[-1, 0], [1, 0], [1, 1], [-1, 2], [1, 2], [-1, 3], [1, 3], [-1, 5], [1, 5]]];
  for (const i of [0, 1]) {
    const p = i ? PALETTES.coach : PALETTES.lounge, rows = [0, 1, 2, 3, 4, 5, 6].map((k) => 8.2 - k * BAY_LEN);
    const { room, a, zc, rnd, shades, done } = passenger(i, p, { wins: [rows, rows], len: BAY_LEN, cloth: i ? 'coach' : 'lounge', bowls: i ? [8.4, 3.0, -2.6, -8.2] : [8.2, 2.7, -2.8, -8.3], power: i ? 9 : 10, dead: i ? 2 : undefined, prints: i ? [[5, 2], [4, null]] : [[1, 3], [6, 2]],
      ends: [[-1, 10.29, 1.42, i ? null : 4], [1, 10.29, 1.42, i ? 7 : null], [-1, -10.34, 1.32, i ? 3 : null], [1, -10.34, 1.32, i ? null : 5]] });
    const forms = [-1, 1].map((e) => bench(cm, p, 1.2, e, i ? 'flute' : 'button')), top = tableTop(cm, p);
    // Clutter and luggage, made once each and never twice in a row
    const make = (f: (q: Assembly) => void) => { const q = new Assembly(cm); f(q); return q.seal(); };
    const sets = [make((q) => { cup(q.s, 0.12, 0, 0.1); paper(q.s, -0.17, 0, -0.02, 0.3, 0.28, 0.36); }), make((q) => { book(q.s, -0.12, 0, 0.08, 0.5, 0x5a1a1c); book(q.s, -0.11, 0.032, 0.07, 0.2, 0x1f3f4c); cup(q.s, 0.14, 0, -0.12, 0x9fb0a8); }), make((q) => { cup(q.s, -0.18, 0, 0.12); cup(q.s, 0.02, 0, -0.13); for (let k = 0; k < 7; k++) q.s.box(SURF.ripstop, k % 3 ? 0xc9c1ae : 0x7a1c22, -0.06 + k * 0.035, 0.003 + k * 0.001, 0.02 + (k % 2) * 0.03, 0.055, 0.0015, 0.085, { ry: k * 0.7 }); }), make((q) => { paper(q.s, -0.1, 0, 0.03, -0.5, 0.24, 0.32); q.s.box(SURF.leather, 0x1c1310, 0.12, 0.014, 0.12, 0.17, 0.028, 0.07, { ry: 0.6, r: 0.01 }); })];
    const bags: [Assembly, number][] = [[make((q) => suitcase(q.s, {}, 0.64, 0.2, 0.36, 0x6e4022)), 0.66], [make((q) => suitcase(q.s, {}, 0.52, 0.17, 0.34, 0x5a1a1e)), 0.54], [make((q) => suitcase(q.s, {}, 0.7, 0.23, 0.37, 0x24484a)), 0.72], [make((q) => suitcase(q.s, {}, 0.56, 0.24, 0.35, 0x8b9199, true)), 0.58], [make((q) => hatBox(q.s, {}, 0x8c6f4a)), 0.36], [make((q) => rucksack(q.s, { rx: -1.35, y: 0.13, z: 0.16 }, 0x5c6138)), 0.4], [make((q) => foldedCoat(q.s, {}, 0x3b4350)), 0.46], [make((q) => { suitcase(q.s, {}, 0.6, 0.15, 0.35, 0x37251a); suitcase(q.s, { y: 0.152, x: 0.04, ry: 0.08 }, 0.44, 0.13, 0.3, 0x7d5a34); }), 0.62], [make((q) => guitarCase(q.s, { ry: 0.04 })), 1.08]];
    for (const s of [-1, 1]) {
      let last = -1; for (let x = -9.3; x < 9.2;) { if (rnd() < 0.34) { x += 0.3 + rnd() * 0.9; continue; } let k = Math.floor(rnd() * bags.length); if (k === last) k = (k + 3) % bags.length; last = k; const [bag, w] = bags[k]; if (x + w > 9.3) break; room.stamp(bag, onWall(s, zc - 0.05 + (x + w / 2) * s, 2.222).multiply(new THREE.Matrix4().makeRotationY((rnd() - 0.5) * 0.16).setPosition(0, 0, 0.27)), 0.8 + rnd() * 0.4); x += w + 0.05 + rnd() * 0.3; }
      for (let k = 0; k < 7; k++) {
        const z = zc + 8.4 - k * BAY_LEN; if ((k * 3 + (s > 0 ? 1 : 0) + i) % 5 === 4) continue;
        seated(room, forms, s * 1.62, z + 0.55, 1, 1.2, 0.86 + rnd() * 0.26); seated(room, forms, s * 1.62, z - 0.95, -1, 1.2, 0.86 + rnd() * 0.26);
        if (TABLES[i].some(([q, n]) => q === s && n === k)) {
          const turn = new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(s * 1.75, 0, z - 0.2); room.stamp(top, turn); solid(s * 1.75, 0.6, z - 0.2, 0.9, 0.14, 0.5); room.stamp(sets[Math.floor(rnd() * sets.length)], turn.clone().multiply(new THREE.Matrix4().makeTranslation(-0.02, 0.735, 0)));
          const on = rnd() < 0.75, x = s * 2.07, lit = on ? lights.add({ x: s * 1.95, y: 1.02, z: z - 0.2, color: '#ffae5c', power: 1.7, range: 3.6 }) : undefined; lampFoot(a.s, x, 0.735, z - 0.2); if (lit) { shades.add(new THREE.Matrix4().makeScale(1.05, 1.05, 1.05).setPosition(x, 0.9, z - 0.2), { kind: 'lamp', hits: 1, lamp: lit, color: 0xffc27a }); washRound(a, '#ffa050', 0.3, 0.3, { x: s * 1.98, y: 0.7365, z: z - 0.2, rx: -Math.PI / 2 }); }
        }
        // Left on the seat
        const left = rnd(); if (left < 0.16) paper(a.s, s * 1.5, 0.462, z + 0.5, rnd() * 3, 0.26, 0.34); else if (left < 0.28) foldedCoat(a.s, { x: s * 1.75, y: 0.455, z: z - 0.92, ry: 1.4 }, pick(rnd, [0x5a2a22, 0x2a3b4d, 0x59513a]));
      }
    }
    // Hooks by the doors
    const hang = new Assembly(cm); hooks(hang, 0, 1.86, 0, 5); hungCoat(hang, -0.4, 1.86, 0.1, i ? 0x2b3a2e : 0x4a3524, 1.02, 3 + i); hungCoat(hang, 0.02, 1.86, 0.1, i ? 0x5b1f22 : 0x232b3a, 0.88, 7 + i); room.stamp(hang.seal(), onWall(i ? -1 : 1, zc + 10.27));
    done();
  }

  // ---- 2: dining car ------------------------------------------------------
  {
    const p = PALETTES.dining, left = [8.6, 5.3, 2.0, -1.3, -4.6, -7.9];
    const { room, a, zc, rnd, shades, done } = passenger(2, p, { wins: [left, [8.6, -4.6, -7.9]], len: 3.3, cloth: 'dining', bowls: [6.4, -0.4, -7.2], power: 11, prints: [[1, 6], [3, 4]], ends: [[-1, 10.62, 0.75, null], [1, 10.62, 0.75, null], [-1, -10.27, 1.45, 2], [1, -10.27, 1.45, 1], [1, 5.8, 2.3, 0], [1, 1, 7.4, null]] });
    room.stamp(barCounter(cm, p, 9.6), new THREE.Matrix4().makeTranslation(1.05, 0, zc + 1)); solid(1.05, 0, zc + 1, 0.62, 1.08, 9.6); room.stamp(backBar(cm, p, 7.4), new THREE.Matrix4().makeTranslation(2.29, 0, zc + 1)); solid(2.12, 0, zc + 1, 0.34, 2.1, 7.4);
    // Bottles in loose groups, glasses between them
    const kinds = bottles().map((g) => new Fragile(g, mats.model)), wine = new Fragile(goblet(), mats.model), short = new Fragile(tumbler(), mats.model), stand = (f: Fragile, x: number, y: number, z: number, c: string, k = 1) => f.add(new THREE.Matrix4().makeRotationY(rnd() * 6).scale(new THREE.Vector3(k, k, k)).setPosition(x, y, z), { kind: 'bottle', hits: 1, color: c });
    const tint = ['#4a8a50', '#d08030', '#bfe0ea', '#a04018', '#d03028', '#8a5a20'];
    for (const y of [1.228, 1.608]) for (let z = -3.5; z < 3.5;) { if (Math.abs(((z + 3.7) % 1.2333) - 0.02) < 0.09) { z += 0.1; continue; } if (rnd() < 0.12) { z += 0.2 + rnd() * 0.2; continue; } if (rnd() < 0.22) { for (let n = 0; n < 3; n++) stand(wine, 2.2 - (n % 2) * 0.06, y, zc + 1 + z + n * 0.05, '#cfe0ea'); z += 0.2; continue; } const k = Math.floor(rnd() * 6); stand(kinds[k], 2.16 + rnd() * 0.04, y, zc + 1 + z, tint[k], 0.92 + rnd() * 0.18); z += 0.1 + rnd() * 0.05; }
    for (let k = 0; k < 9; k++) { stand(short, 2.05 + (k % 3) * 0.075, 0.94, zc + 1.4 + Math.floor(k / 3) * 0.08, '#cfe0ea'); if (k < 5) stand(kinds[(k * 2) % 6], 2.1, 0.94, zc - 1.9 + k * 0.13 + rnd() * 0.03, tint[(k * 2) % 6]); }
    espresso(a.s, { x: 2.12, y: 0.938, z: zc + 3.3 }); for (let k = 0; k < 4; k++) cup(a.s, 2.06 + (k % 2) * 0.1, 0.938, zc + 2.5 + Math.floor(k / 2) * 0.17); lights.add({ x: 1.75, y: 1.75, z: zc + 2.8, color: '#ffa550', power: 4, range: 4.2 }); lights.add({ x: 1.75, y: 1.75, z: zc - 0.8, color: '#ffa550', power: 4, range: 4.2 });
    // On the counter: what the last guests left
    for (const [z, k] of [[4.6, 0], [2.9, 1], [1.1, 0], [-0.9, 1], [-2.9, 0]]) { stand(k ? wine : short, 0.93, 1.078, zc + z, '#cfe0ea'); if (k) stand(kinds[(Math.abs(Math.round(z)) + 1) % 6], 1.08, 1.078, zc + z + 0.17, tint[(Math.abs(Math.round(z)) + 1) % 6]); else cup(a.s, 1.0, 1.078, zc + z - 0.24); } paper(a.s, 0.98, 1.077, zc + 2.0, 1.2); for (const z of [3.6, -2.0]) { a.s.rod([0.24, 1, 0, 1.7], 0xb58a4a, 1.12, 1.2, zc + z, 0.02, 0.24, { seg: 10 }); a.s.rod([0.24, 1, 0, 1.7], 0xb58a4a, 1.12, 1.33, zc + z, 0.028, 0.3, { axis: 'z', seg: 12 }); for (const e of [-1, 0, 1]) { a.s.rod([0.24, 1, 0, 1.7], 0xb58a4a, 1.07, 1.32, zc + z + e * 0.1, 0.009, 0.08, { axis: 'x', seg: 8 }); a.s.rod(SURF.polymer, [0x5c1218, 0x14120f, 0x1f4a3a][e + 1], 1.12, 1.41, zc + z + e * 0.1, 0.012, 0.13, { top: 0.018, seg: 9 }); } }
    const perch = stool(cm, 0x5c1a14); for (let k = 0; k < 6; k++) room.stamp(perch, new THREE.Matrix4().makeRotationY(k * 1.3).setPosition(0.42 + (k % 3 - 1) * 0.03, 0, zc + 5 - k * 1.6 + (rnd() - 0.5) * 0.14), 0.85 + rnd() * 0.3);
    const forms = [-1, 1].map((e) => bench(cm, p, 1.0, e, 'hide')), table = dressedTable(cm);
    for (let k = 0; k < 6; k++) {
      const z = zc + 8.6 - k * 3.3; if (k === 3) continue;
      seated(room, forms, -1.72, z + 0.85, 1, 1.0, 0.86 + rnd() * 0.26); seated(room, forms, -1.72, z - 0.85, -1, 1.0, 0.86 + rnd() * 0.26);
      room.stamp(table, new THREE.Matrix4().makeRotationY(k % 2 ? Math.PI : 0).setPosition(-1.72, 0, z), 0.9 + rnd() * 0.2); solid(-1.72, 0.66, z, 1.0, 0.12, 0.8);
      setting(a.s, { x: -1.6, y: 0.777, z: z + 0.24 }, k % 3 === 1); if (k !== 2) setting(a.s, { x: -1.62, y: 0.777, z: z - 0.24, ry: Math.PI }, k === 4); else paper(a.s, -1.62, 0.777, z - 0.2, 0.3, 0.28, 0.34); for (const e of [-1, 1]) if (rnd() < 0.85) stand(wine, -1.42, 0.777, z + e * 0.13, '#cfe0ea'); if (k % 2) stand(kinds[0], -1.86, 0.777, z + 0.12, tint[0]);
      const lit = k === 4 ? undefined : lights.add({ x: -1.9, y: 1.1, z, color: '#ff9a48', power: 2.4, range: 4.4 }); lampFoot(a.s, -2.04, 0.777, z); if (lit) { shades.add(new THREE.Matrix4().makeScale(1.3, 1.15, 1.3).setPosition(-2.04, 0.94, z), { kind: 'lamp', hits: 1, lamp: lit, color: 0xffb060 }); washRound(a, '#ff9040', 0.3, 0.34, { x: -1.94, y: 0.7785, z, rx: -Math.PI / 2 }); }
    }
    // Specials on an easel frame at the end of the bar
    a.s.base = onWall(1, zc - 2.86); picture(a, 0, 0, 1.55, 0.02, 0.3, 0.4); a.s.base = null;
    done(); for (const f of [...kinds, wine, short]) f.into(room.group, breakables);
    const s = signs.add('食堂車 HAKUGIN', '#ffb052', { size: 64 }); signs.place(b, mats.metal, s, 1.0, 2.62, zc - 5.4, 0.3, 0, 0.1);
  }

  // ---- 3: cargo -----------------------------------------------------------
  const crate = (x: number, z: number, w: number, h: number, d: number, color: number, y = 0) => {
    crateShape(props, h > 1.95 && d > 2.5 ? 'container' : color === 0x7a4a2a ? 'wood' : 'case', x, y, z, w, h, d, color);
    solid(x, y, z, w, h, d);
  };
  const dome = opal(DOME, '#d6e6ff', [2.0, 1.1], 18), unit = (f: (q: Assembly) => void) => { const q = new Assembly(cm); f(q); return q.seal(); };
  /** Outside and solid parts of a steel carriage, and its caged lamps. */
  const steel = (i: number, c: number, timber: boolean, o: { doors?: [number, number][]; color: string; power: number; flicker?: number; text: number; front?: boolean }) => {
    const zc = carZ(i), L = CAR_LENGTH, room = new Room(cm, zc + L / 2, zc - L / 2), lamps = new Fragile(dome, cm.fixture), { a } = room; steelShell(room, sm, zc, c, timber, o.doors);
    b.box(mats.metal, 0, -0.35, zc, HALF * 2 + 0.36, 0.34, L, { color: 0x2a2d35 }); b.box(mats.sheet, 0, ROOF, zc, HALF * 2 + 0.3, 0.16, L, { color: 0x4a4d55 }); b.box(mats.sheet, 0, ROOF + 0.16, zc, HALF * 1.7, 0.2, L, { color: 0x7b828f }); solid(0, ROOF, zc, 5, 0.4, L);
    for (const s of [-1, 1]) { b.box(mats.sheet, s * (HALF + 0.09), 0, zc, 0.14, ROOF, L, { color: 0x4c5563 }); solid(s * (HALF + 0.08) + s * 0.1, 0, zc, 0.36, 3.3, L); }
    room.stamp(steelEnd(cm, sm, c, o.text), new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, zc + L / 2 - 0.18)); if (o.front !== false) room.stamp(steelEnd(cm, sm, c, 5), new THREE.Matrix4().makeTranslation(0, 0, zc - L / 2 + 0.18));
    for (let k = 0; k < 3; k++) { const z = zc + L / 2 - ((k + 0.5) * L) / 3; cage(a, 0, 2.86, z); const lamp = lights.add({ x: 0, y: ROOF - 0.75, z, color: o.color, power: o.power, range: 11, flicker: k === 1 ? o.flicker : 0 }); lamps.add(new THREE.Matrix4().makeTranslation(0, 2.85, z), { kind: 'lamp', hits: 1, lamp, color: o.color }); washRound(a, o.color, 0.12, 0.8, { y: 2.835, z, rx: Math.PI / 2 }); }
    rooms[i] = room; return { room, a, zc, lamps, done: () => { const g = room.finish(); lamps.into(g, breakables); scene.add(g); return g; } };
  };
  {
    const { room, a, zc, done } = steel(3, 0x46525f, true, { doors: [[-1, 6], [1, 7]], color: '#c9dcff', power: 24, flicker: 0.35, text: 4 });
    // Boards, paler where people and barrows have passed, and a gangway of worn chequer plate
    for (const [x, w, c] of [[-1.5, 1.6, 0x8f8a84], [0, 1.4, 0xffffff], [1.5, 1.6, 0x8f8a84]] as const) floorStrip(a, sm.deck, x, 0.001, w, zc + CAR_LENGTH / 2, zc - CAR_LENGTH / 2, [1.2, 2.4], c); floorStrip(a, cm.plate, 0, 0.012, 0.92, zc + 10.8, zc - 10.8, [0.46, 0.46], 0x8b919b); for (const s of [-1, 1]) a.s.box(SURF.steel, 0x555d68, s * 0.475, 0.006, zc, 0.035, 0.014, 21.6, { r: 0.004 });
    const put = (q: Assembly, x: number, z: number, w: number, h: number, d: number, y = 0) => { room.stamp(q, new THREE.Matrix4().makeTranslation(x, y, zc + z)); solid(x, y, zc + z, w, h, d); };
    put(mailSacks(cm, sm, 1.5, 1.2, 1.6), -1.5, 7.6, 1.5, 1.2, 1.6); put(cratedPump(cm, sm, 1.6, 2.0, 1.8), 1.45, 6.4, 1.6, 2.0, 1.8); put(woodCrate(cm, sm, 1.3, 1.15, 2.2, 31, { text: 5 }), -1.6, 3.4, 1.3, 1.15, 2.2); put(woodCrate(cm, sm, 1.0, 0.7, 1.1, 32, { text: 1 }), -1.6, 3.6, 1.0, 0.7, 1.1, 1.15);
    put(drums(cm, 1.5, 1.2, 1.5), 1.5, 1.6, 1.5, 1.2, 1.5); put(whiteUnit(cm, sm, 1.4, 1.9, 1.7), -1.55, -1.8, 1.4, 1.9, 1.7); put(woodCrate(cm, sm, 1.3, 1.15, 2.4, 33, { text: 3, straps: true }), 1.6, -3.6, 1.3, 1.15, 2.4); put(tarped(cm, 1.7, 1.2, 1.3, 0x34452f), -1.4, -6.4, 1.7, 1.2, 1.3); put(whiteUnit(cm, sm, 1.5, 1.7, 1.3), 1.5, -8.4, 1.5, 1.7, 1.3);
    // Straps left hanging from the lashing rail, and a coil of rope
    const spare = unit((q) => q.hang(1.24, 0.95, 2, (s) => { for (const [x, l] of [[0, 0.95], [0.07, 0.7], [0.36, 0.82]]) { s.box(SURF.webbing, x ? 0x8a6a1c : 0x2f3d52, x, 1.22 - l / 2, 0.095, 0.045, l, 0.006, { r: 0.002, rx: 0.02 }); s.box(SURF.steel, 0x7c848f, x, 1.2 - l, 0.1, 0.05, 0.08, 0.018, { r: 0.005 }); } }).s.box(SURF.steel, 0x6b737e, 0.1, 1.24, 0.09, 0.4, 0.03, 0.02, { r: 0.006 })), rope = unit((q) => { for (let i = 0; i < 4; i++) q.s.add(new THREE.TorusGeometry(0.17 + (i % 2) * 0.014, 0.016, 6, 26), SURF.webbing, 0x94815a, { x: 0, y: 1.42 - (i % 3) * 0.012, z: 0.1 + i * 0.02 }); q.s.rod(SURF.steel, 0x6b737e, 0, 1.6, 0.12, 0.012, 0.14, { axis: 'z', seg: 8 }); });
    room.stamp(spare, onWall(-1, zc + 5.4)); room.stamp(spare, onWall(1, zc - 6.2)); room.stamp(rope, onWall(1, zc + 3.7)); room.stamp(rope, onWall(-1, zc - 4.1)); void stencil; done();
  }

  // ---- 4: open flatcar ----------------------------------------------------
  const FC = carZ(4);
  {
    const L = CAR_LENGTH, room = new Room(cm, FC + L / 2, FC - L / 2), { a } = room, { s } = a, bulbs = new Fragile(opal([[0.001, 0.17], [0.05, 0.155], [0.07, 0.1], [0.07, 0]], '#ffc98a', [1.7, 2.6], 14), cm.fixture);
    b.box(mats.metal, 0, -0.42, FC, 5.1, 0.36, L, { color: 0x23272e }); room.take(cm.model, wagonDeck(L).translate(0, 0, FC)); const powder = deckPowder(L); powder.position.z = FC;
    for (const e of [-1, 1]) {
      // Hurricane lamps on the rail
      for (const z of [8, 0, -8]) { const x = e * 2.62, zz = FC + z; s.rod(SURF.steel, 0x343c46, x, 1.02, zz, 0.085, 0.05, { seg: 16 }); s.rod(SURF.steel, 0x343c46, x, 1.245, zz, 0.05, 0.05, { top: 0.03, seg: 16 }); s.rod(SURF.steel, 0x343c46, x, 1.222, zz, 0.095, 0.014, { seg: 18 }); s.ball(SURF.snow, 0xc3d0e2, x, 1.265, zz, 0.07, 0.03, 0.07, 10); for (let k = 0; k < 4; k++) { const t = k * 1.571 + 0.785; s.rod(SURF.steel, 0x59616c, x + Math.cos(t) * 0.082, 1.13, zz + Math.sin(t) * 0.082, 0.005, 0.19, { seg: 5 }); }
        bulbs.add(new THREE.Matrix4().makeTranslation(x, 1.045, zz), { kind: 'lamp', hits: 1, color: '#ffbf7a', lamp: lights.add({ x: e * 2.3, y: 1.6, z: zz, color: '#ffbf7a', power: e > 0 && z < 0 ? 3.2 : 6.5, range: 8 }) }); } // That one hangs right over the snow on a crate
      world.add(e * 2.85, 0, FC, 0.4, 5, L + 1.6, { bulletproof: false, kind: 'metal' });
      for (const z of [L / 2 + 0.5, -L / 2 - 0.5]) world.add(e * 1.9, 0, FC + z, 1.7, 5, 0.3, { bulletproof: false, kind: 'metal' });
    }
    // Nobody may leap onto the roofs of the next carriages.
    for (const z of [L / 2 + 0.5, -L / 2 - 0.5]) world.add(0, 2.4, FC + z, 5.6, 6, 0.3, { bulletproof: false });
    const put = (q: Assembly, x: number, z: number, w: number, h: number, d: number, seed: number, turn = false) => { const m = new THREE.Matrix4().makeRotationY(turn ? Math.PI : 0).setPosition(x, 0, FC + z); room.stamp(q, m); solid(x, 0, FC + z, w, h, d); if (seed) snowCap(s, x, h, FC + z, w, d, seed); };
    put(container(cm, sm, 2.0, 2.1, 3.2, 0xa84a30, 5), -1.35, 6.6, 2.0, 2.1, 3.2, 3); put(woodCrate(cm, sm, 1.5, 1.15, 1.6, 41, { text: 3 }), 1.7, 3.6, 1.5, 1.15, 1.6, 4); put(container(cm, sm, 2.0, 2.1, 3.0, 0x3a6c92, 3), 1.45, -0.6, 2.0, 2.1, 3.0, 5);
    put(drums(cm, 1.1, 1.15, 1.5), -1.95, -0.4, 1.1, 1.15, 1.5, 0); put(tarped(cm, 1.9, 1.2, 1.7, 0x3d4a35), -1.4, -5.6, 1.9, 1.2, 1.7, 6); put(woodCrate(cm, sm, 1.4, 1.2, 1.6, 42, { text: 1, straps: true }), 1.7, -7.4, 1.4, 1.2, 1.6, 7);
    // Chains cross over the ends of the containers, away from where people walk
    for (const [x, z, d] of [[-1.35, 6.6, 3.2], [1.45, -0.6, 3.0]]) for (const e of [-1, 1]) { const end = FC + z + e * (d / 2), out = Math.sign(x) * 2.52; tieDown(s, [out, 0.09, end + e * 0.75], [x + Math.sign(x) * 0.9, 1.95, end + e * 0.03]); tieDown(s, [x - Math.sign(x) * 0.55, 0.05, end + e * 0.42], [x + Math.sign(x) * 0.55, 1.2, end + e * 0.03]); }
    const guard = gangwayGuard(cm); for (const g of [FC + L / 2 + 0.8, FC - L / 2 - 0.8]) for (const e of [-1, 1]) room.stamp(guard, new THREE.Matrix4().makeTranslation(e * 0.79, 0, g));
    room.stamp(steelEnd(cm, sm, 0x3f4a56, 3, true), new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, carZ(3) - L / 2 - 0.002)); room.stamp(steelEnd(cm, sm, 0x3f4a56, 6, true), new THREE.Matrix4().makeTranslation(0, 0, carZ(5) + L / 2 + 0.002));
    // A lamp beside the door at each end: without it both walls are a black hole
    for (const [z, e] of [[carZ(3) - L / 2 - 0.002, -1], [carZ(5) + L / 2 + 0.002, 1]]) { a.s.base = new THREE.Matrix4().makeRotationX((-e * Math.PI) / 2).setPosition(e * 1.18, 2.02, z + e * 0.07); cage(a, 0, 0, 0); a.s.base = null; bulbs.add(new THREE.Matrix4().makeRotationX((e * Math.PI) / 2).setPosition(e * 1.18, 2.02, z + e * 0.06), { kind: 'lamp', hits: 1, color: '#ffbf7a', lamp: lights.add({ x: e * 1.0, y: 2.0, z: z + e * 0.95, color: '#ffbf7a', power: 6, range: 7 }) }); }
    const group = room.finish(); bulbs.into(group, breakables); group.add(powder); scene.add(group);
  }

  // ---- 5: engine ----------------------------------------------------------
  const EC = carZ(5), consolePos = new THREE.Vector3(0, 0, EC - 8.6);
  {
    const { room, a, lamps, done } = steel(5, 0x424f59, false, { color: '#d9e4ee', power: 27, text: 7, front: false }), { s } = a, z = EC - CAR_LENGTH / 2 + 0.1;
    floorStrip(a, cm.plate, 0, 0.001, HALF * 2, EC + CAR_LENGTH / 2, z, [0.5, 0.5], 0x5d646e); floorStrip(a, sm.grate, 0, 0.012, 1.06, EC + 10.8, EC - 8.3, [0.3, 0.3]); for (const e of [-1, 1]) s.box(SURF.steel, 0x7a6420, e * 0.55, 0.01, EC + 1.25, 0.05, 0.022, 19.1, { r: 0.005 });
    // Machines, two by two; the gap on the right holds a tool chest
    const kinds = [[dieselBlock(cm), generator(cm, sm)], [transformer(cm, sm), null], [cabinets(cm, sm), turbine(cm)]];
    for (const e of [-1, 1]) for (let k = 0; k < 3; k++) { const zz = EC + 7.2 - k * 5.2, q = kinds[k][e < 0 ? 0 : 1]; if (!q) { crate(1.65, zz, 1.1, 1.1, 1.6, 0x4a5a63); continue; } room.stamp(q, new THREE.Matrix4().makeRotationY(e < 0 || k === 0 ? 0 : Math.PI).setPosition(e * 1.72, 0, zz)); solid(e * 1.72, 0, zz, 1.15, 1.5, 3.0); }
    lights.add({ x: -1.0, y: 1.0, z: EC + 2.0, color: '#6fd4f0', power: 1.4, range: 3.2 }); for (const [x, q] of [[-0.95, 4.6], [0.95, -0.8]]) lights.add({ x, y: 1.9, z: EC + q, color: '#ffb468', power: 4.5, range: 5 });
    // Overhead: cables, steam and coolant, with flanges and hand wheels
    const tray = cableTray(cm, 18, 3); for (const e of [-1, 1]) room.stamp(tray, new THREE.Matrix4().makeRotationY(e < 0 ? 0 : Math.PI).setPosition(e * 1.12, 2.62, EC + 1.4));
    const duct = unit((q) => { for (const [x, y, r, c] of [[1.94, 2.12, 0.075, 0x6a4a2c], [2.08, 1.88, 0.045, 0x55606c], [1.98, 1.74, 0.03, 0x7a2a20]]) { pipe(q.s, [[x, y, 9.6], [x, y, -7.4]], r, r > 0.07 ? [0.31, 0.85, 0, 1.4] : SURF.satin, c); for (const zz of [7.6, 3.0, -1.4, -5.8]) { flange(q.s, x, y, zz + r * 5, r * 1.75, 'z', undefined, 6); q.s.box(SURF.steel, 0x343c46, x + 0.1, y, zz + 0.9, 0.26, 0.03, 0.05, { r: 0.006 }); } } for (const zz of [4.7, -0.4]) { q.s.box(SURF.steel, 0x59616c, 1.94, 2.12, zz, 0.2, 0.2, 0.2, { r: 0.04 }); valve(q.s, 1.8, 2.12, zz, 0.1); } pipe(q.s, [[1.94, 2.12, 3.6], [1.94, 1.5, 3.6], [1.9, 1.2, 3.6]], 0.05, [0.31, 0.85, 0, 1.4], 0x6a4a2c); });
    room.stamp(duct, new THREE.Matrix4().makeTranslation(0, 0, EC)); room.stamp(duct, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, EC + 1.8), 0.85);
    // Cab
    room.stamp(windscreen(cm), new THREE.Matrix4().makeTranslation(0, 0, z)); solid(0, 0, z, 5, 4, 0.3); const front = new Fragile(pane, paneMat); for (const e of [-1, 1]) front.add(new THREE.Matrix4().makeScale(1.9, 1.26, 1).setPosition(e * 1.09, 1.66, z), { kind: 'pane', hits: 3, color: 0x9fb4c8, draught: { x: 0, y: 0, z: 1 } });
    room.stamp(driverDesk(cm), new THREE.Matrix4().makeTranslation(0, 0, consolePos.z - 0.9)); solid(0, 0, consolePos.z - 0.9, 3.6, 1.05, 0.7); const throttle = (y: number) => s.rod(SURF.steel, 0x9aa2ad, 0, y, consolePos.z - 0.79, 0.016, 0.26, { seg: 10 }); throttle(1.05); s.ball([0.2, 0.02, 0, 1.5], 0xa01c14, 0, 1.2, consolePos.z - 0.79, 0.05, 0.05, 0.05, 16);
    for (const e of [-1, 1]) room.stamp(tipUpSeat(cm), onWall(e, EC - 7.9)); lights.add({ x: 0, y: 1.55, z: consolePos.z - 0.5, color: '#ffb84a', power: 2.2, range: 3 }); cage(a, 0, 2.86, EC - 9.2); lamps.add(new THREE.Matrix4().makeTranslation(0, 2.85, EC - 9.2), { kind: 'lamp', hits: 1, lamp: lights.add({ x: 0, y: 2.3, z: EC - 9.2, color: '#cfe0f4', power: 7, range: 6 }), color: '#cfe0f4' });
    const group = done(); front.into(group, breakables); const read = cabScreens(), show = new THREE.MeshBasicMaterial({ map: read }); show.color.setScalar(1.15);
    DESK_SCREENS.forEach((x, i) => { const g = new THREE.PlaneGeometry(0.46, 0.26), uv = g.attributes.uv; for (let q = 0; q < 4; q++) uv.setX(q, (i + uv.getX(q)) / 4); const m = new THREE.Mesh(g, show); m.rotation.x = 0.405 - Math.PI / 2; m.position.set(x, 0.955 + 0.034 * Math.cos(0.405) + 0.03 * Math.sin(0.405) + 0.002, consolePos.z - 0.81 + 0.034 * Math.sin(0.405) - 0.03 * Math.cos(0.405)); group.add(m); breakables.add({ kind: 'screen', at: { x, y: 0.99, z: consolePos.z - 0.82 }, size: { x: 0.46, y: 0.14, z: 0.26 }, hits: 1, mesh: m }); });
    // Nose of the train, seen over the desk
    const nose = new THREE.Mesh(engineNose(), cm.model); nose.position.z = z - 0.12; scene.add(nose);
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
  scene.add(b.build(24));
  // Luggage in the empty bays, and what rolls about on a train. A hard knock of the rails makes the nearest of it hop
  const loose = new LooseThings(world), bay = (i: number, k: number) => carZ(i) + 8.2 - k * BAY_LEN, cargo = carZ(3);
  for (const [x, z, ry, tint, how] of [[-1.9, bay(0, 3) + 0.25, 0.1, 0xffffff, 1], [-1.35, bay(0, 3) - 0.3, 1.4, 0xc98a90, 0], [1.85, bay(0, 1), 1.7, 0x9fc4b8, 1], [1.8, bay(0, 6) + 0.2, 0.3, 0xffffff, 0], [-1.85, bay(1, 1) - 0.1, 1.5, 0x9fc4b8, 1], [-1.75, bay(1, 6), 0.2, 0xc98a90, 0], [1.75, bay(1, 4) + 0.3, 0.15, 0xffffff, 1], [1.4, bay(1, 4) - 0.35, 1.2, 0xc98a90, 0], [-1.85, carZ(2) - 1.1, 1.6, 0xffffff, 1]] as const) loose.put('suitcase', x, z, { ry, tint, stand: !!how });
  for (const [x, z, ry, lie, y] of [[1.5, bay(0, 0) - 0.12, 0, 0, 0.74], [-1.2, bay(0, 3) + 0.5, 1.3, 1], [1.5, bay(1, 2) - 0.05, 2, 0, 0.74], [-1.75, carZ(2) - 1.8, 0.8, 1], [-1.6, carZ(2) - 0.7, 0, 0], [1.3, FC + 3.4, 1, 0, 1.15]] as const) loose.put('bottle', x, z, { ry, lie: !!lie, y });
  for (const [x, z, ry, tint, lie, y] of [[1.3, bay(0, 1) - 0.4, 0.4, 0xd2303a, 1], [-1.3, bay(1, 1) + 0.4, 2, 0x2f8fd0, 1], [1.5, carZ(5) + 2.1, 1, 0xe0a030, 0, 1.1], [-0.9, FC - 4.3, 0.6, 0x3fae6a, 1], [-0.75, cargo + 5.8, 1.5, 0xd2303a, 1]] as const) loose.put('can', x, z, { ry, tint, lie: !!lie, y });
  for (const [x, z, ry, y] of [[1.55, cargo - 4.1, 0.2, 1.15], [-2.0, cargo - 4.1, 1.5], [-1.95, cargo - 9, 0.1], [2, cargo + 4.2, 1.6]] as const) loose.put('carton', x, z, { ry, y });
  for (const [x, z, ry, tint] of [[-1.98, cargo + 1.2, 0.1, 0x6a7048], [-2.2, FC + 1, 0.05, 0xa8332a], [-2.15, FC - 1.7, 0.3, 0x6a7048], [2.0, carZ(5) + 9.6, 1.5, 0xa8332a], [2.05, carZ(5) + 0.4, 0.1, 0x6a7048]] as const) loose.put('jerrycan', x, z, { ry, tint });
  scene.add(loose.build(mats.model));

  const snow = new Weather({ count: 5600, box: [40, 20, 60], velocity: [1.5, -3.2, 30], width: 0.016, length: 0.34, color: '#dbe8ff', alpha: 0.62, soft: 0.55 });
  snow.mesh.material.uniforms.uRoof.value.set(2.56, 3.4, FC - CAR_LENGTH / 2 - 0.4, FC + CAR_LENGTH / 2 + 0.4);
  scene.add(snow.mesh);

  // Tunnel lamps sweeping past: two real lights that jump from lamp to lamp
  const sweep = [0, 1].map(() => { const l = new THREE.PointLight(0xffb35a, 0, 16, 1.7); scene.add(l); return l; });
  const navGrid = new NavGrid(world, { minX: -2.7, maxX: 2.7, minZ: EC - 11, maxZ: 1 }, 0.36);
  let boardTimer = 0, brown = 1, mirrored = true;
  /** Only the carriages one could look into are drawn: from here on until a shut door. From outside, all of them. */
  const look = (eye: THREE.Vector3) => {
    const all = Math.abs(eye.x) > 2.9 || eye.y > 3.1 || eye.z > 0.5; let here = 0; while (here < CARS.length - 1 && eye.z < carZ(here) - CAR_LENGTH / 2 + 0.1) here++;
    let from = here, to = here; while (from > 0 && doors[from - 1].ajar) from--; while (to < CARS.length - 1 && doors[to].ajar) to++; rooms.forEach((q, i) => { if (q) q.group.visible = all || (i >= from && i <= to); });
  };

  const map: TrainMap = {
    scene, collision: world, nav: navGrid, lights, mats, pads, surroundings: [outdoors, cabin], breakables, mirror: null, unmirrored: [], tint: [0.95, 1.0, 1.08], footstep: 'metal', loose,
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
      cm.wash.color.setScalar(brown); cm.fixture.color.setScalar(0.08 + 0.92 * Math.max(0, (brown - 0.2) / 0.8));
      // Indoors the lamps and the moon do the work; the sky only fills outside
      const roof = map.indoors(eye.z), warm = Math.abs(eye.x) < 2.9 && eye.z > carZ(2) - CAR_LENGTH / 2; hemi.intensity = (roof ? 0.26 : 0.62) * (1 - map.dark * 0.8); moon.intensity = 1.15 * (1 - map.dark);
      if (warm !== mirrored) { mirrored = warm; scene.environment = warm ? cabin : outdoors; } scene.environmentIntensity = warm ? 0.3 * brown + 0.05 : 0.32 - map.dark * 0.2;
      SWAY.value.set(Math.sin(time * 0.9) * 0.008, time, 0.011 + map.dark * 0.006); look(eye);
      sweep.forEach((l, i) => {
        const gap = 20, phase = ((s + i * 10 - 5) % gap) - gap / 2;
        l.position.set(i ? 3.7 : -3.7, 1.75, eye.z + phase);
        l.intensity = 34 * map.dark;
      });
      snow.mesh.visible = t < 0.5;
      snow.update(dt, eye); pads.update(dt, time);
      for (const d of doors) if (d.update(dt, [eye, ...map.people])) onDoor();
      boardTimer -= dt;
      if (boardTimer <= 0) { boardTimer = 0.25; drawBoard(map.section); }
      lights.update(dt, eye); loose.see(eye);
    },
  };
  // Tidy numbers for the first frame.
  map.dark = clamp(tunnelFactor(0), 0, 1);
  return map;
}
