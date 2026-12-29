import * as THREE from 'three';
import { DETAIL } from '../world/detail';
import { Batcher } from '../world/Batcher';
import { crane, dressFront, dressRoof, farTower, type Face, type Keep, type Masts } from '../world/buildings';
import { Breakables } from '../world/breakables';
import { CAR_SIZE, addCar, carModel, motorbike, type CarKind, type CarOpts } from '../world/cars';
import { CollisionWorld } from '../world/Collision';
import { Flyers } from '../world/flyers';
import { breathe, foliageMaterial } from '../world/foliage';
import { LightPool } from '../world/LightPool';
import { LooseThings } from '../world/looseThings';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import { PadField } from '../world/pads';
import { binBag, crate as crateShape, emitter, planter, roadBarrier, shieldBarrier, vendingMachine } from '../world/props';
import { pick, seeded } from '../world/random';
import { Sculpt } from '../world/sculpt';
import { ScreenWall, screenMaterial } from '../world/screens';
import { PrintAtlas, SignAtlas } from '../world/signs';
import { HAZE_FLOOR } from '../world/facadeMaterial';
import { Beacons, Steam, alley, drain, lanternPaper, litter, manhole, noodleBar, prints, type Vent } from '../world/streetParts';
import { brickwork, grit } from '../world/textures';
import { Weather } from '../world/Weather';
import { WetMirror, type GroundKind } from '../world/WetGround';
import { Barrier, type GameMap } from './GameMap';
import { plazaKiosk } from '../world/plazaKiosk';

const FRONT = 12.5;
const FOG = 0x0b0e1d;

export interface CityMap extends GameMap {
  /** Closes the avenue until the ambush is over. */
  roadblock: Barrier;
  gate: Barrier;
  kiosk: THREE.Vector3;
  bar: THREE.Vector3;
  /** 0 idle, 1 finished: drives the ring around the data kiosk. */
  setDownload(v: number): void;
  setAlarm(on: boolean): void;
}

