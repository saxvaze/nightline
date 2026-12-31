import * as THREE from 'three';
import { snowRoof } from './alpine';
import type { Batcher } from './Batcher';
import { DETAIL } from './detail';
import { hdr, type Materials } from './materials';
import { clamp, lerp, seeded, smooth } from './random';
import { SURF, Sculpt, grid, outward, profile, type Surf, type V3 } from './sculpt';
import { OAK, WALNUT, woven } from './timber';

/**
 * The Nightline as it is seen from a platform. The side is one curved skin with holes in it; behind each hole stands
 * real glass, and behind the glass a small lit cabin, so that what is inside moves against its frame when somebody
 * walks past. Every window is described by `bayOf`: who sits there, what lies in the rack, how far the blind is down.
 */
export const BAYS = 8;
const PITCH = 2.55, WIN = { y0: 1.0, y1: 1.96, half: 1.02 }, DOOR = { x: 10.55, half: 0.4, y0: 0.1, y1: 2.15 }, HALF = 11, FLOOR = 0.16;
/** The middle of a window, seen from the middle of its carriage. */
export const windowX = (i: number) => PITCH * (3.5 - i);
const GREEN = 0x23443c, CREAM = 0xcdbb8a, BRASS = 0xb8945a, ROOF = 0x59615f, WORN: Surf = [SURF.wreck[0], 0.14, 0, 0.8];

export interface Rider { /** 0 and 1 sit at the window, 2 and 3 across the aisle; even ones look towards -x. */ seat: number; coat: number; hair: number; skin: number; /** 0 looks ahead, 1 out of the window, 2 reads a paper, 3 is asleep, 4 looks at a phone. */ doing: number }
export interface Bay { dining: boolean; blind: number; drawn: number; lamp: boolean; people: Rider[]; rack: { x: number; w: number; h: number; c: number }[]; things: number[] }
const COATS = [0x5a2430, 0x2a3d5c, 0x6d5a3a, 0x3c4a3a, 0x7a7468, 0x24262c, 0x8a4a26, 0x4a3a5a], HAIR = [0x14100e, 0x2a1a12, 0x4a3a30, 0x8a857c, 0x1a1a20], SKIN = [0xc99a78, 0xb07e5c, 0x8a5c40, 0xd8ae8e], BAGS = [0x5a3a24, 0x2c3a44, 0x6a2a2a, 0x3a3a30, 0x7a6a4a];
export function bayOf(car: number, i: number): Bay {
  const r = seeded(771 + car * 97 + i * 13), dining = car % 3 === 1, pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)], people: Rider[] = [], rack: Bay['rack'] = [];
  for (let seat = 0; seat < 4; seat++) if (r() < (dining ? 0.42 : 0.3)) people.push({ seat, coat: pick(COATS), hair: pick(HAIR), skin: pick(SKIN), doing: Math.floor(r() * 5) });
  for (let x = -0.95; x < 0.7; ) { const w = 0.32 + r() * 0.34; if (!dining && r() < 0.62) rack.push({ x: x + w / 2, w, h: 0.16 + r() * 0.16, c: pick(BAGS) }); x += w + 0.06 + r() * 0.2; }
  return { dining, blind: r() < 0.3 ? 0.15 + r() * 0.45 : 0, drawn: 0.09 + r() * r() * 0.4, lamp: dining || r() < 0.55, people, rack, things: [0, 1, 2].map(() => Math.floor(r() * 5)) };
}

/** How far the skin stands back at a height: upright below the windows, falling in above them, then the round of the roof. */
const back = (y: number) => (y < -0.1 ? 0.16 * smooth(-0.1, -0.6, y) : y < 0.95 ? 0 : (0.13 * (y - 0.95)) / 1.2);
const ARCH: readonly [number, number][] = [[0.13, 2.15], [0.15, 2.28], [0.20, 2.42], [0.30, 2.56], [0.46, 2.70], [0.70, 2.83], [1.0, 2.92], [1.5, 2.98]];
/** Skin in pieces round its openings: `near` is the side people walk along. Metres from the middle of the carriage; the side stands at z 0. */
export function coachShell(): { near: THREE.BufferGeometry; roof: THREE.BufferGeometry; far: THREE.BufferGeometry } {
  const pos: number[] = [], idx: number[] = [], ys = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  const sheet = (x0: number, x1: number, rows: readonly (readonly [number, number])[], step = 0.6) => { const n = Math.max(1, Math.round((x1 - x0) / step)), from = pos.length / 3; for (const [z, y] of rows) for (let i = 0; i <= n; i++) pos.push(lerp(x0, x1, i / n), y, z); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = from + j * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } };
  const done = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.splice(0), 3)); g.setIndex(idx.splice(0)); return g; }, skin = (l: number[]) => l.map((y) => [back(y), y] as const), door = [DOOR.x - DOOR.half, DOOR.x + DOOR.half];
  sheet(-HALF, HALF, skin(ys(-0.6, DOOR.y0, 5)));
  // Below the windows the sheet is pressed into ribs, as on every carriage that had to be light
  const ribs: (readonly [number, number])[] = [[0, DOOR.y0], [0, 0.17]]; for (let i = 0; i < 6; i++) for (let k = 1; k <= 5; k++) { const y = 0.17 + ((i + k / 5) * 0.56) / 6; ribs.push([-0.017 * Math.sin((k / 5) * Math.PI) ** 0.7, y]); } ribs.push([0, 0.8], [0, 0.95]); for (const [a, b] of [[-door[0], door[0]], [-HALF, -door[1]], [door[1], HALF]]) sheet(a, b, ribs);
  let x = -door[0]; for (let i = BAYS - 1; i >= 0; i--) { const c = windowX(i); sheet(x, c - WIN.half, skin(ys(0.95, DOOR.y1, 3))); sheet(c - WIN.half, c + WIN.half, skin([0.95, WIN.y0])); sheet(c - WIN.half, c + WIN.half, skin([WIN.y1, DOOR.y1])); x = c + WIN.half; } sheet(x, door[0], skin(ys(0.95, DOOR.y1, 3))); for (const e of [[-HALF, -door[1]], [door[1], HALF]]) sheet(e[0], e[1], skin(ys(0.95, DOOR.y1, 3)));
  sheet(-HALF, HALF, ARCH.slice(0, 3)); const near = done();
  sheet(-HALF, HALF, [...ARCH.slice(2), ...ARCH.slice(2, -1).reverse().map(([z, y]) => [3 - z, y] as const)], 1.1); const roof = done();
  sheet(-HALF, HALF, [...ARCH.slice(0, 3).reverse(), ...[2.15, 0.95, -0.1, -0.35, -0.6].map((y) => [back(y), y] as const)].map(([z, y]) => [3 - z, y] as const), 2); return { near, roof, far: done() };
}

/** The outline of a window with round corners, always with the same number of points. */
const outline = (w: number, h: number, r: number, n = 6): [number, number][] => { const out: [number, number][] = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * Math.PI / 2; out.push([sx * (w - r) + Math.cos(a) * r, sy * (h - r) + Math.sin(a) * r]); } return out; };
/** A frame that covers the sharp corners of its hole, stands a little proud and turns inwards to the glass. */
function frame(s: Sculpt, surf: Surf, color: number, x: number, y: number, w: number, h: number, lean: number) {
  const n = DETAIL.lite ? 3 : 6, z = back(y), rows = ([[0.055, 0.10, 0.002], [0.045, 0.10, -0.022], [0.012, 0.15, -0.026], [-0.012, 0.16, -0.012], [-0.014, 0.16, 0.075]] as const).map(([o, r, d]) => outline(w + o, h + o, r, n).map(([px, py]): V3 => [x + px, y + py, z + py * lean + d])); s.add(outward(grid(rows, { ring: true }), [x, y, z + 1.5]), surf, color, {}, 35);
}
/** Glass: nearly clear in the middle, dull towards its edges, where the brushes of the washing hall do not reach. It mirrors the place it stands in. */
let glass: WeakMap<Materials, THREE.MeshStandardMaterial> | null = null;
function paneOf(mats: Materials): THREE.MeshStandardMaterial {
  glass ??= new WeakMap(); let m = glass.get(mats); if (m) return m;
  m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.06, metalness: 0, envMapIntensity: 1.5, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= diffuseColor.a;'); }; m.customProgramCacheKey = () => 'platform pane'; glass.set(mats, m); return m;
}
function pane(x: number, y: number, z: number, w: number, h: number, lean: number, frost: boolean, seed: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w * 2, h * 2, 10, 6).rotateY(Math.PI), p = g.attributes.position, c = new Float32Array(p.count * 4), col = new THREE.Color(frost ? 0xb9cbe6 : 0x6e675a), r = seeded(seed);
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w, v = p.getY(i) / h, rim = Math.max(Math.abs(u) ** 3, Math.abs(v) ** 3), low = smooth(0.2, -1, v); c.set([col.r, col.g, col.b, clamp(0.05 + rim * (frost ? 0.42 : 0.14) + low * (frost ? 0.3 : 0.08) * (0.5 + r()), 0, 0.85)], i * 4); p.setXYZ(i, x + p.getX(i), y + p.getY(i), z + p.getY(i) * lean); }
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(c, 4)); g.computeVertexNormals(); return g.toNonIndexed();
}

/** Somebody on a seat, looking along x (`dir`). Seen through glass from two metres: a head, shoulders, arms, and what they are busy with. */
function rider(s: Sculpt, o: Rider, x: number, z: number, dir: number, out: number) {
  const lit = (k: Surf): Surf => [k[0], 0, 0.45, 0.4], y = FLOOR + 0.44, nod = o.doing === 3 ? 0.10 : o.doing === 2 || o.doing === 4 ? 0.045 : 0, side = o.doing === 3 ? 0.12 : 0, hx = x + dir * (0.05 + nod), hy = y + 0.78 - nod * 0.35, hz = z - side * out, turn = o.doing === 1 ? 1 : 0;
  s.limb(lit(SURF.cloth), o.coat, [x, y - 0.02, z], [x + dir * nod * 0.6, y + 0.60, z - side * 0.4 * out], [[0, 0.15, 0.20], [0.35, 0.145, 0.19], [0.75, 0.15, 0.225], [0.92, 0.10, 0.17], [1, 0.05, 0.06]], { seg: 12 });
  s.ball(lit(SURF.skin), o.skin, hx, hy, hz, 0.088, 0.115, 0.080, 12); s.ball(lit(SURF.velvet), o.hair, hx - dir * 0.022 * (1 - turn), hy + 0.028, hz + turn * 0.025 * out, 0.096, 0.108, 0.090, 11); s.ball(lit(SURF.skin), o.skin, hx + dir * 0.09 * (1 - turn), hy - 0.012, hz - turn * 0.085 * out, 0.018, 0.024, 0.016, 6);
  const reads = o.doing === 2, phone = o.doing === 4; for (const e of [-1, 1]) {
    const sh: V3 = [x + dir * nod * 0.5, y + 0.50, z + e * 0.19], el: V3 = [x + dir * 0.10, y + 0.25, z + e * 0.24], ha: V3 = reads ? [x + dir * 0.33, y + 0.40, z + e * 0.17] : phone && e > 0 ? [x + dir * 0.29, y + 0.42, z + 0.04] : [x + dir * 0.33, y + 0.17, z + e * 0.10]; s.limb(lit(SURF.cloth), o.coat, sh, el, [[0, 0.062, 0.062], [0.5, 0.056, 0.056], [1, 0.05, 0.05]], { seg: 8 }); s.limb(lit(SURF.cloth), o.coat, el, ha, [[0, 0.05, 0.05], [0.9, 0.036, 0.036], [1, 0.034, 0.034]], { seg: 8 }); s.ball(lit(SURF.skin), o.skin, ...ha, 0.034, 0.034, 0.034, 7);
    s.limb(lit(SURF.cloth), 0x1e2026, [x, y + 0.04, z + e * 0.09], [x + dir * 0.46, y + 0.05, z + e * 0.10], [[0, 0.085, 0.085], [1, 0.062, 0.062]], { seg: 8 });
  }
  if (reads) for (const e of [-1, 1]) s.box(lit(SURF.poured), 0xb9b4a4, x + dir * 0.36, y + 0.46, z + e * 0.105, 0.008, 0.36, 0.22, { r: 0.002, ry: e * dir * 0.22 }); if (phone) s.box(SURF.glow, hdr('#a8d4ff', 1.6), x + dir * 0.285, y + 0.47, z + 0.04, 0.012, 0.13, 0.066, { r: 0.004, rz: dir * 0.35 });
}