/** Clouds lit from the streets below, and behind the real towers three more rows of them, each paler than the one before. */
function sky(): THREE.Mesh {
  return new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vP;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { return n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.27 + n(p * 4.3 + 7.0) * 0.14 + n(p * 9.1) * 0.09; }
      void main() {
        vec3 d = normalize(vP); float y = max(d.y, 0.0); vec2 p = d.xz / (y + 0.16) * 1.3;
        vec3 low = mix(vec3(0.120, 0.044, 0.098), vec3(0.042, 0.078, 0.150), smoothstep(-0.6, 0.7, d.x + 0.35 * sin(d.z * 3.0)));
        vec3 col = mix(low * 1.15, vec3(0.009, 0.012, 0.028), smoothstep(0.0, 0.5, y));
        // Undersides of clouds: thick parts catch the city, gaps stay black. A second look, one step along, gives them body
        float c = fbm(p), c2 = fbm(p + normalize(d.xz) * -0.22), body = smoothstep(0.42, 0.72, c), lit = clamp(0.5 + (c - c2) * 3.2, 0.0, 1.0);
        col += low * body * (0.35 + 1.0 * lit) * smoothstep(0.02, 0.22, y) * (1.0 - 0.6 * smoothstep(0.35, 0.9, y));
        float a = atan(d.z, d.x); // Far towers
        for (int i = 0; i < 3; i++) {
          float k = float(i), cells = 150.0 - k * 34.0, u = a / 6.2832 * cells + k * 13.7, id = floor(u), f = fract(u), q = h(vec2(id, k)), tall = (0.075 + 0.055 * k) * (0.35 + 0.65 * q * q) * (0.6 + 0.8 * n(vec2(id * 0.13, k))), in2 = step(0.06 * h(vec2(id, 9.0)), f) * step(f, 1.0 - 0.1 * h(vec2(id, 5.0)));
          tall += 0.012 * step(0.35, f) * step(f, 0.62) * step(0.5, h(vec2(id, 3.0))) + 0.03 * step(abs(f - 0.5), 0.025) * step(0.7, h(vec2(id, 4.0)));
          if (y < tall * in2 + 0.004) {
            vec3 wall = mix(low * 1.1, vec3(0.018, 0.022, 0.045), 0.30 + 0.28 * k) * (0.7 + 0.3 * q); vec2 w = vec2(f * (9.0 - k), y * 420.0 / (1.0 + k * 0.5)), g = fract(w); float on = step(0.80, h(floor(w) + id * 7.0)) * step(0.2, g.x) * step(g.x, 0.8) * step(0.25, g.y) * step(g.y, 0.8);
            wall += mix(vec3(0.55, 0.36, 0.18), vec3(0.28, 0.42, 0.55), step(0.6, h(vec2(id, 6.0)))) * on * (0.14 + 0.12 * k); col = mix(wall, low * 1.5, 0.75 * exp(-y * (26.0 - 5.0 * k)));
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
}

/** A koi made of light, circling above the plaza. */
function koi(): { object: THREE.Points; update: (t: number) => void } {
  const n = 9000, pos = new Float32Array(n * 3), seed = new Float32Array(n), r = seeded(5);
  for (let i = 0; i < n; i++) {
    const kind = r();
    let x = 0, y = 0, z = 0;
    if (kind < 0.68) { // Body
      const t = r(), a = r() * Math.PI * 2, girth = Math.sin(Math.pow(t, 0.62) * Math.PI) * 0.95 + 0.05;
      x = (0.5 - t) * 8; y = Math.sin(a) * girth * 1.15; z = Math.cos(a) * girth * 0.8;
    } else if (kind < 0.86) { // Tail
      const t = r(), s = r() * 2 - 1;
      x = -3.7 - t * 2.4; y = s * t * 1.9 * (1 - 0.3 * Math.abs(s)); z = (r() - 0.5) * 0.12;
    } else { // Fins
      const t = r(), side = r() < 0.5 ? -1 : 1;
      if (r() < 0.5) { x = 1.6 - t * 1.5 - r() * 0.8; y = -0.4 - t * 0.5; z = side * (0.7 + t * 1.7); }
      else { x = 0.9 - r() * 2.4; y = 0.95 + r() * 0.8 * (1 - Math.abs(x) * 0.3); }
    }
    pos.set([x, y, z], i * 3); seed[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aSeed; uniform float uTime; varying vec3 vC;
      void main() {
        vec3 p = position; float w = smoothstep(2.5, -6.0, p.x);
        p.z += sin(uTime * 2.6 + p.x * 0.75) * w * 1.5;
        p += normalize(p + 0.001) * sin(uTime * 3.0 + aSeed * 60.0) * 0.035;
        float patchy = step(0.52, sin(position.x * 1.7 + 1.0) * cos(position.y * 1.4 + position.z * 2.1) + 0.5);
        vC = mix(vec3(0.25, 0.85, 1.0), vec3(1.0, 0.22, 0.38), patchy) * (0.10 + 0.16 * step(0.06, fract(aSeed * 13.0 + uTime * 0.4)));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(70.0 / -mv.z, 1.0, 5.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC * (1.0 - d * 1.6), 1.0); }',
  });
  const object = new THREE.Points(g, mat);
  object.frustumCulled = false;
  object.scale.setScalar(1.25);
  return {
    object,
    update(t) {
      const a = t * 0.22;
      object.position.set(Math.cos(a) * 5.5, 10.5 + Math.sin(t * 0.5) * 0.7, -92 + Math.sin(a) * 5.5);
      object.rotation.set(0, -a - Math.PI / 2, Math.sin(t * 0.5) * 0.08);
      mat.uniforms.uTime.value = t;
    },
  };
}

export function buildCity(renderer: THREE.WebGLRenderer): CityMap {
  const r = seeded(2077);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.0085);
  scene.environment = neonEnvironment(renderer, 'city');
  scene.environmentIntensity = 0.42;
  const mats = makeMaterials({ wet: 1, rim: 0x1c2a4c });
  const world = new CollisionWorld();
  const lights = new LightPool(11);
  const mirror = new WetMirror(0);
  const b = new Batcher(), trim = new Batcher(), signs = new SignAtlas(), wall = new ScreenWall();
  /** `props` casts shadows. `fine` is small dressing in its own batch: no shadows, not in the puddles, gone from far away. */
  const props = new Sculpt(), fine = new Sculpt(), print = new PrintAtlas(), printed = prints(print), breakables = new Breakables(), vents: Vent[] = [];
  scene.add(sky(), lights.group, new THREE.HemisphereLight(0x4a62a0, 0x1a0f1c, 0.75));
  const moon = new THREE.DirectionalLight(0x8fa8e6, 0.35);
  moon.position.set(-30, 80, 20);
  scene.add(moon);

  // ---- Ground -------------------------------------------------------------
  const roadTex = grit(9, 150, 95);
  const wetPaint = (color: number, wet: number, rough = 0.85, kind: GroundKind = 'plain') => {
    const m = mirror.patch(new THREE.MeshStandardMaterial({ map: roadTex, vertexColors: true, color, roughness: rough, metalness: 0 }), wet, kind);
    m.userData.tile = [6, 6];
    return m;
  };
  const road = wetPaint(0x343740, 1, 0.8, 'street'), pave = wetPaint(0x5a5e68, 0.72, 0.85, 'pavement'), line = wetPaint(0xb9bcc4, 0.8);
  b.box(road, 0, -1, -35, 260, 1, 260);
  const slabBox = (x0: number, x1: number, z0: number, z1: number, h = 0.16) => {
    const w = x1 - x0, d = z1 - z0;
    b.box(pave, (x0 + x1) / 2, 0, (z0 + z1) / 2, w, h, d);
    world.add((x0 + x1) / 2, 0, (z0 + z1) / 2, w, h, d);
  };
  slabBox(-FRONT, -8, 41, 58); slabBox(-FRONT, -8, -29, 36); slabBox(-FRONT, -8, -66, -43);
  slabBox(8, FRONT, -10, 58); slabBox(8, FRONT, -29, -14); slabBox(8, FRONT, -66, -43);
  for (const x of [-7.98, 7.98]) for (let z = 57; z > -66; z -= 1.5) if (r() > 0.05) b.box(mats.matte, x, 0, z, 0.2, 0.17, 1.44, { color: 0x666b76 });
  for (let z = 56; z > -64; z -= 7) b.box(line, 0, 0, z, 0.16, 0.012, 3.4);
  for (const x of [-4, 4]) for (let z = 56; z > -64; z -= 5) b.box(line, x, 0, z, 0.1, 0.012, 1.8);
  for (const z of [3, -61]) for (let x = -7; x <= 7; x += 1.4) b.box(line, x, 0, z, 0.7, 0.012, 3.4);
  for (let i = 0; i < 16; i++) { const x = -6 + r() * 12, z = 50 - i * 7; manhole(fine, x, z, i); if (i % 4 === 1) vents.push({ x, y: 0.03, z, wide: 1.0, tall: 3.0, color: ['#6a5a86', '#8a5a50', '#4f6a80'][i % 3], thick: 0.3, n: 9, speed: 0.12, lean: [0.9, 0.5] }); }
  for (let z = 52; z > -64; z -= 11) for (const e of [-1, 1]) if (z > -28 || z < -45) { drain(fine, e * 7.7, z, 0.36, 0.7); litter(fine, trim, print, printed, e * 7.72, z - 3, e * 7.72, z + 3, 16, 0.3, 0, z * 3 + e); litter(fine, trim, print, printed, e * 12.1, z - 4, e * 12.1, z + 4, 10, 0.6, 0.16, z * 5 + e); }
  litter(fine, trim, print, printed, -44, 38.5, -13, 38.5, 90, 4.2, 0, 7);

  // ---- Buildings ----------------------------------------------------------
  const tints = [0x8d94a8, 0x6d7488, 0xa39a96, 0x5d6274, 0x7f7a8c, 0x72808a];
  const beacon = (x: number, y: number, z: number) => { b.cyl(mats.metal, x, y, z, 0.06, 6, { color: 0x30333c }); masts.push([x, y + 6, z, 1]); };
  const masts: Masts = [];
  /** Relief waits until screens and signs are hung, so nothing grows through them. */
  const keep: { screens: Keep[]; signs: Keep[] } = { screens: [], signs: [] }, later: (() => void)[] = [];
  const building = (x0: number, x1: number, z0: number, z1: number, h: number, style: number, faces: string, o: { shops?: boolean; solid?: boolean } = {}) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, tint = pick(r, tints);
    const shift: [number, number] = [Math.floor(r() * 8) / 8, Math.floor(r() * 16) / 16];
    const base = o.shops === false ? 0 : 4.1;
    if (base) {
      b.box(mats.shops, x, 0, z, w + 0.1, base, d + 0.1, { uvShift: [Math.floor(r() * 10) / 10, Math.floor(r() * 2) / 2] });
      b.box(mats.sheet, x, base, z, w + 0.9, 0.24, d + 0.9, { color: 0x3a3e4a });
    }
    b.box(mats.facades[style], x, base, z, w, h - base, d, { color: tint, uvShift: shift });
    b.box(mats.concrete, x, h, z, w + 0.4, 0.9, d + 0.4, { color: 0x4a4e59 });
    later.push(() => { for (const face of faces) dressFront(b, trim, mats, { x0, x1, z0, z1, base, h, style, face: face as Face, shops: !!base, tint }, Math.round(x * 31 + z * 7 + face.charCodeAt(0)), keep); });
    if (h > 34) {
      const h2 = h * (0.35 + r() * 0.4);
      b.box(mats.facades[(style + 1) % 4], x, h + 0.9, z, w * 0.66, h2, d * 0.7, { color: pick(r, tints), uvShift: shift });
      if (r() < 0.7) beacon(x, h + h2 + 0.9, z);
    } else {
      dressRoof(b, trim, mats, x, h + 0.9, z, w, d, Math.round(x * 5 + z));
    }
    if (r() < 0.55) for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) b.box(mats.glow, cx + Math.sign(cx - x) * 0.21, base + 0.3, cz + Math.sign(cz - z) * 0.21, 0.12, h - base, 0.12, { color: hdr(pick(r, ['#ff2f7d', '#22d3ff', '#7a4dff']), 0.9) });
    if (o.solid !== false) {
      // Shopfronts stand out a little, and their solid box with them, or bullet marks end up behind the glass.
      if (base) world.add(x, 0, z, w + 0.1, base, d + 0.1);
      world.add(x, base, z, w, Math.max(h, 20) - base, d);
    }
  };
  // West side
  building(-34, -FRONT, 41, 62, 30, 3, 'EN'); building(-34, -FRONT, 14, 36, 24, 0, 'ES'); building(-34, -FRONT, -8, 14, 44, 2, 'E'); building(-34, -FRONT, -29, -8, 21, 3, 'E'); building(-34, -FRONT, -66, -43, 38, 1, 'EN');
  // East side
  building(FRONT, 36, 34, 62, 36, 1, 'W'); building(FRONT, 36, 10, 34, 26, 3, 'W'); building(FRONT, 36, -10, 10, 40, 0, 'WN'); building(FRONT, 23, -29, -14, 18, 3, 'WSE'); building(FRONT, 23, -66, -43, 22, 0, 'WEN');
  building(27.5, 50, -29, -14, 48, 2, 'W'); building(27.5, 50, -72, -43, 34, 3, 'WN');
  building(23, 50, -14, -10.02, 14, 3, 'N', { shops: false, solid: false }); world.add(33, 0, -12, 11, 20, 4);
  // Around the plaza
  building(-56, -32, -96, -66.02, 52, 1, 'ES'); building(-56, -32, -126, -96.02, 40, 2, 'E');
  building(32, 56, -98, -72.02, 46, 0, 'W'); building(32, 56, -126, -98.02, 58, 1, 'W');
  // Alley where the story starts
  building(-60, -46, 30, 48, 32, 3, 'E'); building(-46, -34, 41, 56, 27, 0, 'N', { shops: false }); building(-46, -34, 22, 36, 34, 3, 'S', { shops: false });
  // South end
  building(-14, 14, 66, 84, 60, 2, 'N');

  // Skyline, never reachable. Streets glow between the towers, so every row stands paler than the one in front of it.
  HAZE_FLOOR.uHazeY.value = 2; HAZE_FLOOR.uHazeDepth.value = 34; HAZE_FLOOR.uHazeA.value.set('#5a2148'); HAZE_FLOOR.uHazeB.value.set('#17405f'); HAZE_FLOOR.uHazeFrom.value.set(70, 230);
  const far = new Batcher();
  for (let i = 0; i < 120; i++) {
    const a = r() * Math.PI * 2, dist = 85 + r() * 210;
    const x = Math.cos(a) * dist, z = -35 + Math.sin(a) * dist * 1.15;
    if ((Math.abs(x) < 62 && z > -150 && z < 95) || Math.abs(z + 36) < 20) continue; // The last keeps a lane open for air traffic
    farTower(far, mats, x, 0, z, 14 + r() * 20, 14 + r() * 20, 45 + Math.pow(r(), 2) * 190, i * 13 + 5, pick(r, tints), masts);
  }
  crane(far, mats, -70, 0, -150, 84, 0.5, masts); crane(far, mats, 74, 0, 24, 92, 2.6, masts, 0x7a3a2a); crane(far, mats, -84, 0, 66, 86, -0.4, masts);

  // ---- Raised highway -----------------------------------------------------
  const HZ = -36, E0 = Math.PI / 2;
  b.box(mats.concrete, 0, 8.6, HZ, 300, 1.3, 13, { color: 0x7a808d });
  for (const s of [-1, 1]) {
    b.box(mats.concrete, 0, 9.9, HZ + s * 6.3, 300, 0.75, 0.42, { color: 0xa2a7b2 }); b.box(mats.concrete, 0, 8.45, HZ + s * 6.1, 300, 0.5, 0.9, { color: 0x6a707c });
    for (const y of [10.95, 11.3]) b.cyl(mats.metal, 0, y - 150, HZ + s * 6.3, 0.05, 300, { rz: E0, seg: 8, color: 0x8b919d });
    for (let x = -60; x <= 60; x += 2.5) { b.box(mats.metal, x, 10.6, HZ + s * 6.3, 0.09, 0.8, 0.12, { color: 0x555b67 }); if (x % 5 === 0) b.box(mats.concrete, x, 8.3, HZ + s * 6.32, 0.34, 2.36, 0.66, { color: 0x8a909c }); }
    b.box(mats.glow, 0, 10.68, HZ + s * 6.3, 300, 0.05, 0.1, { color: hdr('#ff8a2a', 2.6) });
    b.box(mats.glow, 0, 8.52, HZ + s * 6.57, 300, 0.08, 0.05, { color: hdr('#25d8ff', 2.2) });
    // Pipes and cable trays along the underside
    b.cyl(mats.metal, 0, 8.05 - 150, HZ + s * 4.6, 0.16, 300, { rz: E0, seg: 10, color: 0x6d5a4c }); b.box(mats.sheet, 0, 8.05, HZ + s * 3.4, 300, 0.12, 0.5, { color: 0x4a4f5a });
  }
  for (let x = -60; x <= 60; x += 6) b.box(mats.concrete, x, 8.1, HZ, 0.5, 0.52, 12.4, { color: 0x6d737f });
  const pier = (x: number, w: number, d: number, cap: number) => {
    const c = 0x868c98; world.add(x, 0, HZ, w, 8.6, d);
    // Eight sides, a wider foot, and a head that spreads under the road
    b.box(mats.concrete, x, 0, HZ, w, 8.6, d * 0.72, { color: c }); b.box(mats.concrete, x, 0, HZ, w * 0.72, 8.6, d, { color: c });
    for (const [y, h, k] of [[7.5, 0.9, 1], [7.0, 0.5, 0.72], [6.6, 0.4, 0.46]] as const) b.box(mats.concrete, x, y, HZ, w + (cap - w) * k, h, d + (11 - d) * k, { color: c });
    b.box(mats.sheet, x, 0, HZ, w + 0.03, 0.5, d + 0.03, { color: 0x2b2e36 });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(mats.matte, x + (i / 5 - 0.5) * w * 0.6, 0.56, HZ + s * (d / 2 + 0.008), w * 0.07, 0.5, 0.012, { rz: 0.5, color: i % 2 ? 0x17181b : 0xd99a1c });
    for (const s of [-1, 1]) { b.box(mats.glow, x, 1.2, HZ + s * (d / 2 + 0.01), w * 0.7, 0.07, 0.02, { color: hdr('#ffc21a', 1.2) }); b.box(mats.sheet, x + w * 0.2, 1.9, HZ + s * (d / 2 + 0.06), 0.44, 0.7, 0.14, { color: 0x8b919d }); b.box(mats.glow, x + w * 0.2 + 0.12, 2.42, HZ + s * (d / 2 + 0.135), 0.06, 0.06, 0.01, { color: hdr('#4dff9d', 2) }); }
    b.cyl(mats.metal, x - w * 0.3, 2.6, HZ + d / 2 + 0.08, 0.05, 5, { seg: 8, color: 0x565b66 });
  };
  for (const x of [-54, -18, 18, 54]) pier(x, 2.2, 2.6, 5);
  for (const x of [-9, 9]) pier(x, 1.5, 1.9, 3.2);
  for (const x of [-5, 5]) { b.box(mats.glow, x, 8.5, HZ, 0.25, 0.08, 6, { color: hdr('#e8f0ff', 3) }); lights.add({ x, y: 7.6, z: HZ, color: '#cfe0ff', power: 46, range: 20, flicker: x > 0 ? 0.8 : 0 }); }
  // The space under the highway is fenced off to the west and past the side street.
  for (const x of [-22, 27.7]) { for (let z = -43; z <= -29; z += 1.4) b.box(mats.metal, x, 0, z, 0.08, 3.2, 0.08, { color: 0x666b78 }); b.box(mats.metal, x, 3.1, HZ, 0.1, 0.1, 14, { color: 0x666b78 }); b.box(mats.metal, x, 1.5, HZ, 0.05, 0.06, 14, { color: 0x666b78 }); world.add(x, 0, HZ, 0.3, 6, 14.2, { bulletproof: false, kind: 'metal' }); }
  world.add(-28, 0, HZ, 12, 8, 14, { bulletproof: false });

  // ---- Station ------------------------------------------------------------
  b.box(mats.facades[1], 0, 6.2, -132, 66, 26, 18, { color: 0x8a93ad });
  later.push(() => dressFront(b, trim, mats, { x0: -33, x1: 33, z0: -141, z1: -123, base: 6.2, h: 32.2, style: 1, face: 'S', shops: false, tint: 0x8a93ad }, 9, keep));
  for (const s of [-1, 1]) { b.box(mats.shops, s * 20, 0, -131, 27, 4.2, 18, { uvShift: [0.2 + s * 0.2, 0] }); b.box(mats.sheet, s * 20, 4.2, -131, 27.1, 2, 18.1, { color: 0x4a5164 }); b.box(mats.glow, s * 20, 4.3, -121.93, 27, 0.06, 0.04, { color: hdr('#ffcf5e', 2) }); world.add(s * 20, 0, -131, 28, 20, 18); }
  b.box(mats.sheet, 0, 6.2, -121.5, 66, 0.5, 4.5, { color: 0x454b5a }); for (let x = -32; x <= 32; x += 4) b.box(mats.sheet, x, 5.95, -121.4, 0.18, 0.3, 4.2, { color: 0x59606f });
  b.box(mats.glow, 0, 6.12, -119.4, 66, 0.1, 0.1, { color: hdr('#ffcf5e', 3.2) });
  b.box(pave, 0, 0, -131, 12.6, 0.1, 18); b.box(mats.matte, 0, 0, -139.6, 13, 7, 0.5, { color: 0x99a1b5 }); world.add(0, 0, -139.6, 14, 8, 0.6);
  for (let i = 0; i < 5; i++) { b.box(mats.glow, 0, 5.9, -124 - i * 3.2, 9, 0.08, 0.35, { color: hdr('#fff1d6', 2.4) }); }
  for (const x of [-4.5, -1.5, 1.5, 4.5]) { b.box(mats.metal, x, 0, -125.5, 0.5, 1.05, 2, { color: 0xaab2c2 }); b.box(mats.glow, x, 1.05, -125, 0.4, 0.03, 0.5, { color: hdr('#38ffb0', 2.4) }); world.add(x, 0, -125.5, 0.5, 1.1, 2, { kind: 'metal' }); }
  lights.add({ x: 0, y: 5, z: -127, color: '#ffe3b0', power: 60, range: 22 });
  for (const x of [-22, -8, 8, 22]) { b.cyl(mats.concrete, x, 0, -119.8, 0.5, 6.0, { seg: 20, color: 0xa0a7ba }); b.cyl(mats.sheet, x, 0, -119.8, 0.62, 0.5, { seg: 20, color: 0x3c414e }); b.cyl(mats.concrete, x, 5.5, -119.8, 0.5, 0.5, { top: 0.85, seg: 20, color: 0xa0a7ba }); b.cyl(mats.glow, x, 0.52, -119.8, 0.56, 0.04, { seg: 20, color: hdr('#ffcf5e', 1.6) }); world.add(x, 0, -119.8, 1, 6.2, 1); lights.add({ x, y: 5.2, z: -118, color: '#ffd08a', power: 26, range: 14 }); }

  // ---- Screens ------------------------------------------------------------
  const frame = (x: number, y: number, z: number, w: number, h: number, ry: number, seed: number, glow: string, power = 50) => {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    b.box(mats.metal, x - nx * 0.2, y - h / 2 - 0.2, z - nz * 0.2, w + 0.5, h + 0.4, 0.36, { ry, color: 0x1b1d25 });
    const flat = Math.abs(nx) < 0.5, hx = flat ? w / 2 + 0.4 : 1.6, hz = flat ? 1.6 : w / 2 + 0.4;
    keep.screens.push([x - hx, x + hx, y - h / 2 - 0.5, y + h / 2 + 0.5, z - hz, z + hz]);
    // Rim, brackets and a walkway for whoever changes the bulbs
    for (const e of [-1, 1]) { b.box(mats.sheet, x + (flat ? e * (w / 2 + 0.16) : 0) - nx * 0.05, y - h / 2 - 0.25, z + (flat ? 0 : e * (w / 2 + 0.16)) - nz * 0.05, 0.2, h + 0.5, 0.34, { ry, color: 0x555b68 }); b.box(mats.sheet, x - nx * 0.05, y + e * (h / 2 + 0.16) - 0.1, z - nz * 0.05, w + 0.52, 0.2, 0.34, { ry, color: 0x555b68 }); }
    b.box(mats.sheet, x + nx * 0.35, y - h / 2 - 0.42, z + nz * 0.35, w + 0.5, 0.07, 0.8, { ry, color: 0x3c414c }); b.box(mats.metal, x + nx * 0.72, y - h / 2 + 0.12, z + nz * 0.72, w + 0.5, 0.04, 0.04, { ry, color: 0x3c414c });
    for (let k = 0; k <= Math.round(w / 2); k++) { const q = (k / Math.round(w / 2) - 0.5) * (w + 0.4); b.box(mats.metal, x + nx * 0.72 + (flat ? q : 0), y - h / 2 - 0.38, z + nz * 0.72 + (flat ? 0 : q), 0.04, 0.52, 0.04, { color: 0x3c414c }); }
    wall.add(x, y, z, w, h, ry, seed);
    lights.add({ x: x + nx * 3, y: y - h * 0.2, z: z + nz * 3, color: glow, power, range: 15 + Math.max(w, h) });
  };
  const E = Math.PI / 2;
  frame(0, 22, -122.4, 30, 15, 0, 1.0, '#9fd4ff', 190);
  frame(-21, 15.5, -122.4, 8, 16, 0, 2.3, '#ff6aa8', 60); frame(21, 15.5, -122.4, 8, 16, 0, 5.1, '#ffd27a', 60);
  frame(-31.4, 20, -82, 12, 24, E, 3.7, '#ff5c9c', 130); frame(-31.4, 12, -108, 20, 10, E, 8.4, '#7fd0ff', 90);
  frame(31.4, 19, -86, 20, 10, -E, 6.2, '#ffb35e', 110); frame(31.4, 20, -112, 12, 24, -E, 9.9, '#8af0ff', 120);
  frame(-12.0, 13, 24, 11, 5.5, E, 4.4, '#ffb35e', 60); frame(12.0, 15, 46, 6, 12, -E, 12.7, '#ff5c9c', 60);
  frame(-12.0, 17, 3, 7, 14, E, 7.5, '#8af0ff', 70); frame(12.0, 14, 0, 12, 6, -E, 11.1, '#ff7a6a', 70);
  frame(-12.0, 12.5, -54, 14, 7, E, 13.3, '#9fd4ff', 70); frame(12.0, 11, -50, 5, 10, -E, 14.9, '#ffd27a', 55);
  frame(0, 15.2, -42.0, 13, 5.2, Math.PI, 15.2, '#9fd4ff', 10); frame(0, 13.8, -29.4, 14, 5.6, 0, 16.6, '#ff8ab8', 80);
  frame(0, 24, 65.6, 20, 10, Math.PI, 17.9, '#ffb35e', 60);

  // ---- Neon signs ---------------------------------------------------------
  const texts: [string, string, boolean, number][] = [
    ['ラーメン', '#ff4a3d', true, 5.2], ['酒場', '#ffb52e', true, 3], ['HOTEL', '#35e0ff', true, 5.4], ['電脳', '#ff3d92', true, 3.2], ['カラオケ', '#b06bff', true, 5], ['PACHI', '#ffe14a', true, 4.6],
    ['薬', '#4dff9d', true, 1.8], ['麻雀', '#ff5a3d', true, 3], ['BAR KITSUNE', '#ff7a2f', false, 1.1], ['NOVA ARCADE', '#35e0ff', false, 1.3], ['質屋', '#ffe14a', false, 1.4], ['無線', '#4dff9d', true, 2.8],
    ['24時間', '#ffffff', false, 1.0], ['夜市', '#ff3d92', false, 1.6], ['RYOKAN', '#ffb52e', true, 5], ['寿司', '#ff4a3d', true, 3],
  ];
  const made = texts.map(([t, c, v, h]) => ({ s: signs.add(t, c, { vertical: v }), h, c }));
  let k = 0;
  for (const side of [-1, 1]) for (let z = 55; z > -64; z -= 4.6) {
    if ((z < 42 && z > 35 && side < 0) || (z < -28 && z > -44) || (side > 0 && z < -9 && z > -15) || (side > 0 && z > 12 && z < 27)) continue;
    const n = made[k++ % made.length], w = n.h * n.s.aspect, y = 5.4 + r() * 5 + n.h / 2;
    const sx = side * (FRONT - 0.35 - w / 2), sz = z + r() * 1.6;
    signs.place(b, mats.metal, n.s, sx, y, sz, n.h, 0, 0.24, 0.65 + r() * 0.5);
    keep.signs.push([sx - w / 2, sx + w / 2, y - n.h / 2, y + n.h / 2, sz - 0.5, sz + 0.5]);
    for (const q of [-0.35, 0.35]) b.box(mats.metal, side * (FRONT - 0.2), y + q * n.h, sz, 0.6, 0.07, 0.07, { color: 0x4a4f5b });
    if (k % 2) lights.add({ x: side * (FRONT - 2.4), y: y - 1, z, color: n.c, power: 20, range: 13, flicker: r() < 0.16 ? 0.7 : 0 });
  }
  const station = signs.add('夜行 NIGHTLINE', '#ffd257', { size: 120, frame: false }), central = signs.add('中央駅 CENTRAL', '#ffffff', { size: 70, frame: false });
  signs.place(b, mats.metal, station, 0, 11.6, -121.8, 3.2, 0, 0.3); signs.place(b, mats.metal, central, 0, 7.8, -119.5, 1.1, 0, 0.2);
  const market = signs.add('9区 夜市', '#ff4a3d', { size: 96 });
  signs.place(b, mats.metal, market, 0, 7.2, 9, 1.7, 0, 0.3);
  b.box(mats.metal, 0, 8.05, 9, 25, 0.12, 0.12, { color: 0x353842 });

  keep.signs.push([8, 12.5, 2, 5.4, 15, 25]);
  for (const f of later) f();

  // ---- Noodle bar ---------------------------------------------------------
  const BZ = 20;
  world.add(11.15, 0, BZ, 2.7, 1.15, 8.2);
  noodleBar({ b, s: props, fine, mats, lights, brk: breakables, scene, print, p: printed, signs, vents, z: BZ });
  // A work lamp on an arm from the end post: Mako waits under it, so the contact can be found from across the street
  b.box(mats.metal, 8.6, 3.02, BZ - 4.55, 0.05, 0.05, 0.8, { color: 0x3a3e49 }); b.box(mats.metal, 8.8, 3.02, BZ - 4.2, 0.45, 0.05, 0.05, { color: 0x3a3e49 }); b.cyl(mats.metal, 8.6, 2.8, BZ - 4.9, 0.19, 0.2, { top: 0.05, seg: 18, color: 0xb0481c }); b.cyl(mats.glow, 8.6, 2.78, BZ - 4.9, 0.12, 0.05, { seg: 14, color: hdr('#ffd9a0', 4) });
  lights.add({ x: 7.75, y: 2.75, z: BZ - 4.5, color: '#ffd2a0', power: 6.5, range: 8, matters: 24 });

  // ---- The alley where every new player starts --------------------------------
  const bricks = brickwork(31), brick = new THREE.MeshStandardMaterial({ map: bricks.map, bumpMap: bricks.bump, bumpScale: 2.6, vertexColors: true, roughness: 0.62, metalness: 0 }); brick.userData.tile = [3, 3];
  alley({ b, trim, s: props, fine, mats, brick, lights, brk: breakables, scene, print, p: printed, signs, vents, solid: (x, y, z, w, h, d, kind) => { world.add(x, y, z, w, h, d, kind ? { kind } : undefined); } });

  // ---- Parked cars --------------------------------------------------------
  const park = (kind: CarKind, x: number, z: number, ry: number, o: CarOpts) => {
    addCar(b, mats, kind, x, 0, z, ry, o);
    const { l, w, h } = CAR_SIZE[kind], turned = Math.abs(Math.sin(ry)) > 0.7;
    // Low and high boxes, so you can shoot over a bonnet.
    world.add(x, 0, z, turned ? l : w, h * 0.68, turned ? w : l, { kind: 'metal' });
    world.add(x, h * 0.68, z, turned ? l * 0.42 : w * 0.8, h * 0.32, turned ? w * 0.8 : l * 0.42, { kind: 'metal' });
    if (o.under) lights.add({ x, y: 0.25, z, color: o.under, power: 9, range: 6 });
  };
  park('coupe', -6.4, 30, 0, { paint: 0xd8dbe2, under: '#7a3dff', stripe: 0x2a1f6b });
  park('sedan', 6.4, 40, Math.PI, { paint: 0x18307e, under: '#22b8ff' });
  park('hatch', -6.4, 14, Math.PI, { paint: 0xf0efe9, stripe: 0xb3202a });
  park('sedan', 6.5, 5, Math.PI, { paint: 0xe0a512, taxi: true });
  park('wedge', -6.2, -3, 0, { paint: 0x101218, under: '#ff2f7d' });
  park('van', 6.3, -13, 0, { paint: 0x8f979f, lights: false });
  park('coupe', -6.4, -19, 0, { paint: 0xc01b24, under: '#ff4a1a' });
  park('coupe', 2.6, -24, 0.0, { paint: 0xe8b21c, lights: false, stripe: 0x111216 });
  park('hatch', -2.4, -47, E, { paint: 0x23262d, lights: false });
  park('sedan', 5.2, -53, Math.PI, { paint: 0xb7bbc4, under: '#35e0ff' });
  park('van', -5.8, -58, 0, { paint: 0x1b2b26, lights: false });
  park('wedge', 20, -75, E, { paint: 0xd9dde4, under: '#35e0ff' });
  park('sedan', -22, -76, -E, { paint: 0x4c1020, under: '#ff2f7d' });
  park('van', -17, -113, E, { paint: 0x15171c }); park('van', 17, -113, -E, { paint: 0x15171c });

  // ---- Street furniture ---------------------------------------------------
  const cone = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying vec3 vC, vN, vE; attribute vec3 color; void main() { vUv = uv; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vC, vN, vE; void main() { float f = pow(abs(dot(normalize(vN), normalize(vE))), 1.6); gl_FragColor = vec4(vC * pow(clamp(vUv.y, 0.0, 1.0), 2.2) * f * 0.16, 1.0); }',
  });
  b.cyl(cone, 8.6, 0.2, BZ - 4.9, 0.8, 2.6, { top: 0.12, seg: 20, open: true, color: hdr('#ffc88a', 1.5) });
  const lamp = (x: number, z: number, side: number, color: string, flicker = 0) => {
    b.cyl(mats.metal, x, 0, z, 0.09, 6.4, { top: 0.06, color: 0x3a3e49 }); b.box(mats.metal, x - side * 0.8, 6.35, z, 1.8, 0.1, 0.14, { color: 0x3a3e49 });
    b.box(mats.glow, x - side * 1.4, 6.28, z, 0.7, 0.07, 0.22, { color: hdr(color, 5) });
    b.cyl(cone, x - side * 1.4, 0.05, z, 2.3, 6.2, { top: 0.16, seg: 20, color });
    lights.add({ x: x - side * 1.4, y: 5.8, z, color, power: 52, range: 15, flicker });
    world.add(x, 0, z, 0.22, 6, 0.22, { kind: 'metal' });
  };
  for (let i = 0; i < 8; i++) { const z = 50 - i * 15; if (z > -28 || z < -45) { lamp(-8.6, z, -1, i % 3 === 1 ? '#bcd4ff' : '#ffb46a', i === 4 ? 0.8 : 0); lamp(8.6, z - 7, 1, i % 3 === 0 ? '#bcd4ff' : '#ffb46a'); } }
  const vending = (x: number, z: number, ry: number, c: string) => {
    const nx = Math.sin(ry), nz = Math.cos(ry), turned = Math.abs(nx) > 0.7;
    vendingMachine(props, x, z, ry, c, Math.round(x * 7 + z * 31));
    world.add(x, 0, z, turned ? 0.8 : 1.05, 2.1, turned ? 1.05 : 0.8, { kind: 'metal' });
    lights.add({ x: x + nx * 1.5, y: 1.4, z: z + nz * 1.5, color: '#dcecff', power: 7, range: 7 });
  };
  vending(-11.9, 33, E, '#ff4a5a'); vending(-11.9, 31.8, E, '#35e0ff'); vending(11.9, 7, -E, '#35e0ff'); vending(-11.9, -12, E, '#ff4a5a'); vending(11.9, -47, -E, '#35e0ff'); vending(11.9, -48.2, -E, '#ff4a5a'); vending(-34.6, 36.6, 0, '#35e0ff');
  // Motorcycles against the walls, out of everybody's way
  for (const [x, z, ry, c, g] of [[-11.75, 27.4, 0, 0x8f1420, '#ff4a2a'], [-11.75, 24.9, 0, 0x14161c, '#35e0ff'], [11.75, -3.4, Math.PI, 0xd8dbe2, '#7a4dff'], [-11.75, -50, 0, 0x1a2a4a, '#35e0ff'], [11.75, -57, Math.PI, 0xe0a512, '#ff8a2a']] as const) { motorbike(props, x, 0.16, z, ry, c, g); world.add(x, 0.16, z, 0.6, 1.0, 2.1, { kind: 'metal' }); }
  const crate = (x: number, z: number, w: number, h: number, d: number, c = 0x565c68) => { crateShape(props, c === 0x7a5230 ? 'wood' : 'case', x, 0, z, w, h, d, c); world.add(x, 0, z, w, h, d, { kind: 'metal' }); };
  crate(-30, 40.1, 1.6, 1.1, 1.2, 0x2f5a4c); crate(-27.6, 37, 2.2, 1.25, 1.4, 0x2f5a4c); crate(-19, 40.2, 1, 0.9, 1, 0x7a5230); crate(24.2, -22, 1.4, 1.3, 1.4, 0x7a5230); crate(26.4, -50, 1.5, 1.2, 1.6, 0x2f5a4c); crate(24.2, -60, 1.6, 1.3, 1.2);
  for (let i = 0; i < 22; i++) { const z = 41 - 4.6 * (i % 2), x = -44 + i * 1.4; const s = 0.26 + r() * 0.2; if (x < -33) continue; binBag(props, x, z + (i % 2 ? 0.35 : -0.35), s, pick(r, [0x1a1c22, 0x22303a, 0x2a2430]), i); }
  // Cover for the fights: road barriers on the avenue, Orison's own shields around the plaza
  const block = (x: number, z: number, turned = false) => {
    const box = (h: number, d: number) => world.add(x, 0, z, turned ? d : 2.6, h, turned ? 2.6 : d);
    if (z < -80) { shieldBarrier(props, x, z, turned); box(1.05, 0.34); return; }
    roadBarrier(props, x, z, turned, Math.round(x * 13 + z * 7));
    // Two boxes follow the sloping foot. The lower one is just too high to step onto.
    box(0.46, 0.7); box(1.05, 0.46);
  };
  for (const [x, z, t] of [[-2.6, 22, 0], [2.8, 12, 0], [-3.4, 3, 0], [3.8, -27, 0], [-5.5, -30, 0], [1, -56, 0], [-13, -72, 0], [13, -72, 0], [-9, -84, 1], [9, -84, 1], [-11, -98, 0], [11, -98, 0], [-4, -104, 0], [5, -108, 0], [-22, -90, 1], [22, -94, 1]] as const) block(x, z, !!t);
  // Planters with lit trees
  for (const [x, z] of [[-17, -82], [17, -84], [-18, -102], [19, -104]]) {
    planter(props, x, z, Math.round(x * 3 - z), (g) => b.put(foliageMaterial(), g)); world.add(x, 0, z, 3.6, 0.9, 3.6);
    lights.add({ x, y: 2.2, z, color: '#ff5c9f', power: 22, range: 11 });
  }
  // Overhead cables and lanterns
  const paper = lanternPaper();
  for (let z = 52; z > -28; z -= 9) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-FRONT, 9 + r() * 3, z), new THREE.Vector3(0, 7.5 + r(), z + r() * 3), new THREE.Vector3(FRONT, 9 + r() * 3, z + r() * 6)]);
    b.add(mats.rubber, new THREE.TubeGeometry(c, 14, 0.025, 4), undefined, 0x08090c);
    if (z < 40 && z > -8) for (let i = 1; i < 9; i++) { const p = c.getPoint(i / 9); b.geo(paper.mat, paper.long, p.x, p.y - 0.4, p.z, { ry: i * 1.7, color: i % 2 ? 0xffffff : 0xffd9a0 }); b.cyl(mats.matte, p.x, p.y - 0.18, p.z, 0.07, 0.03, { seg: 8, color: 0x0d0b0b }); b.cyl(mats.matte, p.x, p.y - 0.64, p.z, 0.07, 0.03, { seg: 8, color: 0x0d0b0b }); }
  }
  // Billboards at the south end, so turning round is not a dead end
  b.box(mats.metal, 0, 0, 58.6, 26, 1.1, 0.5, { color: 0x8a8d96 }); world.add(0, 0, 58.6, 26, 1.1, 0.5); world.add(0, 1.1, 58.6, 26, 7, 0.5, { bulletproof: false });
  world.add(-46.2, 0, 38.5, 0.5, 8, 8);

  // ---- Data kiosk ---------------------------------------------------------
  const kiosk = new THREE.Vector3(0, 0, -87.4);
  plazaKiosk(props, b, -92, kiosk.z);
  world.add(0, 0, -92, 6, 0.66, 6); world.add(0, 0.66, -92, 1.5, 2.4, 1.5);
  world.add(0, 0, kiosk.z, 0.9, 1.3, 0.45, { kind: 'metal' });
  lights.add({ x: 0, y: 1.75, z: kiosk.z + 0.75, color: '#7fdcf2', power: 7, range: 7 });
  const beaconLamp = lights.add({ x: 0, y: 8, z: -92, color: '#57d9ff', power: 120, range: 30 });
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uV: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uV, uTime; varying vec2 vP; void main() { float a = atan(vP.x, vP.y) / 6.2832 + 0.5; float on = step(a, uV); float seg = step(0.12, fract(a * 60.0)); vec3 c = mix(vec3(0.03, 0.12, 0.16), vec3(0.1, 0.72, 0.86), on) * seg; gl_FragColor = vec4(c * (0.85 + 0.15 * sin(uTime * 8.0)), 1.0); }',
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.0, 96), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.05, -92); scene.add(ring);
  const fish = koi(); scene.add(fish.object);

  // Posts that carry the two light barriers. They stay when the light goes out.
  for (const [x, z, h] of [[-12.1, -7, 4.6], [-4.1, -7, 4.6], [4.1, -7, 4.6], [12.1, -7, 4.6], [-5.95, -122.4, 5.6], [5.95, -122.4, 5.6]]) { emitter(props, x, z, h); world.add(x, 0, z, 0.42, h, 0.42, { kind: 'metal' }); }
  // Boost pads: beside the direct line, so nobody is thrown by accident, and never far from a fight
  const pads = new PadField(props, world, lights);
  for (const [x, z] of [[1.6, 34], [-1.2, 15], [0.4, -1.5], [-1.2, -14], [0.6, -32], [25.2, -36], [2.2, -46.5], [-2.2, -62.5], [-5, -77.5], [14, -91], [-14, -93], [0.6, -111]] as const) pads.add('leap', x, z);
  props.into(b, mats.model);
  scene.add(pads.build());

  // ---- Assemble -----------------------------------------------------------
  fine.into(trim, mats.model);
  const small = trim.build(34), steam = new Steam(vents); // Too small to be missed in a puddle
  small.traverse((o) => { o.userData.noShadow = true; }); scene.add(steam.mesh);
  const beacons = new Beacons(masts); scene.add(beacons.object);
  const skyline = far.build(); skyline.traverse((o) => { o.userData.noShadow = true; }); // Too far off for shadows, and one draw call per surface
  scene.add(b.build(34), skyline, small, wall.build());
  const rain = new Weather({ count: 5200, box: [44, 26, 44], velocity: [2.4, -21, 1.2], width: 0.0065, length: 0.75, color: '#a9c4ff', alpha: 0.34, soft: 0 });
  scene.add(rain.mesh);

  // ---- Small things in the way ----------------------------------------------
  // Beside the way and never on it: roadworks, what fell out of the machines, what the market left. Behind the barriers they give cover away, so they stand next to them
  const loose = new LooseThings(world);
  for (const [x, z, ry, lie] of [[-0.85, 22.5, 0.2], [-4.4, 22.7, 0.7], [4.7, 12.5, 0.1], [0.75, 11.3, 2.2, 1], [-1.5, 3.5, 0.5], [5.8, -27.5, 0.9], [-3.6, -30.4, 0.3], [2.9, -56.5, 0.6], [-10.8, -72.4, 0.2], [10.8, -71.7, 1.1, 1]] as const) loose.put('cone', x, z, { ry, lie: !!lie });
  for (const [x, z, ry, tint, lie] of [[-11.1, 32.95, 1, 0xd2303a], [-10.7, 31.3, 0.4, 0x2f8fd0, 1], [10.95, 7.9, 2, 0xe8e2d0], [10.4, 6.3, 1.9, 0x3fae6a, 1], [-10.9, -13.1, 2.8, 0xd2303a, 1], [11, -46.1, 0, 0xe0a030], [10.6, -49.2, 0.7, 0x2f8fd0, 1], [-24.5, 39.7, 0.5, 0x3fae6a, 1], [-14.4, -84.6, 1.4, 0xe8e2d0, 1]] as const) loose.put('can', x, z, { ry, tint, lie: !!lie });
  for (const [x, z, ry, lie] of [[-27.2, 36.8, 0.3], [-27.45, 37.25, 2], [-23.2, 37.5, 0.9, 1], [9.6, 24.7, 0], [9.75, 24.85, 1], [24, -21.8, 2], [24.35, -22.2, 0], [-10.3, -55.6, 2.3, 1]] as const) loose.put('bottle', x, z, { ry, lie: !!lie, y: z > 36 && !lie ? 1.25 : x > 20 ? 1.3 : undefined });
  for (const [x, z, ry, y] of [[-30.1, 40.1, 0.25, 1.1], [-16.6, 40.15, 0.1], [10.9, 25.1, 0.15], [-11.7, 21.4, 1.5], [11.75, -19.3, 1.7], [-11.75, -55.3, 1.4], [25.4, -48.6, 0.4], [24.3, -60.05, 0.9, 1.3]] as const) loose.put('carton', x, z, { ry, y, tint: x > 0 ? 0xfff4e4 : 0xe8dccb });
  loose.put('bucket', 11.7, 25.35, { ry: 0.8 }); loose.put('bucket', -11.7, 8.3, { ry: 2 }); loose.put('bucket', -18, 36.9, { ry: 3.1, lie: true });
  scene.add(loose.build(mats.model));

  const roadblock = new Barrier({ collision: world }, 0, -7, 25, 4.5);
  const gate = new Barrier({ collision: world }, 0, -122.6, 12.4, 6.1, false, '#ff3355');
  scene.add(roadblock.mesh, gate.mesh);

  // ---- Moving traffic -----------------------------------------------------
  const movers: { o: THREE.Object3D; speed: number; range: number }[] = [];
  const paints = [0xd8dbe2, 0x18307e, 0xc01b24, 0x15171c, 0xe8b21c, 0x2f6b52, 0x7a7f8a];
  for (let i = 0; i < 12; i++) {
    const dir = i % 2 ? 1 : -1, kind = pick(r, ['coupe', 'sedan', 'hatch', 'van', 'wedge'] as const);
    const o = carModel(mats, kind, { paint: pick(r, paints), under: r() < 0.4 ? pick(r, ['#ff2f7d', '#35e0ff', '#7a3dff']) : undefined, far: true, taxi: kind === 'sedan' });
    o.position.set(-140 + i * 24 + r() * 8, 9.92, HZ + dir * 2.9); o.rotation.y = dir > 0 ? -E : E;
    movers.push({ o, speed: dir * (17 + r() * 9), range: 145 }); scene.add(o);
  }
  const flyers = new Flyers(mats, 404); scene.add(flyers.group);

  // Railings and coolers are thinner than a pixel from far away.
  const until = DETAIL.lite ? 45 : 75, thin = small.children.map((o) => { o.userData.until = until; const g = (o as THREE.Mesh).geometry; g.computeBoundingSphere(); return { o, ball: g.boundingSphere! }; });

  // Static things never move, so skip their matrix maths.
  const nav = new NavGrid(world, { minX: -46, maxX: 34, minZ: -139, maxZ: 60 }, 0.75);
  const screens = screenMaterial();
  screens.uniforms.uFog.value.set(FOG); screens.uniforms.uDensity.value = 0.0085; screens.uniforms.uPower.value = 1;
  let alarm = false;

  return {
    scene, collision: world, nav, lights, mats, pads, mirror, probe: { at: new THREE.Vector3(0, 1.5, 14), power: 1 }, breakables, loose, unmirrored: [rain.mesh, small, steam.mesh, ...loose.small, ...flyers.beams], tint: [0.94, 0.98, 1.1], footstep: 'wet',
    roadblock, gate, kiosk, bar: new THREE.Vector3(9.4, 0.16, BZ - 1.6),
    setDownload(v) { ringMat.uniforms.uV.value = v; },
    setAlarm(on) { alarm = on; },
    update(dt, time, eye) {
      screens.uniforms.uTime.value = time;
      ringMat.uniforms.uTime.value = time;
      beaconLamp.color = alarm && Math.sin(time * 7) > 0 ? '#ff2a3a' : '#57d9ff';
      rain.update(dt, eye); breathe(time); steam.update(time); beacons.update(time); pads.update(dt, time);
      fish.update(time);
      roadblock.update(dt, time); gate.update(dt, time);
      for (const { o: { position: p }, speed, range } of movers) { p.x += speed * dt; if (p.x > range) p.x -= range * 2; if (p.x < -range) p.x += range * 2; }
      flyers.update(dt, time, eye);
      for (const { o, ball } of thin) o.visible = ball.distanceToPoint(eye) < until;
      lights.update(dt, eye); loose.see(eye);
    },
  };
}