/** Everything behind the windows of one carriage, lit by its own lamps: the light is worked out once, point by point. */
function cabin(car: number): THREE.BufferGeometry {
  const s = new Sculpt(), lit = (k: Surf, shine = 0.5): Surf => [k[0], k[0] === SURF.wood[0] || k[0] === SURF.woven[0] ? k[1] : Math.min(k[1], 0.2), 0.45, shine], WOOD = 0x4e2e1b, lite = DETAIL.lite, end = DOOR.x - DOOR.half - 0.06, seatOf = woven(car % 3 === 2 ? 'herringbone' : 'diamond'), bays = Array.from({ length: BAYS }, (_, i) => bayOf(car, i)), dining = bays[0].dining, seatCol = dining ? 0x6a1f2a : car % 3 === 2 ? 0x2b4a40 : 0x7a2630;
  s.plain = true; const len = end * 2, face = (surf: Surf, c: number, rows: V3[][], from: V3) => s.add(outward(grid(rows), from), surf, c), strip = (pts: readonly (readonly [number, number])[], n = 26): V3[][] => pts.map(([z, y]) => Array.from({ length: n + 1 }, (_, i): V3 => [lerp(-end, end, i / n), y, z]));
  // Floor with a runner, far wall in wood, a curved white ceiling
  face(lit(OAK), 0x3a2418, strip([[0.1, FLOOR], [1.1, FLOOR], [2.0, FLOOR], [2.92, FLOOR]]), [0, -5, 1.5]); face(lit(SURF.velvet), 0x5a1a22, strip([[1.15, FLOOR + 0.008], [1.85, FLOOR + 0.008]]), [0, -5, 1.5]);
  face(lit(WALNUT, 0.9), WOOD, strip([[2.9, FLOOR], [2.9, 0.6], [2.9, 1.0]]), [0, 0.6, 9]); face(lit(WALNUT, 0.9), WOOD, strip([[2.87, 1.96], [2.83, 2.2]]), [0, 2, 9]); face(lit(SURF.cloth), 0xb9a684, strip([[2.83, 2.2], [2.6, 2.48], [2.1, 2.68], [1.5, 2.74], [0.9, 2.68], [0.4, 2.48], [0.2, 2.2]]), [0, 9, 1.5]);
  s.box(SURF.glass, 0x070d14, 0, 1.48, 2.9, len, 0.98, 0.02); s.box(lit(WALNUT, 0.9), WOOD, 0, 1.0, 2.85, len, 0.05, 0.1); s.box(lit(SURF.metal), BRASS, 0, 2.18, 2.8, len, 0.025, 0.03);
  for (const e of [-1, 1]) { s.box(lit(WALNUT, 0.9), WOOD, e * end, 1.18, 0.64, 0.06, 2.0, 0.92); s.box(lit(WALNUT, 0.9), WOOD, e * end, 1.18, 2.36, 0.06, 2.0, 0.92); s.box(lit(WALNUT, 0.9), WOOD, e * end, 2.35, 1.5, 0.06, 0.55, 2.1); s.box(lit(SURF.cloth), 0x8a7c60, e * DOOR.x, 1.3, 1.5, 0.84, 2.3, 0.05); s.box(lit(SURF.cloth), 0x6a5e48, e * DOOR.x, 2.36, 0.85, 0.84, 0.04, 1.2); s.box(SURF.rubber, 0x0c0e10, e * (HALF - 0.03), 1.2, 1.5, 0.04, 2.5, 2.6); }
  bays.forEach((bay, i) => {
    const c = windowX(i), r = seeded(car * 31 + i * 7 + 2); s.plain = lite;
    for (const e of [-1, 1]) { s.box(lit(WALNUT, 0.9), WOOD, c + e * PITCH / 2, 1.48, 2.86, 0.42, 1.0, 0.06); }
    // Lamp under the ceiling
    s.rod(lit(SURF.metal, 1.5), BRASS, c, 2.70, 1.5, 0.19, 0.03, { seg: 18 }); s.ball(SURF.glow, hdr('#ffd9a0', 1.9), c, 2.66, 1.5, 0.155, 0.09, 0.155, 14);
    // Curtains at the near window, gathered at its sides, and a blind
    for (const e of [-1, 1]) { const w = bay.drawn * (e > 0 ? 1 : 0.75), n = lite ? 6 : 16, rows = [WIN.y0 - 0.04, 1.3, 1.65, WIN.y1 + 0.03].map((y, k) => Array.from({ length: n + 1 }, (_, j): V3 => { const t = j / n, tie = 1 - 0.28 * Math.exp(-(((y - 1.25) / 0.2) ** 2)); return [c + e * (WIN.half + 0.02 - t * w * tie), y, back(y) + 0.14 + 0.022 * Math.sin(t * w * 62 + k * 0.4)]; })); for (const from of [-9, 9]) s.add(outward(grid(rows), [c, 1.5, from]), lit(SURF.velvet), dining ? 0x5a1822 : 0x1f4a46, {}, 70); }
    if (bay.blind) { const h = bay.blind * (WIN.y1 - WIN.y0); for (const from of [-9, 9]) s.add(outward(grid([WIN.y1 + 0.02, WIN.y1 - h].map((y) => [-1, -0.5, 0, 0.5, 1].map((u): V3 => [c + u * (WIN.half - 0.02), y, back(y) + 0.115]))), [c, 1.6, from]), lit(SURF.cloth), 0xa89468); s.rod(lit(WALNUT), WOOD, c, WIN.y1 - h, back(WIN.y1 - h) + 0.112, 0.013, WIN.half * 1.94, { axis: 'x', seg: 8 }); }
    for (const [side, z] of [[0, 0.72], [1, 2.32]] as const) {
      const wide = side ? 0.98 : 0.96; if (!bay.dining) for (const e of [-1, 1]) {
        const x = c + e * (PITCH / 2 - 0.11); s.box(lit(seatOf), seatCol, x, FLOOR + 0.66, z, 0.15, 0.92, wide, { r: 0.05 }); s.box(lit(seatOf), seatCol, x - e * 0.32, FLOOR + 0.36, z, 0.52, 0.17, wide, { r: 0.05 }); s.box(lit(SURF.cloth), 0xb8ad94, x - e * 0.079, FLOOR + 1.03, z, 0.008, 0.20, wide * 0.74, { r: 0.002 }); s.box(lit(WALNUT, 0.9), WOOD, x, FLOOR + 1.13, z, 0.17, 0.035, wide + 0.02, { r: 0.012 });
      } else for (const e of [-1, 1]) { const x = c + e * 0.86; s.box(lit(seatOf), seatCol, x - e * 0.05, FLOOR + 0.42, z, 0.46, 0.09, 0.46, { r: 0.03 }); s.box(lit(seatOf), seatCol, x + e * 0.2, FLOOR + 0.78, z, 0.06, 0.5, 0.44, { r: 0.025 }); for (const f of [-1, 1]) s.rod(lit(WALNUT), WOOD, x + e * 0.2, FLOOR + 0.5, z + f * 0.2, 0.017, 1.0, { seg: 6 }); }
      // The table: a lamp, cups, a book, whatever was left on it
      const top = FLOOR + 0.72, tw = bay.dining ? 0.92 : 0.6, tz = side ? z + 0.12 : z - 0.12; if (bay.dining || (side ? i % 2 : true)) { s.box(lit(bay.dining ? woven('plain') : WALNUT, 0.9), bay.dining ? 0xbab4a6 : WOOD, c, top, tz, tw, 0.035, 0.74, { r: 0.012 }); if (bay.dining) for (const f of [-1, 1]) s.box(lit(SURF.cloth), 0x9a9488, c, top - 0.13, tz + f * 0.37, tw, 0.24, 0.008, { r: 0.003 }); else s.rod(lit(SURF.metal), BRASS, c, FLOOR + 0.35, tz, 0.03, 0.7, { seg: 8 });
        if (bay.lamp || (side && bay.dining)) { const lz = side ? tz + 0.24 : tz - 0.22; s.rod(lit(SURF.metal, 1.5), BRASS, c, top + 0.03, lz, 0.05, 0.02, { seg: 12 }); s.rod(lit(SURF.metal, 1.5), BRASS, c, top + 0.13, lz, 0.009, 0.2, { seg: 6 }); s.rod(SURF.glow, hdr('#ffb866', 1.5), c, top + 0.25, lz, 0.092, 0.115, { top: 0.052, seg: 16 }); }
        bay.things.forEach((k, j) => { const x = c + (j - 1) * 0.23 + 0.06, q = tz + (r() - 0.5) * 0.3; if (k === 0) s.rod(lit(SURF.porcelain, 1.5), 0xc9c2b2, x, top + 0.055, q, 0.036, 0.075, { top: 0.042, seg: 12 }); else if (k === 1) s.box(lit(SURF.cloth), 0x7a2a2a, x, top + 0.032, q, 0.15, 0.03, 0.21, { ry: r() * 2, r: 0.004 }); else if (k === 2) { s.rod(lit(SURF.porcelain, 1.5), 0x2f5a3a, x, top + 0.12, q, 0.036, 0.2, { seg: 12 }); s.rod(lit(SURF.porcelain, 1.5), 0x2f5a3a, x, top + 0.26, q, 0.013, 0.1, { seg: 8 }); } else if (k === 3 && bay.dining) s.rod(lit(SURF.porcelain, 1.5), 0xc9c2b2, x, top + 0.026, q, 0.115, 0.014, { seg: 20 }); });
      }
    }
    for (const p of bay.people) { const near = p.seat < 2, dir = p.seat % 2 ? 1 : -1; rider(s, p, c - dir * (bay.dining ? 0.82 : 0.80), (near ? 0.60 : 2.40) + (r() - 0.5) * 0.16, dir, near ? 1 : -1); }
    // Racks over the far seats
    if (!bay.dining) { for (const z of [2.48, 2.62, 2.76]) s.rod(lit(SURF.metal, 1.5), BRASS, c, 1.99, z, 0.011, PITCH - 0.1, { axis: 'x', seg: 6 }); for (const e of [-1, 1]) s.box(lit(SURF.metal, 1.5), BRASS, c + e * 1.1, 1.95, 2.66, 0.02, 0.1, 0.4, { r: 0.005 }); for (const g of bay.rack) { s.box(lit(SURF.leather, 0.9), g.c, c + g.x, 2.0 + g.h / 2 + 0.012, 2.62, g.w, g.h, 0.32, { r: 0.035 }); s.box(lit(SURF.metal, 1.5), BRASS, c + g.x, 2.0 + g.h * 0.6, 2.455, 0.05, 0.03, 0.012, { r: 0.004 }); } }
  });
  // The light of the lamps on all of it: strong below each, warm, and hardly any under the tables
  const g = s.merge(), p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, sf = g.attributes.surf;
  for (let v = 0; v < p.count; v++) {
    if (sf.getZ(v) > 0.5) continue; const x = p.getX(v), y = p.getY(v), z = p.getZ(v); let k = 0.16 + 0.10 * smooth(0.2, 2, y);
    for (let i = 0; i < BAYS; i++) { const lx = windowX(i) - x; if (Math.abs(lx) > 4) continue; for (const [ly, lz, pow, reach] of [[2.6, 1.5, 1.9, 1], [1.13, 0.38, bays[i].lamp ? 0.42 : 0, 0.42]] as const) { if (!pow) continue; const dy = ly - y, dz = lz - z, d = Math.hypot(lx, dy, dz) || 1e-3, n = (q.getX(v) * lx + q.getY(v) * dy + q.getZ(v) * dz) / d; k += (pow * (0.25 + 0.75 * Math.max(0, n))) / (1 + (d / reach) ** 2); } }
    k *= y < 0.8 ? lerp(0.45, 1, smooth(0.1, 0.8, y)) : 1; c.setXYZ(v, c.getX(v) * k * 2.35, c.getY(v) * k * 1.85, c.getZ(v) * k * 1.3);
  }
  return g;
}

/** Carriages in a row. They look towards -z, their side at `Z`; `at` holds their middles along x. `lamp` is told where light falls out of the windows. */
export function carriages(b: Batcher, s: Sculpt, mats: Materials, Z: number, at: readonly number[], lamp: (x: number, y: number, z: number) => void) {
  const lite = DETAIL.lite, winY = (WIN.y0 + WIN.y1) / 2, winH = (WIN.y1 - WIN.y0) / 2, LEAN = 0.13 / 1.2, own = (g: THREE.BufferGeometry, cx: number) => b.put(mats.model, g.translate(cx, 0, Z));
  at.forEach((cx, car) => {
    const q = new Sculpt(), { near, roof, far } = coachShell(), lamps: number[] = []; q.bare = s.bare;
    // Paint that has been through many winters: road dirt from below, streaks under every window, dull patches
    const worn = (x: number, y: number, _z: number, c: THREE.Color) => { const dirt = smooth(0.9, -0.5, y) * 0.55, n = 0.5 + 0.5 * Math.sin(x * 5.1 + Math.sin(x * 1.7) * 3 + car), w = (Math.abs(((x / PITCH + 40) % 1) - 0.5) * PITCH), run = Math.abs(w - 0.98) < 0.16 && y < 1 ? 0.3 : 0; c.lerp(DUST, clamp(dirt * (0.6 + 0.4 * n) + run * smooth(-0.3, 1, y) * n, 0, 0.8)).multiplyScalar(0.9 + 0.14 * n); };
    q.add(outward(near, [0, 1, 9]), SURF.paint, GREEN, {}, 32).tint(worn); q.add(outward(far, [0, 1, -9]), SURF.paint, GREEN, {}, 32).tint(worn); q.add(outward(roof, [0, -9, 1.5]), WORN, ROOF, {}, 50);
    const flat = (x: number, y: number, w: number, h: number, c: number, surf: Surf = SURF.satin, d = 0.02) => q.box(surf, c, x, y, back(y) - d / 2 + 0.003, w, h, d, { r: 0.006 });
    for (const [y, h, c] of [[0.86, 0.075, CREAM], [2.09, 0.03, CREAM]] as const) for (const [x0, x1] of [[-10.13, 10.13], [-HALF, -10.97], [10.97, HALF]]) flat((x0 + x1) / 2, y, x1 - x0, h, c, SURF.paint, 0.014);
    q.rod(SURF.metal, 0x474e4d, 0, 2.43, 0.195, 0.026, 22, { axis: 'x', seg: 8 }); q.rod(SURF.metal, 0x474e4d, 0, 2.43, 2.805, 0.026, 22, { axis: 'x', seg: 6 });
    // Seams of the roof, ventilators, the long box of the air plant
    for (let i = 0; i <= 16; i += lite ? 2 : 1) { const x = -HALF + (i * 22) / 16, arc = [...ARCH.slice(2), ...ARCH.slice(2, -1).reverse().map(([z, y]) => [3 - z, y] as const)]; q.add(outward(grid([-0.028, -0.02, 0.02, 0.028].map((d, k) => arc.map(([z, y]): V3 => [clamp(x + d, -HALF, HALF), y + (k === 1 || k === 2 ? 0.016 : 0), z + (k === 1 || k === 2 ? 0.012 * Math.sign(z - 1.5) : 0)]))), [x, -4, 1.5]), SURF.metal, 0x5e6664, {}, 50); }
    for (const x of [-6.2, -1.6, 7.4]) { q.limb(SURF.metal, 0x5a6260, [x - 0.42, 3.06, 1.5], [x + 0.42, 3.06, 1.5], [[0, 0.03, 0.03], [0.12, 0.10, 0.10], [0.5, 0.13, 0.13], [0.88, 0.10, 0.10], [1, 0.03, 0.03]], { seg: 14 }); q.rod(SURF.metal, 0x474e4d, x, 2.98, 1.5, 0.07, 0.12, { seg: 10 }); }
    q.box(WORN, 0x4a5250, 3.0, 3.07, 1.5, 3.4, 0.24, 1.15, { r: 0.07 }); if (!lite) for (let i = 0; i < 14; i++) q.box(SURF.satin, 0x20262a, 1.6 + i * 0.215, 3.08, 0.915, 0.12, 0.13, 0.02, { r: 0.004 });
    // Windows and doors
    for (let i = 0; i < BAYS; i++) {
      const x = windowX(i); frame(q, SURF.alu, 0x5c605c, x, winY, WIN.half, winH, LEAN); b.put(paneOf(mats), pane(x, winY, back(winY) + 0.055, WIN.half - 0.01, winH - 0.01, LEAN, !s.bare, car * 9 + i).translate(cx, 0, Z));
      // The upper part can be tilted; a bar and two latches hold it
      const bar = WIN.y1 - 0.25; q.box(SURF.alu, 0x7d817c, x, bar, back(bar) + 0.045, WIN.half * 1.97, 0.026, 0.03, { r: 0.006 }); for (const e of [-1, 1]) q.box(SURF.alu, 0x9a9e98, x + e * 0.55, bar + 0.025, back(bar) + 0.028, 0.07, 0.022, 0.022, { r: 0.005 });
      if (!s.bare) q.box(SURF.snow, 0xc9d9f0, x, WIN.y0 + 0.02, back(WIN.y0) - 0.018, 1.86, 0.045, 0.07, { r: 0.02 });
      if (!lite) for (const e of [-1, 1]) for (let k = 0; k < 7; k++) q.rod(SURF.metal, 0x31524a, x + e * 1.13, 1.03 + k * 0.15, back(1.03 + k * 0.15) - 0.002, 0.009, 0.012, { axis: 'z', seg: 6 });
    }
    for (const e of [-1, 1]) {
      const x = e * DOOR.x, m = (DOOR.y0 + DOOR.y1) / 2; frame(q, SURF.alu, 0x50544f, x, m, DOOR.half, (DOOR.y1 - DOOR.y0) / 2, 0); const hole = outline(0.24, 0.36, 0.08).map(([a, y]): [number, number] => [a, y + 0.42]);
      q.add(profile([[-0.39, -1.01], [0.39, -1.01], [0.39, 1.01], [-0.39, 1.01]], 0.04, { front: true, bevel: 0.006, round: 0.05, hole }), SURF.paint, 0x2f5a4f, { x, y: m, z: 0.10 }).tint(worn); q.add(new THREE.TorusGeometry(0.30, 0.014, 6, 4).rotateZ(Math.PI / 4).scale(1.18, 1.74, 1), SURF.rubber, 0x101214, { x, y: m + 0.42, z: 0.082 });
      b.put(paneOf(mats), pane(x, m + 0.42, 0.10, 0.25, 0.37, 0, !s.bare, car + 50).translate(cx, 0, Z)); q.box(SURF.chrome, 0xa8a090, x - e * 0.29, m - 0.06, 0.062, 0.035, 0.2, 0.03, { r: 0.012 });
      // A rail to hold on to at either side, steps below
      for (const f of [-1, 1]) { const hx = x + f * 0.5; if (Math.abs(hx) > HALF - 0.04) continue; q.rod(SURF.chrome, 0xa8a090, hx, 1.25, -0.055, 0.016, 0.95, { seg: 10 }); for (const y of [0.8, 1.7]) q.rod(SURF.chrome, 0xa8a090, hx, y, -0.02 + back(y) / 2, 0.012, 0.075, { axis: 'z', seg: 7 }); }
      q.box(SURF.metal, 0x2a2f33, x, -0.06, -0.05, 0.86, 0.04, 0.2, { r: 0.008 }); q.box(SURF.rubber, 0x0c0e10, e * (HALF + 0.06), 1.3, 1.5, 0.13, 2.7, 2.1, { r: 0.05 }); for (let k = 0; k < 11; k++) { const y = 0.05 + k * 0.23; q.box(SURF.rubber, 0x121417, e * (HALF + 0.1 + (k % 2) * 0.035), y, 1.5, 0.2, 0.2, 2.2 - 0.02 * k, { r: 0.05 }); } q.box(SURF.rubber, 0x121417, e * (HALF + 0.14), 2.62, 1.5, 0.28, 0.16, 2.0, { r: 0.06 });
    }
    // A lamp that says the doors are open
    q.ball(SURF.glow, hdr('#ffb45e', 1.8), 9.98, 2.2, back(2.2) - 0.02, 0.035, 0.035, 0.025, 10);
    // Underneath: beam, tanks, boxes, pipes, and the two bogies
    q.box(SURF.metal, 0x16191d, 0, -0.55, 1.5, 21.6, 0.26, 2.2, { r: 0.02 }); for (const [x, w, h, c] of [[-3.4, 1.9, 0.55, 0x24292c], [-0.6, 1.3, 0.48, 0x2c3130], [2.9, 2.3, 0.58, 0x20252a]] as const) { q.box(SURF.wreck, c, x, -0.86, 0.62, w, h, 0.7, { r: 0.05 }); q.box(SURF.satin, 0x15181b, x, -0.84, 0.262, w * 0.86, h * 0.72, 0.02, { r: 0.01 }); for (const e of [-1, 1]) q.rod(SURF.metal, 0x59615f, x + e * w * 0.36, -0.72, 0.25, 0.018, 0.03, { axis: 'z', seg: 8 }); }
    q.rod(SURF.wreck, 0x30363a, 1.0, -0.86, 0.7, 0.2, 0.95, { axis: 'x', seg: 20 }); for (const y of [-0.7, -0.76]) q.rod(SURF.metal, 0x3a4044, 0, y, 0.34, 0.018, 13, { axis: 'x', seg: 6 });
    for (const e of [-7.6, 7.6]) {
      q.box(SURF.metal, 0x23282c, e, -0.72, 0.26, 2.9, 0.16, 0.12, { r: 0.03 }); q.box(SURF.metal, 0x23282c, e, -0.86, 0.26, 0.9, 0.26, 0.13, { r: 0.03 }); q.box(SURF.metal, 0x23282c, e, -0.72, 2.74, 2.9, 0.16, 0.12);
      for (const k of [-1, 1]) { const x = e + k * 0.95; for (const z of [0.42, 2.58]) { q.rod(SURF.steel, 0x4a5056, x, -0.86, z, 0.44, 0.11, { axis: 'z', seg: 26 }); q.rod(SURF.metal, 0x23272b, x, -0.86, z + (z < 1 ? -0.06 : 0.06), 0.33, 0.02, { axis: 'z', seg: 22 }); } q.rod(SURF.metal, 0x353b3f, x, -0.84, 0.21, 0.13, 0.14, { axis: 'z', seg: 16 }); q.rod(SURF.metal, 0x3a4046, x, -0.86, 1.5, 0.07, 2.1, { axis: 'z', seg: 10 }); }
      if (!lite) for (const k of [-0.34, 0.34]) for (let j = 0; j < 5; j++) q.add(new THREE.TorusGeometry(0.085, 0.02, 6, 14).rotateX(Math.PI / 2), SURF.metal, 0x5a6266, { x: e + k, y: -0.98 + j * 0.062, z: 0.24 });
    }
    lamps.push(-6.4, 0, 6.4); const skin = q.merge(); own(skin, cx); own(cabin(car), cx); for (const x of lamps) lamp(cx + x, 1.6, Z - 1.1);
    snowRoof(s, cx, 2.9, Z + 1.5, 21.6, 1.9, 0.24, cx, 0, 0.09);
  });
}
const DUST = new THREE.Color(0x4a4236);

/** The engine: a round nose with a plough, one big lamp and two small ones. It starts at `x`, the end of the last carriage, `Z` is its middle and `dir` the way it looks along x. */
export function engineNose(s: Sculpt, x: number, Z: number, dir: 1 | -1) {
  const at = (d: number) => x + dir * d, L = 4.3, n = DETAIL.lite ? 9 : 20, m = DETAIL.lite ? 20 : 40;
  /** Half the width, the crown and the foot along its length: full at the carriage, drawn in and rounded off to the front. */
  const half = (t: number) => 1.5 * (1 - 0.42 * t ** 3.2), top = (t: number) => lerp(2.98, 1.72, smooth(0.22, 0.72, t)) - 0.36 * smooth(0.72, 1, t), low = (t: number) => -0.6 + 0.12 * t;
  const ring = (t: number, k = 1, out = 0): V3[] => { const w = half(t) * k + out, h = ((top(t) - low(t)) / 2) * k + out, y = (top(t) + low(t)) / 2; return Array.from({ length: m }, (_, j) => { const a = (j / m) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = q > 0 ? 0.52 : 0.3; return [at(t * L), y + Math.sign(q) * Math.abs(q) ** (q > 0 ? 0.8 : 0.3) * h, Z + Math.sign(c) * Math.abs(c) ** e * w]; }); };
  const rows = Array.from({ length: n + 1 }, (_, i) => ring(i / n)); for (const [k, d] of [[0.965, 0.07], [0.88, 0.13], [0.6, 0.17], [0, 0.18]]) rows.push(ring(1, k).map(([px, py, pz]): V3 => [px + dir * d, py, pz]));
  const worn = (px: number, y: number, z: number, c: THREE.Color) => { const k = 0.5 + 0.5 * Math.sin(px * 6 + z * 4 + y * 3); c.lerp(DUST, smooth(0.9, -0.5, y) * 0.5 * (0.6 + 0.4 * k)).multiplyScalar(0.9 + 0.14 * k); };
  s.add(outward(grid(rows, { ring: true }), [at(L / 2), 0.8, Z]), SURF.paint, GREEN, {}, 42).tint(worn);
  /** A strip laid on the skin at a height, on both sides and round the front. */
  const line = (y: number, h: number, c: number) => { for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const p = [i / n, (i + 1) / n].map((t): V3 => { const mid = (top(t) + low(t)) / 2, hh = (top(t) - low(t)) / 2, v = clamp((y - mid) / hh, -0.98, 0.98), q = Math.sign(v) * Math.abs(v) ** (v > 0 ? 1.25 : 1 / 0.3), cs = Math.sqrt(1 - q * q); return [at(t * L), y, Z + e * (cs ** (v > 0 ? 0.52 : 0.3) * half(t) + 0.006)]; }); const [a, b] = p, len = Math.hypot(b[0] - a[0], b[2] - a[2]); s.box(SURF.paint, c, (a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2, len + 0.01, h, 0.014, { r: 0.003, ry: -Math.atan2(b[2] - a[2], b[0] - a[0]) }); } }; line(0.86, 0.075, CREAM); line(0.72, 0.02, CREAM);
  // Windscreen in two panes, set into the slope, with wipers; side windows of the cab
  const t0 = 0.31, t1 = 0.60, slope = Math.atan2(top(t1) - top(t0), (t1 - t0) * L), mid = (t0 + t1) / 2, span = Math.hypot((t1 - t0) * L, top(t1) - top(t0));
  for (const e of [-1, 1]) {
    s.box(SURF.alu, 0x7d817c, at(mid * L), top(mid) - 0.02, Z + e * 0.44, span + 0.1, 0.07, 0.82, { r: 0.03, rz: dir * slope }); s.box(SURF.glass, 0x04080b, at(mid * L) + dir * 0.012, top(mid) + 0.006, Z + e * 0.44, span, 0.05, 0.72, { r: 0.02, rz: dir * slope }); s.box(SURF.rubber, 0x101214, at(mid * L) + dir * 0.03, top(mid) + 0.045, Z + e * 0.40, span * 0.45, 0.012, 0.018, { r: 0.004, rz: dir * slope, ry: e * 0.35 });
    s.box(SURF.alu, 0x7d817c, at(0.62), 1.62, Z + e * 1.452, 0.86, 0.72, 0.1, { r: 0.045 }); s.box(SURF.glass, 0x0f1b20, at(0.62), 1.62, Z + e * 1.462, 0.74, 0.6, 0.1, { r: 0.04 }); s.box(SURF.metal, 0x1c3832, at(1.52), 0.9 - 0.02, Z + e * 1.492, 0.02, 2.0, 0.02, { r: 0.004 });
    // Louvres of the machine room, lamps
    for (let i = 0; i < (DETAIL.lite ? 5 : 11); i++) s.box(SURF.satin, 0x16211e, at(1.8 + i * 0.11), 0.32, Z + e * (half((1.8 + i * 0.11) / L) - 0.004), 0.05, 0.5, 0.05, { r: 0.01, ry: dir * e * 0.5 });
    const f = L + 0.13; s.rod(SURF.steel, 0x5a6062, at(f - 0.04), 0.30, Z + e * 0.52, 0.17, 0.2, { axis: 'x', seg: 26 }); s.add(new THREE.TorusGeometry(0.145, 0.022, 10, 30).rotateY(Math.PI / 2), SURF.chrome, 0xb0aa9a, { x: at(f + 0.06), y: 0.30, z: Z + e * 0.52 }); s.rod(SURF.glow, hdr('#ffe9c0', 1.9), at(f + 0.055), 0.3, Z + e * 0.52, 0.12, 0.02, { axis: 'x', seg: 26 });
    s.rod(SURF.steel, 0x343c40, at(f + 0.12), -0.36, Z + e * 0.62, 0.085, 0.4, { axis: 'x', seg: 16 }); s.rod(SURF.steel, 0x4a5256, at(f + 0.33), -0.36, Z + e * 0.62, 0.2, 0.045, { axis: 'x', seg: 26 });
    // Plough: a curved blade to each side
    s.add(outward(grid(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return Array.from({ length: 6 }, (_, j): V3 => { const v = j / 5; return [at(f + 0.72 - u * 0.85 + 0.16 * Math.sin((1 - v) * 1.5)), -1.2 + v * 0.62, Z + e * u * 1.5]; }); })), [at(1), -0.9, Z]), SURF.wreck, 0x5e2c22, {}, 40);
  }
  const f = L + 0.17; s.rod(SURF.steel, 0x5a6062, at(f), 0.98, Z, 0.25, 0.24, { axis: 'x', seg: 32 }); s.add(new THREE.TorusGeometry(0.225, 0.028, 12, 36).rotateY(Math.PI / 2), SURF.chrome, 0xb0aa9a, { x: at(f + 0.12), y: 0.98, z: Z }); s.rod(SURF.glow, hdr('#fff3d8', 2.8), at(f + 0.115), 0.98, Z, 0.195, 0.02, { axis: 'x', seg: 32 });
  s.box(SURF.metal, 0x23282c, at(f + 0.02), -0.42, Z, 0.2, 0.26, 2.1, { r: 0.03 }); s.box(SURF.steel, 0x3a4246, at(f + 0.3), -0.42, Z, 0.5, 0.16, 0.18, { r: 0.04 }); s.box(SURF.metal, 0x16191d, at(L / 2), -0.68, Z, L, 0.24, 2.0, { r: 0.02 });
  for (const k of [1.2, 3.1]) for (const e of [-1, 1]) { s.rod(SURF.steel, 0x4a5056, at(k), -0.86, Z + e * 1.08, 0.44, 0.11, { axis: 'z', seg: 26 }); s.rod(SURF.metal, 0x353b3f, at(k), -0.84, Z + e * 1.27, 0.13, 0.14, { axis: 'z', seg: 16 }); }
}
