import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WeaponId } from '../core/Save';
import { hdr, type Materials } from '../world/materials';
import { clamp, lerp, smooth } from '../world/random';
import { SURF, Sculpt, place, plate, profile as sculpted, tube, type Place, type Ring, type Surf, type V3 } from '../world/sculpt';
import { LATIN, canvas, texture } from '../world/textures';
import { Arm, grasp, surface, type Hold, type Pose, type Solid } from './hands';
import { SIGHT, bonsho, lid, raise, ring } from './bonsho';
import { belt, cicada } from './cicada';
import { cells, lift, monsoon } from './monsoon';
import { raijin } from './raijin';
import { undertow } from './undertow';
import { follower, followerAt, magazineRounds, magazineShell, meridian, reticle } from './meridian';
import { RELOADS, type Fingers } from './reload';

export interface WeaponSpec {
  id: WeaponId; name: string; damage: number; head: number; pellets: number;
  /** Seconds between two shots, in whole sixtieths: that is what they have always come to at 60 frames a second. */
  gap: number; auto: boolean; mag: number; maxReserve: number; reload: number;
  /** Widest angle a shot can stray, in radians, from the hip and when aiming. */
  spread: number; aimSpread: number; kick: number; endless: boolean;
  /** Colour of everything this gun fires. Never red or orange: those are enemy fire. */
  tracer: string;
  /** Share of the normal field of view that is left when aiming. */
  zoom: number;
  /** Share of the normal walking speed that is left with it. Under 0.6 nobody can run. */
  weight?: number;
  /** Seconds the barrels take to come up to speed before the first shot. */
  spin?: number;
  /** It is fed from a belt: nothing to reload, nothing to count. */
  belt?: boolean;
  /** How far the aim wanders by itself, in radians. */
  sway?: number;
  /** Metres a second the player is pushed back by a shot. */
  shove?: number;
  /** It throws a round that flies and blows up, see `rocket.ts`. */
  rocket?: boolean;
  /** Its reload plays the Meridian's sounds this much slower, and so deeper: the same parts, bigger. */
  slow?: number;
  /** How many people a shot goes on through after the first. */
  pierce?: number;
  /** It is steadier on a knee: the share of spread and kick that crouching takes away, on top of what it does for every gun. */
  brace?: number;
  /** It is aimed through a telescope: how many times larger, one step for each turn of the wheel. The view sways with the breath, and holding it helps. */
  scope?: readonly number[];
  /** Metres a shot goes. 160 where nothing is said. */
  far?: number;
}
/** Everybody on the way of a shot whom it really hits, the nearest first. */
export const met = <T extends { dist: number }>(hits: T[], spec: WeaponSpec): T[] => [...hits].sort((a, b) => a.dist - b.dist).slice(0, 1 + (spec.pierce ?? 0));

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  pistol: { id: 'pistol', name: 'Kestrel 9', damage: 30, head: 2.4, pellets: 1, gap: 10 / 60, auto: false, mag: 12, maxReserve: 0, reload: 0.92, spread: 0.006, aimSpread: 0.0006, kick: 0.014, endless: true, tracer: '#3fd8ff', zoom: 0.78 },
  smg: { id: 'smg', name: 'Wasp', damage: 17, head: 2, pellets: 1, gap: 5 / 60, auto: true, mag: 32, maxReserve: 224, reload: 1.28, spread: 0.0145, aimSpread: 0.0025, kick: 0.0065, endless: false, tracer: '#9a5cff', zoom: 0.7 },
  shotgun: { id: 'shotgun', name: 'Bulwark 12', damage: 14, head: 1.5, pellets: 9, gap: 50 / 60, auto: false, mag: 6, maxReserve: 42, reload: 1.68, spread: 0.042, aimSpread: 0.026, kick: 0.046, endless: false, tracer: '#3dffb0', zoom: 0.78 },
  rifle: { id: 'rifle', name: 'Meridian', damage: 34, head: 2.45, pellets: 1, gap: 7 / 60, auto: true, mag: 24, maxReserve: 168, reload: 1.5, spread: 0.0105, aimSpread: 0.0009, kick: 0.0098, endless: false, tracer: '#d6ff45', zoom: 0.55 },
  mg: { id: 'mg', name: 'Cicada', damage: 26, head: 1.6, pellets: 1, gap: 3 / 60, auto: true, mag: 1, maxReserve: 0, reload: 1, spread: 0.012, aimSpread: 0.0042, kick: 0.0036, endless: true, tracer: '#5b8cff', zoom: 0.8, weight: 0.8, spin: 0.3, belt: true },
  launcher: { id: 'launcher', name: 'Bonsho', damage: 340, head: 1, pellets: 1, gap: 14 / 60, auto: false, mag: 1, maxReserve: 0, reload: 2.4, spread: 0, aimSpread: 0, kick: 0.052, endless: true, tracer: '#f2f6ff', zoom: 0.72, weight: 0.5, sway: 0.02, shove: 3.4, rocket: true },
  undertow: { id: 'undertow', name: 'Undertow', slow: 0.86, damage: 96, head: 2.2, pellets: 1, gap: 26 / 60, auto: false, mag: 8, maxReserve: 56, reload: 1.9, spread: 0.009, aimSpread: 0.0005, kick: 0.03, endless: false, tracer: '#2b6bff', zoom: 0.6, pierce: 1 },
  raijin: { id: 'raijin', name: 'Raijin', damage: 150, head: 2.4, pellets: 1, gap: 78 / 60, auto: false, mag: 5, maxReserve: 45, reload: 2.7, spread: 0.032, aimSpread: 0, kick: 0.05, endless: false, tracer: '#d9ccff', zoom: 0.25, weight: 0.86, scope: [4, 8], far: 320 },
  monsoon: { id: 'monsoon', name: 'Monsoon', damage: 30, head: 1.7, pellets: 1, gap: 5 / 60, auto: true, mag: 150, maxReserve: 450, reload: 4, spread: 0.017, aimSpread: 0.0062, kick: 0.0062, endless: false, tracer: '#eaf2ff', zoom: 0.76, weight: 0.74, brace: 0.45 },
};
/** From this far an aimed shot of the pistol to the head puts a guard down, whatever is left of their health. */
export const CLEAN_FROM = 16;
export const WEAPON_ORDER: WeaponId[] = ['pistol', 'smg', 'shotgun', 'rifle'];
/** What stands ready on the proving ground, and nowhere else. */
export const HEAVY_ORDER: WeaponId[] = ['mg', 'launcher'];
/** What there is on the storm barrier, and nowhere else. The bag went with the first wave. */
export const SEA_ORDER: WeaponId[] = ['pistol', 'undertow', 'monsoon'];

/** Below the snow line: one gun for far away, one for close by. */
export const WOOD_ORDER: WeaponId[] = ['pistol', 'raijin'];

export interface WeaponModel {
  root: THREE.Group; mag: THREE.Group; slide: THREE.Group;
  /** Carries the left hand, which does the reloading. Empty for a gun lying on the ground. */
  hand: THREE.Group;
  /** Both arms, and the poses the left one moves between. None for a gun lying on the ground. */
  arms: { right: Arm; left: Arm; trigger: Pose; poses: Record<Fingers, Pose> } | null;
  /** Glow of hot metal at the muzzle, shown after a burst. */
  heat: THREE.Mesh | null;
  muzzle: THREE.Vector3; sight: number;
  /** Small screen on the gun with the rounds left. */
  counter: Counter | null;
  /** Rifle: the handle of the bolt, which stays put while the bolt works. Rifle and launcher: what is drawn in the sight. */
  handle?: THREE.Group; reticle?: THREE.Mesh;
  /** Rifle: shows this many rounds in the clear magazine. Machine gun: runs the belt on to this shot. */
  load?(rounds: number): void;
  /** Machine gun only: height of the axis its barrels (the `slide`) turn about. */
  axis?: number;
  /** Launcher only: opens the tube by an angle, and how far to the left of the middle its sight stands. */
  open?(by: number): void; aside?: number;
  /** Launcher only: folds its sight up, 0 to 1. */
  fold?(up: number): void;
  /** Belt-fed machine gun: opens the lid over its feed by an angle, and says whether the belt lies in it. */
  cover?(by: number, bare: boolean): void;
}

/** The screen on the back of a gun. Redrawn only when what it says changes. */
export class Counter {
  readonly mesh: THREE.Mesh;
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private last = '';

  constructor(private color: string, w: number, bright = 1.35) {
    const [c, g] = canvas(128, 72);
    this.g = g; this.tex = texture(c, true, false);
    const mat = new THREE.MeshBasicMaterial({ map: this.tex }); mat.color.setScalar(bright);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.5625), mat);
  }

  /** For a gun that never runs dry. */
  endless() {
    const { g } = this; this.show = () => {}; g.fillStyle = '#04060a'; g.fillRect(0, 0, 128, 72); g.strokeStyle = this.color; g.globalAlpha = 0.45; g.lineWidth = 2; g.strokeRect(3, 3, 122, 66); g.globalAlpha = 1;
    g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * 6.2832, k = 34 / (1 + Math.sin(a) ** 2); g.lineTo(64 + Math.cos(a) * k, 36 + Math.sin(a) * Math.cos(a) * k * 1.25); } g.stroke(); this.tex.needsUpdate = true;
  }

  /** `charge` is null when ready, or how far a reload has come. */
  show(rounds: number, full: number, charge: number | null) {
    const bars = Math.round((charge ?? rounds / full) * 10), key = `${charge === null ? rounds : '-'}/${bars}`;
    if (key === this.last) return;
    this.last = key;
    const { g } = this, low = charge === null && rounds <= full * 0.25, ink = low ? '#ff5a4a' : this.color;
    g.fillStyle = '#04060a'; g.fillRect(0, 0, 128, 72); g.strokeStyle = ink; g.globalAlpha = 0.45; g.lineWidth = 2; g.strokeRect(3, 3, 122, 66); g.globalAlpha = 1;
    g.fillStyle = ink; g.font = `700 46px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(charge === null ? String(rounds).padStart(2, '0') : '--', 64, 30);
    for (let i = 0; i < 10; i++) { g.globalAlpha = i < bars ? 1 : 0.16; g.fillRect(11 + i * 10.8, 55, 8, 8); }
    g.globalAlpha = 1; this.tex.needsUpdate = true;
  }
}

type P2 = [number, number];
const { steel, alu, polymer, rubber, glow, lens } = SURF;
const STEEL = 0x98a1b0, DARK = 0x5e6673, ALU = 0x6e7888, POLY = 0x434b58, SOFT = 0x2b3038, BLACK = 0x0b0d10, BRASS = 0xc49a52, WALNUT = 0x7a4a2e;

/** Parts turned on a lathe: [z, radius] pairs from the muzzle end backwards. */
const lathe = (pts: P2[], seg = 24) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-5), z)), seg).rotateX(Math.PI / 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
/** Outline with rounded corners. */
const soft = <T extends THREE.Path>(pts: P2[], r: number, path: T): T => {
  pts.forEach((p, i) => { const cut = (q: P2): P2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, l * 0.45) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, a = cut(pts[(i + pts.length - 1) % pts.length]), b = cut(pts[(i + 1) % pts.length]); if (i) path.lineTo(...a); else path.moveTo(...a); path.quadraticCurveTo(p[0], p[1], b[0], b[1]); });
  path.closePath(); return path;
};
/** A side plate with real holes, so there is something behind it. Points are [z, y]; with `front`, [x, y]. */
const pierced = (pts: P2[], w: number, holes: P2[][], o: { bevel?: number; round?: number; front?: boolean; curve?: number } = {}) => {
  const b = o.bevel ?? 0.0008, r = o.round ?? 0.0025, s = soft(pts, r, new THREE.Shape()); for (const h of holes) s.holes.push(soft(h, r, new THREE.Path()));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: o.curve ?? 2 }); g.translate(0, 0, b - w / 2); if (!o.front) g.rotateY(-Math.PI / 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g;
};
/** A slanted slot for `pierced`: middle, size and lean. */
const slot = (z: number, y: number, l: number, h: number, lean = 0): P2[] => [[z - l / 2 - lean * h, y - h / 2], [z + l / 2 - lean * h, y - h / 2], [z + l / 2 + lean * h, y + h / 2], [z - l / 2 + lean * h, y + h / 2]];

/** Small printed and engraved markings, and the coated glass of a sight: one see-through sheet per gun. */
export class Print {
  private g: CanvasRenderingContext2D; private c: HTMLCanvasElement; private y = 2; private quads: THREE.BufferGeometry[] = []; private loose: THREE.BufferGeometry[] = []; private mat: THREE.MeshStandardMaterial | null = null;
  constructor(private tall = 512) { [this.c, this.g] = canvas(512, tall); }
  private quad(w: number, h: number, y0: number, wide: number, high: number, at: Place, to = this.quads) {
    const q = new THREE.PlaneGeometry(w, h), uv = q.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) * wide) / 512, 1 - (y0 + (1 - uv.getY(i)) * high) / this.tall);
    to.push(q.applyMatrix4(place(at)));
  }
  /** `h` is the height of the letters' line in metres. */
  text(words: string, h: number, at: Place, o: { color?: string; weight?: number; box?: boolean; to?: 'mag' } = {}) {
    const { g } = this, px = 34; g.font = `${o.weight ?? 600} 26px ${LATIN}`; g.textBaseline = 'middle'; const w = Math.min(508, Math.ceil(g.measureText(words).width) + (o.box ? 20 : 6));
    g.globalAlpha = 0.85; g.fillStyle = o.color ?? '#d5dae2'; if (o.box) { g.fillRect(1, this.y + 1, w - 2, px - 3); g.fillStyle = '#15181d'; } g.fillText(words, o.box ? 10 : 3, this.y + px / 2, w); g.globalAlpha = 1;
    this.quad((h * w) / px, h, this.y, w, px, at, o.to ? this.loose : this.quads); this.y += px + 4; return this;
  }
  /** Coated glass: nearly clear, with the colour of its coating and one soft reflection. */
  pane(w: number, h: number, at: Place, tint: string, to?: 'mag') {
    const { g } = this, s = 96, a = g.createLinearGradient(0, this.y, s, this.y + s); a.addColorStop(0, tint); a.addColorStop(0.35, 'rgba(255,255,255,0)'); a.addColorStop(1, tint); g.globalAlpha = 0.17; g.fillStyle = a; g.fillRect(0, this.y, s, s);
    g.globalAlpha = 0.1; g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(s * 0.1, this.y); g.lineTo(s * 0.34, this.y); g.lineTo(s * 0.12, this.y + s); g.lineTo(0, this.y + s); g.lineTo(0, this.y + s * 0.4); g.fill(); g.globalAlpha = 1;
    this.quad(w, h, this.y + 1, s - 2, s - 2, at, to ? this.loose : this.quads); this.y += s + 4; return this;
  }
  /** Fine divisions like those of a ruler, every fifth one longer. */
  scale(w: number, h: number, at: Place, color: string) {
    const { g } = this; g.globalAlpha = 0.8; g.fillStyle = color; for (let i = 0; i <= 50; i++) g.fillRect(3 + i * 10, this.y, i % 5 ? 1.5 : 2.5, i % 5 ? 9 : i % 10 ? 14 : 20); g.globalAlpha = 1;
    this.quad(w, h, this.y, 508, 21, at); this.y += 25; return this;
  }
  /** A picture laid over a curved surface, `w` by `h` points large. `at` tells where each point of it lies, from its left upper corner. */
  wrap(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, at: (u: number, v: number) => V3, nu = 24, nv = 8) {
    const { g } = this, q = new THREE.PlaneGeometry(1, 1, nu, nv), p = q.attributes.position, uv = q.attributes.uv; g.save(); g.beginPath(); g.rect(1, this.y, w, h); g.clip(); g.translate(1, this.y); draw(g); g.restore();
    for (let i = 0; i < p.count; i++) { const u = uv.getX(i), v = 1 - uv.getY(i); p.setXYZ(i, ...at(u, v)); uv.setXY(i, (1.5 + u * (w - 1)) / 512, 1 - (this.y + 0.5 + v * (h - 1)) / this.tall); }
    q.computeVertexNormals(); this.quads.push(q); this.y += h + 4; return this;
  }
  /** What is printed on the magazine, and its smoked walls `shell`. They move with it, so they are a sheet of their own. Call after `build`. */
  onMag(shell: THREE.BufferGeometry): THREE.Mesh {
    const { g } = this, n = shell.attributes.position.count, uv = new Float32Array(n * 2); g.globalAlpha = 0.17; g.fillStyle = '#6d786f'; g.fillRect(500, this.tall - 12, 12, 12); g.globalAlpha = 1;
    for (let i = 0; i < n; i++) uv.set([506 / 512, 6 / this.tall], i * 2);
    shell.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); const m = new THREE.Mesh(mergeGeometries([shell, ...this.loose]), this.mat!); m.name = 'print'; return m;
  }
  build(): THREE.Mesh {
    const mat = this.mat = new THREE.MeshStandardMaterial({ map: texture(this.c, true, false), transparent: true, depthWrite: false, roughness: 0.55, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    const m = new THREE.Mesh(mergeGeometries(this.quads), mat); m.name = 'print'; return m;
  }
}
const LEFT = -Math.PI / 2;
/** Oiled wood. Any smoother and rain stands on it in beads, which look like woodworm. */
const OILED: Surf = [0.725, 0, 0, 1.1];

/** Walnut: long dark lines that follow the length of the wood. Paints what is already built. */
function grain(g: THREE.BufferGeometry) {
  const p = g.attributes.position, s = g.attributes.surf, c = g.attributes.color, wave = (a: number) => Math.sin(a) * 0.6 + Math.sin(a * 2.3 + 1) * 0.4;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(s.getX(i) - OILED[0]) > 0.004) continue;
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x * 0.9 + 0.034, y + 0.085 + z * 0.13 + 0.007 * wave(z * 21 + y * 9)), broad = wave(r * 210 + z * 4), ring = r * (640 + 60 * wave(z * 5)) + broad * 2.4;
    // Wide pale and dark bands with thin, near-black lines of uneven strength between them
    const line = Math.max(0, wave(ring) * 1.15 - 0.42) * (0.5 + 0.5 * wave(z * 19 + r * 700)), k = clamp(0.8 + 0.2 * broad + 0.09 * wave(z * 33 + y * 610) - line * 0.95, 0.24, 1.15);
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k * lerp(0.82, 1.06, k), c.getZ(i) * k * lerp(0.75, 1.04, k));
  }
}

/** The barrel points to -z and the origin is the top of the grip. The player mostly sees the left side, the top and the back. */
export function weaponModel(id: WeaponId, m: Materials, hands: boolean): WeaponModel {
  const body = new Sculpt(), mag = new Sculpt(), slide = new Sculpt(), beam = WEAPONS[id].tracer, near = hands, print = near ? new Print(id === 'rifle' || id === 'launcher' || id === 'undertow' || id === 'raijin' ? 1024 : 512) : null;
  // A gun on the ground is seen from a distance: plain boxes, fewer sides, no small parts
  body.plain = mag.plain = slide.plain = !near;
  // Edges finer than half a millimetre cannot be seen even in the hand, so those boxes stay sharp too
  if (near) for (const s of [body, mag, slide]) { const box = s.box.bind(s); s.box = (...a) => { s.plain = (a[8]?.r ?? 1) <= 0.0006; box(...a); s.plain = false; return s; }; }
  const profile: typeof sculpted = near ? sculpted : (pts, w, o = {}) => pierced(pts, w, o.hole ? [o.hole] : [], { front: o.front, bevel: Math.min(o.bevel ?? 0.003, w * 0.45), round: o.round ?? 0.004, curve: 1 });
  const seg = (n: number) => (near ? n : Math.max(8, n >> 1)), both = (f: (e: number) => void) => { f(-1); f(1); };
  let muzzle = new THREE.Vector3(), sight = 0.07, vent: [number, number] = [0, 0.008];
  /** Where the round counter sits: x, y, z, how far it leans back and turns, and its width. */
  let screen: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0.03];
  /** A shape seen from the front, between two places along the barrel. */
  const bar = (s: Sculpt, surf: Surf, color: number, pts: P2[], z0: number, z1: number, bevel = 0.0012, round = 0.002) => s.add(profile(pts, z1 - z0, { front: true, bevel, round }), surf, color, { z: (z0 + z1) / 2 });
  const mirror = (pts: P2[]): P2[] => [...pts, ...pts.map(([x, y]): P2 => [-x, y]).reverse()];
  /** Screw with a slot, or a plain pin, in the side of the gun. */
  const screw = (x: number, y: number, z: number, r = 0.0034, turn = 0.6) => { if (!near) return; const e = Math.sign(x); body.rod(steel, STEEL, x, y, z, r, 0.0016, { axis: 'x', seg: 14 }); body.rod(rubber, BLACK, x - e * 0.0005, y, z, r * 1.22, 0.0012, { axis: 'x', seg: 14 }); if (turn) body.box(rubber, BLACK, x + e * 0.0007, y, z, 0.0006, r * 1.5, r * 0.36, { rx: turn, r: 0.0001 }); };
  /** Trigger in its guard. `z` is the back of the guard, `y` its top. */
  const trigger = (z: number, y: number, l: number, h: number, color: number) => {
    body.add(profile([[z + 0.004, y], [z, y - h * 0.62], [z - 0.012, y - h], [z - l + 0.008, y - h], [z - l, y - h * 0.72], [z - l, y]], 0.0115, { hole: [[z - 0.006, y - 0.002], [z - 0.0085, y - h * 0.6], [z - 0.017, y - h + 0.0055], [z - l + 0.0115, y - h + 0.0055], [z - l + 0.0062, y - h * 0.68], [z - l + 0.0062, y - 0.002]], round: 0.006, bevel: 0.0022 }), polymer, color);
    const t = z - l * 0.5, blade: P2[] = [[t + 0.008, y + 0.002], [t - 0.0005, y + 0.002], [t - 0.0045, y - h * 0.34], [t - 0.0062, y - h * 0.62], [t - 0.0045, y - h * 0.84], [t - 0.0015, y - h * 0.82], [t - 0.0012, y - h * 0.6], [t + 0.0015, y - h * 0.3]];
    body.add(profile(blade, 0.0072, { bevel: 0.0012, round: 0.002 }), alu, STEEL); if (near) body.add(profile(blade, 0.0024, { bevel: 0.0006, round: 0.002 }), polymer, SOFT, { z: -0.0011 });
  };
  /** Moulded grip with stippled side panels that follow its curve. */
  const grip = (rings: Ring[], color: number, panel: number) => {
    body.add(tube(rings, { seg: seg(30), square: 2.7, smooth: near ? 3 : 1 }), polymer, color, {}, 60); if (!near) return;
    for (const mid of [0, 180]) body.add(plate(rings.slice(1, -1), mid, [40, 34], 0.0011, { square: 2.7, edge: 0.0035, sink: 0.003, nx: 8 }), rubber, panel);
    const [y0, , rz, , z0] = rings[2] as Required<Ring>; for (let i = 0; i < 5; i++) { const k = i * 0.0075, q = rings.length > 4 ? (rings[3] as Required<Ring>) : (rings[2] as Required<Ring>), t = k / Math.max(1e-3, q[0] - y0); body.box(rubber, panel, 0, y0 + k, lerp(z0 + rz, q[4] + q[2], t), 0.014, 0.0034, 0.0022, { rx: -0.16, r: 0.0009 }); }
  };
  /** Housing of the round counter: a hooded bezel on a bracket. */
  const counterBox = (from: V3) => {
    const [x, y, z, rx, ry, w] = screen, h = w * 0.5625, old = body.base, at = place({ x, y, z, rx, ry }); body.base = at;
    body.box(alu, DARK, 0, 0, -0.0042, w + 0.0056, h + 0.0056, 0.006, { r: 0.0016 }); body.box(polymer, SOFT, 0, h / 2 + 0.0022, 0.0014, w + 0.0056, 0.0018, 0.0068, { r: 0.0007 }); for (const e of [-1, 1]) body.box(polymer, SOFT, e * (w / 2 + 0.0019), 0.0006, 0.0004, 0.0018, h + 0.004, 0.0046, { r: 0.0006 });
    for (const e of [-1, 1]) body.rod(steel, STEEL, e * (w / 2 + 0.0008), -h / 2 - 0.0016, -0.0012, 0.0011, 0.0008, { axis: 'z', seg: 8 });
    body.base = old; body.limb(alu, DARK, [x + 0.004, y - 0.003, z - 0.005], from, [[0, 0.0055, 0.0035], [1, 0.0065, 0.0045]], { seg: 10, square: 3.5, smooth: 1 });
  };
  /** Rail with proper recoil slots. */
  const rail = (y: number, z0: number, z1: number, w = 0.021) => { body.box(alu, DARK, 0, y - 0.0012, (z0 + z1) / 2, w * 0.76, 0.0056, z1 - z0, { r: 0.0008 }); const n = Math.floor((z1 - z0) / 0.01); for (let i = 0; i < n; i++) body.box(alu, DARK, 0, y + 0.0028, z0 + 0.005 + i * 0.01, w, 0.0048, 0.0054, { r: 0.0016 }); };

  let axis: number | undefined, hot: THREE.BufferGeometry | null = null, handle: Sculpt | null = null, right: [Hold, Solid[]] | null = null, left: Partial<Record<Fingers, [Hold, Solid[]]>> = {};
  if (id === 'mg' || id === 'launcher' || id === 'undertow' || id === 'monsoon' || id === 'raijin') {
    const bench = { body, mag, slide, near, beam, print, profile, bar, lathe, pierced, slot, both, mirror, screw, trigger, grip, rail, screen: (at: typeof screen, from: V3) => { screen = at; if (near) counterBox(from); } };
    if (id === 'mg') ({ muzzle, sight, axis, heat: hot, right, left } = cicada(bench)); else if (id === 'undertow') ({ muzzle, sight, heat: hot, right, left } = undertow(bench)); else if (id === 'raijin') ({ muzzle, sight, heat: hot, right, left } = raijin(bench)); else if (id === 'monsoon') ({ muzzle, sight, heat: hot, handle, right, left } = monsoon(bench)); else ({ muzzle, sight, heat: hot, handle, right, left } = bonsho(bench));
  } else if (id === 'pistol') {
    // Slide: a solid rear block, an open port over the barrel, then thin walls with windows
    const half: P2[] = [[-0.0146, 0.0266], [-0.0152, 0.0475], [-0.0112, 0.0582], [-0.0078, 0.0614]];
    bar(slide, steel, STEEL, mirror(half), -0.046, 0.03, 0.0016); bar(slide, steel, STEEL, [[-0.0146, 0.0266], [-0.0152, 0.0475], [-0.0112, 0.0582], [-0.0082, 0.0606], [-0.0082, 0.0266]], -0.0985, -0.0455, 0.0006); bar(slide, steel, STEEL, [[0.0082, 0.0266], [0.0082, 0.0425], [0.0148, 0.0445], [0.0146, 0.0266]], -0.0985, -0.0455, 0.0006);
    both((e) => slide.add(pierced([[-0.0975, 0.0266], [-0.199, 0.0266], [-0.2, 0.034], [-0.2, 0.0505], [-0.0975, 0.0505]], 0.0036, near ? [0, 1, 2].map((i) => slot(-0.113 - i * 0.0185, 0.0415, 0.0112, 0.011, 0.22)) : []), steel, STEEL, { x: e * 0.0131 }));
    bar(slide, steel, STEEL, [[-0.0148, 0.0488], [-0.0112, 0.0582], [-0.0078, 0.0614], [0.0078, 0.0614], [0.0112, 0.0582], [0.0148, 0.0488], [0.0112, 0.0488], [0.0082, 0.0565], [-0.0082, 0.0565], [-0.0112, 0.0488]], -0.1995, -0.0975, 0.001, 0.001); bar(slide, steel, STEEL, mirror(half), -0.2005, -0.1905, 0.0016);
    if (near) {
      both((e) => { for (const [n, z] of [[8, 0.0235], [4, -0.1705]]) for (let i = 0; i < n; i++) slide.box(steel, STEEL, e * 0.0149, 0.0415, z - i * 0.0062, 0.0022, 0.0235, 0.0034, { rx: 0.24, r: 0.0009 }); });
      for (let i = 0; i < 9; i++) slide.box(steel, DARK, 0, 0.0614, -0.112 - i * 0.008, 0.0105, 0.0011, 0.0042, { r: 0.0005 }); // Dull steps on top, against glare
      slide.box(polymer, SOFT, 0, 0.0435, 0.0302, 0.0205, 0.0245, 0.0022, { r: 0.0009 }); slide.add(lathe([[0.0285, 0.0046], [0.0322, 0.0044], [0.0326, 0.0038], [0.0318, 0.0026], [0.0318, 0]], 18), steel, STEEL, { y: 0.0435 }); slide.box(steel, STEEL, 0.0106, 0.0505, -0.052, 0.0052, 0.006, 0.014, { r: 0.0012 }); // Back plate, striker, extractor
    }
    // Sights: a notch and a post, each with a tube of green light
    // Three pieces, because the cap of a notched outline closes the notch
    slide.add(profile([[-0.0122, 0.0605], [-0.0116, 0.0645], [0.0116, 0.0645], [0.0122, 0.0605]], 0.0105, { front: true, bevel: 0.0006, round: 0.0006 }), steel, 0x3c434e, { z: 0.0165 });
    both((e) => slide.add(profile(([[0.0034, 0.063], [0.0034, 0.0706], [0.0106, 0.0706], [0.0118, 0.063]] as P2[]).map(([x, y]): P2 => [x * e, y]), 0.0104, { front: true, bevel: 0.0007, round: 0.0007 }), steel, 0x3c434e, { z: 0.0165 }));
    slide.add(profile([[-0.176, 0.0605], [-0.1795, 0.0702], [-0.1845, 0.0702], [-0.1895, 0.0605]], 0.0038, { bevel: 0.0005, round: 0.0008 }), steel, 0x3c434e);
    if (near) { both((e) => slide.rod(glow, hdr('#4dffb0', 1.5), e * 0.0069, 0.0682, 0.0216, 0.00125, 0.0012, { axis: 'z', seg: 12 })); slide.rod(glow, hdr('#4dffb0', 2.2), 0, 0.0683, -0.1772, 0.0012, 0.0022, { axis: 'z', seg: 12 }); }
    // Barrel: gilded where it shows through the slide, with its chamber filling the port
    body.add(lathe([[-0.2235, 0.0058], [-0.2235, 0.0092], [-0.2, 0.0094], [-0.198, 0.0088], [-0.165, 0.0088], [-0.163, 0.0096], [-0.1, 0.0096]], seg(24)), steel, 0xb8955a, { y: 0.042 }); body.box(steel, STEEL, 0, 0.0468, -0.072, 0.0158, 0.0262, 0.0525, { r: 0.0022 });
    body.box(rubber, BLACK, 0, 0.033, -0.13, 0.021, 0.0125, 0.13, { r: 0.001 });
    // Ported block at the muzzle: three plates with the gaps cut right through
    const ring: P2[] = [[-0.0148, 0.014], [-0.0155, 0.048], [-0.0112, 0.0586], [-0.0078, 0.0612], [0.0078, 0.0612], [0.0112, 0.0586], [0.0155, 0.048], [0.0148, 0.014], [0.0105, 0.0105], [-0.0105, 0.0105]], bore: P2[] = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * 6.283) * 0.0098, 0.042 + Math.sin((i / 12) * 6.283) * 0.0098]);
    for (const [z, w] of near ? [[-0.2065, 0.0075], [-0.2195, 0.0055], [-0.234, 0.0105]] : [[-0.2225, 0.034]]) body.add(pierced(ring, w, [bore], { front: true, bevel: 0.001, round: 0.002 }), alu, DARK, { z });
    body.add(profile([[-0.2025, 0.0265], [-0.2385, 0.0265], [-0.2392, 0.016], [-0.234, 0.0105], [-0.2025, 0.0105]], 0.0296, { bevel: 0.002 }), alu, DARK); screw(-0.0149, 0.0195, -0.22, 0.0026); body.add(lathe([[-0.2235, 0.0055], [-0.2222, 0.0055], [-0.2222, 0]], 16), rubber, BLACK, { y: 0.042 });
    // Frame, with rails under the barrel
    body.add(profile([[0.0405, 0.0252], [-0.1955, 0.0252], [-0.197, 0.012], [-0.19, 0.0035], [-0.09, 0.0002], [-0.076, -0.0085], [0.03, -0.0085], [0.044, 0.004], [0.0605, 0.0095], [0.0625, 0.0155], [0.0535, 0.0195], [0.0425, 0.0205]], 0.0288, { bevel: 0.0032, round: 0.005 }), polymer, POLY);
    both((e) => { body.box(alu, DARK, e * 0.0136, 0.0245, -0.078, 0.0026, 0.0026, 0.226, { r: 0.0007 }); if (near) { body.box(rubber, BLACK, e * 0.0142, 0.0125, -0.132, 0.0014, 0.0056, 0.092, { r: 0.0012 }); body.box(glow, hdr(beam, 0.95), e * 0.01485, 0.0125, -0.132, 0.0005, 0.0021, 0.084, { r: 0.0002 }); } }); // Charge strip, sunk in its groove
    if (near) {
      body.box(steel, STEEL, -0.0156, 0.0182, -0.031, 0.003, 0.0052, 0.044, { r: 0.0013 }); for (let i = 0; i < 4; i++) body.box(steel, STEEL, -0.0172, 0.0184, -0.014 - i * 0.0036, 0.0014, 0.0046, 0.0018, { r: 0.0005 }); // Slide stop
      body.add(lathe([[-0.0012, 0.0052], [0.0006, 0.0052], [0.0012, 0.0044], [0.0012, 0]], 18), steel, STEEL, { x: -0.0146, y: 0.0115, z: -0.0625, ry: LEFT }); body.box(steel, STEEL, -0.0163, 0.0115, -0.0675, 0.0018, 0.0036, 0.0125, { r: 0.0008 }); // Takedown lever
      body.add(lathe([[-0.001, 0.0068], [0.0008, 0.0064], [0.0008, 0.0052], [0.0022, 0.0048], [0.0026, 0.004], [0.0026, 0]], 20), polymer, SOFT, { x: -0.0148, y: -0.0205, z: -0.0125, ry: LEFT }); // Magazine button
      both((e) => { screw(e * 0.0145, 0.0035, -0.066, 0.0028); screw(e * 0.0145, 0.004, 0.028, 0.0028, 0); screw(e * 0.0145, 0.0125, 0.0395, 0.0024, 0); });
      for (let i = 0; i < 3; i++) body.box(polymer, SOFT, 0, 0.0008, -0.1 - i * 0.0105, 0.022, 0.0036, 0.0052, { r: 0.001 });
    }
    // Lamp on the rail
    body.add(profile([[-0.106, 0.001], [-0.178, 0.001], [-0.181, -0.006], [-0.181, -0.0215], [-0.176, -0.0262], [-0.121, -0.0262], [-0.108, -0.0165]], 0.0215, { bevel: 0.0035, round: 0.004 }), alu, DARK);
    body.add(lathe([[-0.196, 0.0102], [-0.1955, 0.0122], [-0.19, 0.0126], [-0.186, 0.0126], [-0.1845, 0.0112], [-0.178, 0.0112]], seg(24)), alu, DARK, { y: -0.0128 }); body.add(lathe([[-0.1945, 0], [-0.1945, 0.0102], [-0.19, 0.0102]], seg(20)), lens, 0xcfe4ff, { y: -0.0128 });
    if (near) both((e) => { body.box(polymer, SOFT, e * 0.0112, -0.0125, -0.1145, 0.004, 0.0105, 0.0105, { ry: e * 0.25, r: 0.0014 }); for (let i = 0; i < 4; i++) body.box(alu, DARK, e * 0.0109, -0.0125, -0.139 - i * 0.0072, 0.0012, 0.0155, 0.0034, { r: 0.0005 }); });
    trigger(-0.0145, -0.0065, 0.066, 0.039, POLY);
    grip([[-0.1225, 0.0152, 0.0268, 0, 0.0232], [-0.112, 0.0156, 0.0262, 0, 0.0212], [-0.082, 0.0163, 0.0264, 0, 0.0166], [-0.048, 0.0151, 0.0242, 0, 0.0124], [-0.022, 0.0146, 0.0262, 0, 0.0116], [-0.002, 0.0142, 0.0325, 0, 0.0128]], POLY, SOFT);
    // Magazine: folded steel with a window, and a pad to push it home
    mag.add(profile([[-0.0055, 0.006], [0.0125, -0.121], [0.0405, -0.121], [0.0235, 0.006]], 0.0205, { bevel: 0.003 }), steel, STEEL); mag.add(profile([[0.0, -0.1205], [-0.0035, -0.131], [0.0, -0.1345], [0.05, -0.1355], [0.053, -0.131], [0.0505, -0.1205]], 0.031, { bevel: 0.003 }), polymer, SOFT);
    if (near) { mag.rod(glow, hdr(beam, 1.2), 0, 0.0075, 0.007, 0.0044, 0.022, { axis: 'z' }); both((e) => { mag.box(rubber, BLACK, e * 0.0101, -0.055, 0.0165, 0.0012, 0.084, 0.0056, { rx: -0.142, r: 0.0005 }); mag.box(glow, hdr(beam, 0.8), e * 0.0107, -0.055, 0.0165, 0.0004, 0.079, 0.0024, { rx: -0.142, r: 0.0002 }); mag.box(steel, DARK, e * 0.0155, -0.128, 0.025, 0.001, 0.0016, 0.036, { r: 0.0004 }); }); }
    muzzle = new THREE.Vector3(0, 0.042, -0.245); sight = 0.0692; vent = [-0.215, 0.0102]; screen = [-0.0315, 0.0415, 0.0315, -0.28, -0.14, 0.0245];
    if (near) {
      counterBox([-0.0135, 0.0215, 0.0225]);
      print!.text('KESTREL 9', 0.0062, { x: -0.0157, y: 0.0325, z: -0.0165, ry: LEFT, rx: 0 }, { weight: 700 }).text('VANTRY WORKS  DISTRICT 9', 0.0036, { x: -0.0153, y: 0.0302, z: -0.073, ry: LEFT }).text('9 ARC', 0.0036, { x: -0.0156, y: 0.046, z: -0.072, ry: LEFT }).text('VK9-204817', 0.0036, { x: 0.0153, y: 0.0302, z: -0.073, ry: -LEFT });
      right = [{ wrist: [0.0125, -0.062, 0.107], fore: [0.2, 0.05, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.0238, 0.0065, -0.028], 1: [0.0015, -0.0265, -0.056] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.062, 0.0155], half: [0.0155, 0.064, 0.025], lean: -0.142, r: 0.013 }, { at: [0, 0.006, -0.06], half: [0.0145, 0.0145, 0.12] }, { at: [0, -0.026, -0.047], half: [0.0055, 0.02, 0.034], r: 0.003 }]];
      // The other hand closes over the fingers of the first
      const both2: Solid[] = [{ at: [0.004, -0.076, 0.004], half: [0.0375, 0.046, 0.037], lean: -0.142, r: 0.017 }, { at: [0, 0.006, -0.06], half: [0.0145, 0.0145, 0.12] }, { at: [0, -0.026, -0.047], half: [0.0055, 0.02, 0.034], r: 0.003 }], home: Solid[] = [{ at: [0, -0.07, 0.0205], half: [0.0105, 0.066, 0.016], lean: -0.142 }, { at: [0, -0.128, 0.0245], half: [0.0155, 0.008, 0.027] }], top: Solid[] = [{ at: [0, 0.044, -0.03], half: [0.0155, 0.0178, 0.1], r: 0.005 }];
      left = {
        hold: [{ wrist: [-0.049, -0.093, 0.062], fore: [0.12, 0.06, -0.98], back: [-0.93, 0.3, -0.1], tips: { 0: [-0.0295, -0.0085, -0.066] }, thumb: [0.3, -0.55, 0.6], from: RELOADS.pistol.rest }, both2],
        open: [{ wrist: [-0.045, -0.02, 0.09], fore: [0.2, 0.2, -0.95], back: [-0.8, 0.5, 0], most: [0.35, 0.5, 0.3] }, []],
        mag: [{ wrist: [-0.032, -0.135, 0.112], fore: [0.1, 0.12, -0.97], back: [-0.93, -0.3, 0], tips: { 0: [0.012, -0.1, 0.055] }, from: RELOADS.pistol.grab }, home],
        rack: [{ wrist: [-0.079, 0.068, 0.088], fore: [0.72, 0.1, -0.68], back: [-0.2, 0.97, 0.05], tips: { 0: [-0.0235, 0.043, 0.006] }, thumb: [0.2, -0.5, 0.6], from: RELOADS.pistol.rack, elbow: [-0.36, -0.4, 0.02] }, top],
      };
    }
  } else if (id === 'smg') {
    // Upper receiver milled from one bar, with side plates that leave the bolt track open
    bar(body, alu, ALU, mirror([[-0.0192, 0.002], [-0.0196, 0.031], [-0.0168, 0.0452], [-0.0125, 0.0525]]), -0.178, 0.056, 0.0018, 0.003);
    both((e) => {
      body.add(pierced([[0.05, 0.0065], [0.05, 0.0325], [0.044, 0.0385], [-0.176, 0.0385], [-0.176, 0.0065]], 0.0042, near ? [slot(-0.112, 0.0295, 0.094, 0.0072), slot(0.008, 0.0225, 0.046, 0.0125, 0.25)] : [], { bevel: 0.0012 }), alu, ALU, { x: e * 0.0202 });
      if (near) { body.box(rubber, BLACK, e * 0.0194, 0.0295, -0.112, 0.0016, 0.0074, 0.094, { r: 0.0003 }); body.box(alu, DARK, e * 0.0194, 0.0225, 0.008, 0.0018, 0.013, 0.05, { r: 0.0003 }); body.box(steel, STEEL, e * 0.0199, 0.0295, -0.118, 0.0012, 0.0046, 0.07, { r: 0.0004 }); }
      body.box(glow, hdr(beam, 1.25), e * 0.0208, 0.0415, -0.085, 0.0006, 0.0018, 0.15, { r: 0.0002, rz: e * -0.18 }); // Charge strip along the shoulder
      if (near) for (const [y, z] of [[0.0128, -0.166], [0.0325, -0.168], [0.0128, 0.041]]) screw(e * 0.0224, y, z, 0.0029);
    });
    slide.limb(steel, STEEL, [-0.02, 0.0295, -0.146], [-0.0375, 0.0305, -0.147], [[0, 0.004, 0.0032], [0.55, 0.0036, 0.003], [1, 0.0042, 0.0034]], { seg: 12, smooth: 1 }); slide.add(lathe([[0, 0], [0, 0.0052], [0.001, 0.0062], [0.0085, 0.0066], [0.0095, 0.0056], [0.0095, 0]], seg(18)), polymer, SOFT, { x: -0.035, y: 0.0305, z: -0.147, ry: LEFT });
    slide.box(steel, STEEL, 0.0195, 0.0225, -0.09, 0.003, 0.016, 0.05, { r: 0.001 });
    // Lower receiver with a flared magazine well
    body.add(profile([[0.054, 0.0055], [-0.1655, 0.0055], [-0.1695, -0.0205], [-0.1645, -0.0445], [-0.094, -0.0465], [-0.0865, -0.0385], [-0.0815, -0.0165], [0.0335, -0.0165], [0.054, -0.006]], 0.0365, { bevel: 0.0045, round: 0.006 }), polymer, POLY);
    if (near) both((e) => {
      body.add(profile([[-0.0985, -0.004], [-0.155, -0.004], [-0.1585, -0.0205], [-0.155, -0.039], [-0.1, -0.0405], [-0.095, -0.034]], 0.0028, { bevel: 0.0011, round: 0.005 }), polymer, POLY, { x: e * 0.0185 }); for (let i = 0; i < 4; i++) body.box(rubber, SOFT, e * 0.02, -0.0125 - i * 0.0068, -0.1275 - i * 0.0007, 0.0014, 0.0032, 0.043 - i * 0.002, { r: 0.0006 });
      body.add(lathe([[-0.001, 0.0062], [0.0012, 0.0058], [0.0016, 0.0048], [0.0016, 0]], 20), steel, STEEL, { x: e * 0.0182, y: -0.0065, z: 0.0085, ry: e * -LEFT }); body.box(steel, STEEL, e * 0.0205, -0.0045, 0.0015, 0.0024, 0.0046, 0.0185, { rx: 0.35, r: 0.001 }); // Selector
      body.add(lathe([[-0.001, 0.0058], [0.0012, 0.0054], [0.0014, 0.0044], [0.0026, 0.004], [0.0026, 0]], 18), polymer, SOFT, { x: e * 0.0182, y: -0.012, z: -0.0755, ry: e * -LEFT }); screw(e * 0.0183, -0.0055, -0.047, 0.0028, 0); screw(e * 0.0183, -0.0025, 0.0385, 0.0034);
    });
    // Handguard: a coloured shell with slots, and the barrel seen inside
    const shell = 0x565b96; body.add(lathe([[-0.338, 0.0085], [-0.338, 0.0098], [-0.18, 0.0104]], seg(20)), steel, STEEL, { y: 0.025 }); body.box(rubber, BLACK, 0, 0.012, -0.25, 0.03, 0.036, 0.148, { r: 0.004 });
    both((e) => {
      body.add(pierced([[-0.176, 0.0415], [-0.32, 0.0405], [-0.333, 0.032], [-0.333, 0.006], [-0.322, -0.0125], [-0.176, -0.0145]], 0.0042, near ? [0, 1, 2, 3].flatMap((i) => [slot(-0.2 - i * 0.0325, 0.0075, 0.021, 0.0095), slot(-0.2 - i * 0.0325, 0.0275, 0.0205, 0.0058, 0.5)]) : [], { bevel: 0.0012, round: 0.003 }), alu, shell, { x: e * 0.0214 });
      if (near) { screw(e * 0.0236, 0.0195, -0.184, 0.0026); screw(e * 0.0236, 0.0175, -0.325, 0.0026); body.box(steel, DARK, e * 0.0165, 0.0275, -0.25, 0.0012, 0.0085, 0.142, { r: 0.0004 }); }
    });
    bar(body, alu, shell, [[-0.0234, 0.0395], [-0.0168, 0.0482], [-0.0125, 0.0525], [0.0125, 0.0525], [0.0168, 0.0482], [0.0234, 0.0395], [0.0192, 0.0385], [-0.0192, 0.0385]], -0.324, -0.1765, 0.0014); bar(body, alu, shell, [[-0.0234, -0.0125], [-0.015, -0.0215], [0.015, -0.0215], [0.0234, -0.0125], [0.0192, -0.0105], [-0.0192, -0.0105]], -0.322, -0.1765, 0.0014);
    bar(body, alu, DARK, mirror([[-0.0195, -0.011], [-0.0202, 0.037], [-0.0135, 0.0465]]), -0.3315, -0.3255, 0.0012);
    // Barrel and suppressor
    body.add(lathe([[-0.4385, 0.0078], [-0.4395, 0.0092], [-0.4395, 0.0158], [-0.4375, 0.0182], [-0.428, 0.0186], [-0.4272, 0.0172], [-0.4245, 0.0172], [-0.4237, 0.0186], [-0.372, 0.0186], [-0.3712, 0.0174], [-0.3685, 0.0174], [-0.3677, 0.0186], [-0.3555, 0.0186], [-0.3535, 0.0168], [-0.342, 0.0162], [-0.3405, 0.0128], [-0.33, 0.0124]], seg(32)), steel, 0x566070, { y: 0.025 }); body.add(lathe([[-0.436, 0], [-0.436, 0.0082], [-0.4385, 0.0082]], 18), rubber, BLACK, { y: 0.025 });
    if (near) { for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; body.box(steel, 0x566070, Math.cos(a) * 0.0184, 0.025 + Math.sin(a) * 0.0184, -0.3615, 0.0016, 0.0032, 0.0098, { rz: a, r: 0.0006 }); } for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.5; body.box(rubber, BLACK, Math.cos(a) * 0.0183, 0.025 + Math.sin(a) * 0.0183, -0.398, 0.0014, 0.0042, 0.034, { rz: a, r: 0.0006 }); } }
    rail(0.0555, -0.32, 0.048);
    // Sight: a deep hood round two panes of coated glass, on a clamp
    body.add(profile([[-0.058, 0.0605], [-0.0565, 0.0668], [-0.0665, 0.0692], [-0.116, 0.0692], [-0.1235, 0.0655], [-0.1235, 0.0605]], 0.0345, { bevel: 0.002, round: 0.003 }), alu, DARK);
    body.add(pierced([[-0.0238, 0.0625], [-0.0252, 0.1005], [-0.0172, 0.1088], [0.0172, 0.1088], [0.0252, 0.1005], [0.0238, 0.0625]], 0.031, [[[-0.0199, 0.0692], [-0.021, 0.0985], [-0.0148, 0.1048], [0.0148, 0.1048], [0.021, 0.0985], [0.0199, 0.0692]]], { front: true, bevel: 0.0018, round: 0.004 }), alu, DARK, { z: -0.0935 });
    if (near) {
      both((e) => { body.box(polymer, SOFT, e * 0.0256, 0.0825, -0.0935, 0.0022, 0.0225, 0.0225, { r: 0.0009 }); screw(e * 0.0178, 0.0648, -0.1125, 0.0026); });
      body.add(lathe([[0, 0.0066], [0.0044, 0.0066], [0.0054, 0.0056], [0.0054, 0]], 22), alu, STEEL, { x: 0.0172, y: 0.0652, z: -0.078, ry: -LEFT }); body.add(lathe([[0, 0.0062], [0.0038, 0.0062], [0.0046, 0.0052], [0.0046, 0]], 22), alu, STEEL, { x: -0.0172, y: 0.0652, z: -0.078, ry: LEFT }); for (let i = 0; i < 2; i++) body.box(rubber, 0x3c434e, -0.0268, 0.0885 - i * 0.0115, -0.0935, 0.0014, 0.0072, 0.0125, { r: 0.0006 });
      body.box(glow, hdr('#ff2a2a', 9), 0, 0.084, -0.0945, 0.0026, 0.0026, 0.0006, { r: 0.0004 });
      print!.pane(0.0405, 0.0352, { x: 0, y: 0.087, z: -0.0815 }, '#ff7a3c').pane(0.0405, 0.0352, { x: 0, y: 0.087, z: -0.106, rx: -0.12 }, '#5a7bff');
    }
    // Stock on two arms, and a stubby stop in front of the left hand
    both((e) => { body.add(lathe([[0.05, 0.0043], [0.205, 0.0043]], seg(12)), alu, ALU, { x: e * 0.0132, y: 0.019 }); if (near) for (let i = 0; i < 5; i++) body.add(lathe([[0.118 + i * 0.0165, 0.0044], [0.1186 + i * 0.0165, 0.0034], [0.1206 + i * 0.0165, 0.0034], [0.1212 + i * 0.0165, 0.0044]].map(([z, q]): P2 => [z, q + 0.0004]), 12), rubber, BLACK, { x: e * 0.0132, y: 0.019 }); });
    body.add(profile([[0.054, 0.0345], [0.0605, 0.032], [0.0605, -0.001], [0.054, -0.004]], 0.036, { bevel: 0.002 }), alu, DARK); body.add(profile([[0.0595, 0.0285], [0.0985, 0.0265], [0.103, 0.0195], [0.0985, 0.0105], [0.0595, 0.0085]], 0.0355, { bevel: 0.003, round: 0.004 }), polymer, POLY); if (near) body.add(new THREE.TorusGeometry(0.0072, 0.0015, 8, 18), steel, STEEL, { x: -0.0205, y: 0.0065, z: 0.0585 });
    body.add(pierced([[0.19, 0.027], [0.192, -0.004], [0.205, -0.064], [0.2235, -0.068], [0.2235, 0.027]], 0.03, near ? [[[0.2005, 0.006], [0.2095, -0.05], [0.2165, -0.05], [0.2165, 0.006]]] : [], { bevel: 0.004, round: 0.006 }), polymer, POLY); body.add(profile([[0.2215, 0.029], [0.2215, -0.072], [0.2325, -0.069], [0.2355, -0.03], [0.2325, 0.026]], 0.034, { bevel: 0.0045, round: 0.005 }), rubber, SOFT);
    body.add(profile([[-0.286, -0.0205], [-0.3115, -0.0205], [-0.3095, -0.0345], [-0.3035, -0.0405], [-0.2985, -0.0385], [-0.292, -0.0265]], 0.026, { bevel: 0.0035, round: 0.004 }), polymer, SOFT);
    trigger(-0.0145, -0.0145, 0.069, 0.0395, POLY);
    grip([[-0.128, 0.0158, 0.0265, 0, 0.0268], [-0.116, 0.0162, 0.026, 0, 0.0246], [-0.088, 0.0168, 0.0262, 0, 0.0196], [-0.055, 0.0156, 0.0242, 0, 0.0146], [-0.03, 0.0152, 0.0262, 0, 0.0136], [-0.012, 0.015, 0.031, 0, 0.0146]], POLY, SOFT);
    // Curved magazine, with a window onto the charge
    mag.add(profile([[-0.1015, 0.002], [-0.1035, -0.055], [-0.1115, -0.11], [-0.1265, -0.166], [-0.1705, -0.154], [-0.157, -0.1035], [-0.1495, -0.053], [-0.1475, 0.002]], 0.0245, { bevel: 0.0032, round: 0.004 }), polymer, 0x4c5563); mag.add(profile([[-0.1215, -0.1605], [-0.1255, -0.1735], [-0.1295, -0.1765], [-0.177, -0.1635], [-0.178, -0.158], [-0.1745, -0.1465]], 0.0305, { bevel: 0.003 }), rubber, SOFT);
    if (near) {
      mag.rod(glow, hdr(beam, 1.1), 0, 0.0035, -0.126, 0.0044, 0.028, { axis: 'z' });
      both((e) => { const line = (w: number, out: number): P2[] => { const a: P2[] = [[-0.0625, -0.127], [-0.09, -0.1307], [-0.118, -0.1372], [-0.143, -0.1445]]; return [...a.map(([y, z]): P2 => [z + w, y]), ...a.reverse().map(([y, z]): P2 => [z - w, y])].map(([z, y]) => [z, y + (y < -0.1 ? -out : out)] as P2); };
        mag.add(profile(line(0.0052, 0.0025), 0.0016, { bevel: 0.0005, round: 0.002 }), rubber, BLACK, { x: e * 0.0122 }); mag.add(profile(line(0.0026, 0), 0.0008, { bevel: 0.0002, round: 0.001 }), glow, hdr(beam, 0.8), { x: e * 0.0129 }); for (let i = 0; i < 4; i++) mag.box(polymer, 0x4c5563, e * 0.0133, -0.0765 - i * 0.0165, -0.1288 - i * 0.0036, 0.0014, 0.0022, 0.0115, { rx: -0.05 - i * 0.06, r: 0.0005 }); });
    }
    muzzle = new THREE.Vector3(0, 0.025, -0.44); sight = 0.084; vent = [-0.429, 0.0192]; screen = [-0.0365, 0.0475, 0.0465, -0.3, -0.14, 0.031];
    if (near) {
      counterBox([-0.0205, 0.0345, 0.034]);
      print!.text('WASP', 0.0085, { x: -0.0226, y: 0.0142, z: -0.0585, ry: LEFT }, { weight: 700 }).text('4.6 ARC  AUTO', 0.0038, { x: -0.0226, y: 0.0142, z: -0.0985, ry: LEFT }).text('VANTRY WORKS  VW-031177', 0.0036, { x: -0.0184, y: -0.0095, z: -0.0245, ry: LEFT }).text('SAFE', 0.0034, { x: -0.0184, y: -0.0005, z: 0.0215, ry: LEFT }, { color: '#4dffb0' }).text('FIRE', 0.0034, { x: -0.0184, y: 0.0025, z: -0.013, ry: LEFT }, { color: '#ff6a5a' }).text('KEEP BOLT DRY', 0.004, { x: -0.0238, y: 0.0345, z: -0.2985, ry: LEFT }, { box: true, color: '#e8c04a' });
      right = [{ wrist: [0.0125, -0.0705, 0.108], fore: [0.2, 0.05, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.03, -0.012, -0.022], 1: [0.0015, -0.0355, -0.058] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.07, 0.0185], half: [0.016, 0.062, 0.0255], lean: -0.142, r: 0.013 }, { at: [0, 0.018, -0.06], half: [0.0225, 0.0345, 0.12] }, { at: [0, -0.034, -0.049], half: [0.0055, 0.02, 0.0345], r: 0.003 }]];
      const guard: Solid[] = [{ at: [0, 0.0145, -0.25], half: [0.0236, 0.0365, 0.085], r: 0.009 }, { at: [0, -0.03, -0.2985], half: [0.013, 0.011, 0.011] }], clip: Solid[] = [{ at: [0, -0.1, -0.134], half: [0.0125, 0.075, 0.0225], lean: 0.12, r: 0.005 }];
      left = {
        hold: [{ wrist: [-0.0635, -0.0265, -0.168], fore: [0.3, -0.03, -0.95], back: [-0.84, -0.52, -0.1], tips: { 0: [-0.0342, 0.0275, -0.247] }, thumb: [0.4, -0.5, 0.6], from: RELOADS.smg.rest }, guard],
        open: [{ wrist: [-0.045, -0.02, 0.09], fore: [0.2, 0.2, -0.95], back: [-0.8, 0.4, 0], most: [0.35, 0.5, 0.3] }, []],
        mag: [{ wrist: [-0.0385, -0.122, -0.034], fore: [0.12, 0.1, -0.98], back: [-0.95, -0.25, 0], tips: { 0: [0.013, -0.085, -0.092] }, from: RELOADS.smg.grab }, clip],
        rack: [{ wrist: [-0.09, 0.0, -0.075], fore: [0.34, 0.24, -0.9], back: [-0.8, 0.55, -0.1], most: [0.95, 1.25, 0.7], from: RELOADS.smg.rack }, []],
      };
    }
  } else if (id === 'rifle') {
    ({ muzzle, sight, heat: hot, handle, right, left } = meridian({ body, mag, slide, near, beam, print, profile, bar, lathe, pierced, slot, both, mirror, screw, trigger, grip, rail, screen: (at, from) => { screen = at; if (near) counterBox(from); } }));
  } else {
    // Receiver: one block of steel, milled flat on the sides
    body.add(profile([[0.052, 0.022], [0.028, 0.0425], [0.012, 0.0475], [-0.2, 0.0475], [-0.214, 0.041], [-0.2165, 0.03], [-0.2165, -0.0205], [-0.206, -0.0285], [-0.02, -0.0285], [0.05, -0.0205]], 0.0425, { bevel: 0.0065, round: 0.008 }), steel, 0x77808f);
    both((e) => { body.add(pierced([[0.02, 0.0255], [0.008, 0.0345], [-0.196, 0.0345], [-0.2065, 0.027], [-0.2065, -0.0145], [-0.196, -0.0205], [0.0, -0.0205], [0.02, -0.0125]], 0.0024, near ? [slot(-0.085, 0.0185, 0.072, 0.0195)] : [], { bevel: 0.0009, round: 0.004 }), steel, 0x77808f, { x: e * 0.0208 }); if (near) for (const [y, z] of [[0.0265, 0.006], [-0.0135, 0.008], [0.0255, -0.197], [-0.0125, -0.197]]) screw(e * 0.0219, y, z, 0.0036, 0.4 + z * 9); });
    if (near) { body.box(rubber, BLACK, 0.0208, 0.0185, -0.085, 0.0012, 0.02, 0.0725, { r: 0.0003 }); slide.box(steel, STEEL, 0.021, 0.0195, -0.085, 0.0014, 0.0155, 0.066, { r: 0.0005 }); body.box(steel, STEEL, -0.021, 0.0185, -0.085, 0.0008, 0.02, 0.0725, { r: 0.0002 }); body.box(rubber, BLACK, 0, -0.0288, -0.118, 0.0265, 0.0016, 0.092, { r: 0.0004 }); body.box(steel, DARK, 0, -0.0282, -0.116, 0.0225, 0.0024, 0.08, { r: 0.0006, rx: 0.02 }); } // Ports; the gate the cells go in by
    // Spare cells in an elastic carrier on the near side
    body.add(profile([[-0.022, 0.0125], [-0.022, -0.0195], [-0.158, -0.0195], [-0.158, 0.0125]], 0.003, { bevel: 0.001, round: 0.004 }), polymer, SOFT, { x: -0.0236 });
    const cell = (s: Sculpt, x: number, y: number, z: number, along: boolean, bright: number) => {
      const old = s.base, turn = place({ x, y, z, rx: along ? 0 : -Math.PI / 2 }); s.base = old ? old.clone().multiply(turn) : turn;
      s.add(lathe([[-0.031, 0], [-0.031, 0.0062], [-0.0296, 0.0088], [-0.027, 0.0093], [0.013, 0.0093]], seg(18)), polymer, 0x1d5a4a); s.add(lathe([[0.0125, 0.0096], [0.0255, 0.0096], [0.0262, 0.0108], [0.0278, 0.0108], [0.0284, 0.01], [0.0284, 0.0042], [0.0272, 0.0036], [0.0272, 0]], seg(20)), steel, BRASS);
      if (near) { s.add(lathe([[-0.0075, 0.0088], [-0.0068, 0.0096], [-0.0042, 0.0096], [-0.0035, 0.0088]], 18), glow, hdr(beam, bright)); for (const q of [-0.021, -0.0165, 0.0055]) s.add(lathe([[q - 0.0008, 0.009], [q, 0.0097], [q + 0.0008, 0.009]], 16), polymer, 0x17483b); } s.base = old;
    };
    for (let i = 0; i < 5; i++) cell(body, -0.0345, -0.0015, -0.0395 - i * 0.0252, false, 0.85);
    body.add(profile([[-0.0245, 0.0035], [-0.0245, -0.0085], [-0.1555, -0.0085], [-0.1555, 0.0035]], 0.0215, { bevel: 0.004, round: 0.003 }), SURF.webbing, 0x2c323b, { x: -0.0345 }); if (near) for (let i = 0; i < 6; i++) body.box(SURF.webbing, 0x20252c, -0.0415, -0.0025, -0.027 - i * 0.0252, 0.0095, 0.0125, 0.0032, { r: 0.001 });
    // Barrel, magazine tube, clamp and ribbed sighting line
    body.add(lathe([[-0.6735, 0.0128], [-0.675, 0.0145], [-0.675, 0.0178], [-0.672, 0.0196], [-0.622, 0.0196], [-0.6195, 0.0182], [-0.6165, 0.0182], [-0.614, 0.0158], [-0.26, 0.0164], [-0.24, 0.0178], [-0.21, 0.0178]], seg(30)), steel, 0x828b9a, { y: 0.03 }); body.add(lathe([[-0.655, 0], [-0.655, 0.0126], [-0.6735, 0.0131]], 20), rubber, BLACK, { y: 0.03 });
    if (near) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.26; body.box(rubber, BLACK, Math.cos(a) * 0.0189, 0.03 + Math.sin(a) * 0.0189, -0.6475, 0.0022, 0.0046, 0.026, { rz: a, r: 0.0006 }); }
    body.add(lathe([[-0.596, 0], [-0.596, 0.0105], [-0.593, 0.0135], [-0.5895, 0.0142], [-0.587, 0.0165], [-0.5665, 0.0165], [-0.5645, 0.0142], [-0.21, 0.0142]], seg(26)), steel, DARK, { y: -0.006 }); if (near) for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; body.box(steel, DARK, Math.cos(a) * 0.0163, -0.006 + Math.sin(a) * 0.0163, -0.577, 0.0018, 0.0034, 0.0155, { rz: a, r: 0.0006 }); }
    for (const z of [-0.545]) { body.add(profile([[-0.013, 0.0492], [-0.0208, 0.0385], [-0.0212, 0.0225], [-0.0172, 0.0115], [-0.0188, 0.0005], [-0.0182, -0.0145], [-0.0105, -0.0245], [0.0105, -0.0245], [0.0182, -0.0145], [0.0188, 0.0005], [0.0172, 0.0115], [0.0212, 0.0225], [0.0208, 0.0385], [0.013, 0.0492]], 0.0165, { front: true, round: 0.006, bevel: 0.002 }), alu, DARK, { z }); screw(-0.0185, 0.0112, z, 0.0032); screw(0.0185, 0.0112, z, 0.0032); }
    body.box(steel, DARK, 0, 0.0505, -0.408, 0.0085, 0.0028, 0.4, { r: 0.0008 }); if (near) for (let i = 0; i < 10; i++) body.box(steel, DARK, 0, 0.0475, -0.23 - i * 0.041, 0.006, 0.0055, 0.0085, { r: 0.001 }); if (near) for (let i = 0; i < 38; i++) body.box(steel, 0x3c434e, 0, 0.0519, -0.214 - i * 0.0102, 0.0072, 0.0009, 0.0042, { r: 0.0003 });
    body.add(profile([[-0.572, 0.0495], [-0.592, 0.0645], [-0.5985, 0.0645], [-0.604, 0.0495]], 0.0042, { bevel: 0.0008, round: 0.0015 }), steel, DARK); if (near) { body.add(lathe([[-0.601, 0.0018], [-0.589, 0.0018], [-0.5885, 0]], 12), glow, hdr('#ffb52e', 1.7), { y: 0.0648 }); body.box(steel, DARK, 0, 0.0508, 0.0005, 0.0165, 0.0068, 0.016, { r: 0.0016 }); body.add(new THREE.TorusGeometry(0.0078, 0.00125, 8, 28), steel, 0x3c434e, { y: 0.0655, z: 0 }); body.box(steel, DARK, 0, 0.0556, 0, 0.0034, 0.005, 0.0034, { r: 0.0008 }); }
    // Heat shield: slotted steel standing off the barrel, with the charge running underneath
    both((e) => { body.add(pierced([[-0.232, 0.0465], [-0.232, 0.0225], [-0.246, 0.0165], [-0.516, 0.0165], [-0.53, 0.0245], [-0.53, 0.0465]], 0.0026, near ? Array.from({ length: 8 }, (_, i) => slot(-0.262 - i * 0.0335, 0.0325, 0.0235, 0.0092, 0.25)) : [], { bevel: 0.0009, round: 0.0035 }), steel, 0x4a515d, { x: e * 0.0202 }); if (near) { body.box(glow, hdr(beam, 0.85), e * 0.0178, 0.0325, -0.379, 0.0006, 0.0022, 0.27, { r: 0.0002 }); for (const z of [-0.241, -0.5215]) screw(e * 0.0214, 0.0395, z, 0.0026); } });
    bar(body, steel, 0x4a515d, [[-0.0212, 0.0452], [-0.0135, 0.0512], [-0.0056, 0.0512], [-0.0056, 0.0496], [-0.0128, 0.0496], [-0.0192, 0.0445]], -0.5295, -0.2325, 0.0004, 0.001); bar(body, steel, 0x4a515d, [[0.0212, 0.0452], [0.0135, 0.0512], [0.0056, 0.0512], [0.0056, 0.0496], [0.0128, 0.0496], [0.0192, 0.0445]], -0.5295, -0.2325, 0.0004, 0.001);
    // Stock and grip from one piece of walnut: a drawn side view, with the edges worked round like a craftsman would
    const line: P2[] = [[0.046, 0.0215], [0.044, -0.004], [0.019, -0.018], [0.0225, -0.045], [0.036, -0.098], [0.0405, -0.128], [0.0525, -0.1355], [0.0835, -0.1305], [0.086, -0.118], [0.0785, -0.088], [0.0815, -0.0665], [0.104, -0.0555], [0.19, -0.0815], [0.282, -0.1095], [0.282, -0.0185], [0.15, -0.0045], [0.108, 0.002], [0.078, 0.0205]];
    const timber = (_x: number, y: number, z: number) => {
      let d = 1e9, inside = false; for (let i = 0, j = line.length - 1; i < line.length; j = i++) { const [az, ay] = line[i], [bz, by] = line[j], ez = bz - az, ey = by - ay, t = clamp(((z - az) * ez + (y - ay) * ey) / (ez * ez + ey * ey), 0, 1); d = Math.min(d, Math.hypot(z - az - ez * t, y - ay - ey * t)); if (ay > y !== by > y && z < ((bz - az) * (y - ay)) / (by - ay) + az) inside = !inside; }
      const half = z > 0.1 ? 0.0165 + 0.0045 * smooth(0.11, 0.28, z) + 0.0022 * smooth(0.0, 0.07, z - 0.13) * Math.exp(-(((y + 0.02) / 0.018) ** 2)) : 0.0168 + 0.0022 * Math.exp(-(((y + 0.075) / 0.026) ** 2)), r = 0.0135, dx = Math.abs(_x) - half + r, dp = (inside ? -d : d) + r;
      return Math.hypot(Math.max(dx, 0), Math.max(dp, 0)) + Math.min(Math.max(dx, dp), 0) - r;
    };
    if (!near) body.add(profile(line, 0.035, { bevel: 0.008, round: 0.006 }), OILED, 0x5d3822);
    else body.add(surface((x, y, z) => timber(x, y, z * 2), [-0.026, -0.142, 0.006], [0.026, 0.028, 0.145], 0.0039).scale(1, 1, 2), OILED, WALNUT, {}, 60); // Points lie closer across the grain than along it
    if (near) both((e) => { body.add(surface((x, y, z) => { const u = y + 0.074 + (z - 0.055) * 0.2, v = z - 0.0545 + (y + 0.074) * 0.24, box = Math.max(Math.abs(u) - 0.031, Math.abs(v) - 0.0125); return Math.max(timber(x, y, z) - 0.0017, box, 0.006 - x * e); }, [-0.026, -0.12, 0.024], [0.026, -0.03, 0.09], 0.005), rubber, 0x2a1a12, {}, 40); });
    if (near) { // Leather laced over the comb
      body.add(surface((x, y, z) => Math.max(timber(x, y, z) - 0.0029, Math.abs(z - 0.19) - 0.047, -0.047 - y - (z - 0.19) * 0.2), [-0.028, -0.066, 0.135], [0.028, 0.01, 0.245], 0.0062), [0.71, 0, 0, 1], 0x3f3229, {}, 48);
      both((e) => { for (let i = 0; i < 9; i++) body.box(SURF.webbing, 0xa08a62, e * (0.0214 + i * 0.00018), -0.0385 - i * 0.00215, 0.15 + i * 0.0102, 0.0016, 0.0068, 0.0017, { rx: i % 2 ? 0.5 : -0.5, r: 0.0005 }); });
    }
    body.add(profile([[0.2795, -0.015], [0.2795, -0.1125], [0.2835, -0.1135], [0.2835, -0.014]], 0.0425, { bevel: 0.001, round: 0.006 }), alu, DARK); body.add(profile([[0.2825, -0.0135], [0.2825, -0.114], [0.301, -0.1115], [0.3055, -0.062], [0.303, -0.0175]], 0.043, { bevel: 0.006, round: 0.008 }), rubber, SOFT);
    trigger(-0.0005, -0.0275, 0.07, 0.0385, DARK);
    if (near) { // The slope behind the sight, always in view: a sliding safety with an amber dot, cut grooves, and a steel tang let into the wood
      const lay = (surf: Surf, c: THREE.ColorRepresentation, z: number, y: number, rx: number, up: number, w: number, h: number, l: number, r: number, x = 0) => body.box(surf, c, x, y + up * Math.cos(rx), z + up * Math.sin(rx), w, h, l, { rx, r });
      lay(rubber, BLACK, 0.0202, 0.0449, 0.303, 0.0002, 0.0128, 0.0016, 0.0168, 0.0006); lay(alu, 0x8d97a6, 0.0222, 0.0443, 0.303, 0.0016, 0.0098, 0.0028, 0.0104, 0.0009); for (let i = 0; i < 4; i++) lay(steel, 0x3c434e, 0.0189 + i * 0.0022, 0.0453 - i * 0.0007, 0.303, 0.0033, 0.0088, 0.0011, 0.001, 0.0003);
      lay(glow, hdr('#ffb52e', 1.3), 0.0148, 0.0466, 0.303, 0.0012, 0.0032, 0.0006, 0.0022, 0.0002);
      for (let i = 0; i < 8; i++) lay(rubber, BLACK, 0.0305 + i * 0.0023, 0.0404 - i * 0.00196, 0.707, 0.0001, 0.027 - Math.abs(i - 3.5) * 0.0004, 0.0012, 0.00095, 0.0003);
      body.add(profile([[0.049, 0.0235], [0.053, 0.0232], [0.0775, 0.0216], [0.1075, 0.0032], [0.137, -0.0012], [0.139, -0.0045], [0.1065, -0.0002], [0.076, 0.0178], [0.049, 0.0185]], 0.0135, { bevel: 0.0007, round: 0.002 }), steel, DARK);
      for (const [z, y, rx] of [[0.064, 0.0226, 0.065], [0.1225, 0.0011, 0.148]]) { body.add(new THREE.CylinderGeometry(0.0042, 0.0042, 0.0014, 14), steel, STEEL, { y, z, rx }); body.box(rubber, BLACK, 0, y + 0.0006, z, 0.0066, 0.0008, 0.0011, { rx, ry: 0.5, r: 0.0002 }); }
      for (let i = 0; i < 5; i++) lay(rubber, BLACK, 0.0835 + i * 0.0044, 0.0181 - i * 0.0027, 0.55, 0.0001, 0.0092, 0.001, 0.0013, 0.0003);
    }
    // Pump: walnut with cut grooves, on two action bars
    const rings: Ring[] = [[0.284, 0.0205, 0.0165, 0, 0], [0.2865, 0.0238, 0.0195, 0, 0], [0.292, 0.0252, 0.0208, 0, 0]]; for (let i = 0; i < 9; i++) { const z = 0.3015 + i * 0.0142, k = Math.sin(((i + 0.5) / 9) * Math.PI) * 0.0012; rings.push([z, 0.0254 + k, 0.021 + k], [z + 0.0086, 0.0254 + k, 0.021 + k], [z + 0.0102, 0.0234 + k, 0.019 + k], [z + 0.0126, 0.0234 + k, 0.019 + k]); } rings.push([0.4315, 0.0252, 0.0208], [0.4405, 0.0246, 0.0202], [0.4445, 0.0215, 0.0175]);
    slide.add(tube(near ? rings : [rings[0], rings[2], rings.at(-3)!, rings.at(-1)!], { seg: near ? 24 : 12, square: 2.6, smooth: 1 }), OILED, WALNUT, { y: -0.0085, rx: -Math.PI / 2 }, 38); both((e) => slide.box(steel, STEEL, e * 0.0162, 0.002, -0.245, 0.0026, 0.0078, 0.09, { r: 0.0009 }));
    slide.add(lathe([[-0.4475, 0.0155], [-0.4475, 0.0192], [-0.443, 0.0198]], seg(20)), steel, DARK, { y: -0.0085 });
    if (near) body.add(new THREE.TorusGeometry(0.0085, 0.0017, 8, 20), steel, STEEL, { x: 0, y: -0.0305, z: -0.555, ry: Math.PI / 2 });
    muzzle = new THREE.Vector3(0, 0.03, -0.68); sight = 0.066; vent = [-0.661, 0.0134]; screen = [-0.0385, 0.0465, 0.0245, -0.3, -0.14, 0.031];
    // Two cells, seen only while the left hand loads them
    cell(mag, -0.0105, -0.034, -0.0745, true, 0.9); cell(mag, 0.0105, -0.03, -0.0705, true, 0.9);
    if (near) {
      counterBox([-0.0205, 0.031, 0.014]);
      print!.text('BULWARK 12', 0.0075, { x: -0.0221, y: 0.0265, z: -0.0545, ry: LEFT }, { weight: 700 }).text('VANTRY WORKS', 0.0042, { x: -0.0221, y: 0.0262, z: -0.1165, ry: LEFT }).text('12 GA CELL ONLY', 0.004, { x: -0.0216, y: 0.0395, z: -0.262, ry: LEFT }).text('VB-550912', 0.0042, { x: -0.0221, y: 0.0262, z: -0.1705, ry: LEFT });
      right = [{ wrist: [0.0135, -0.0835, 0.1515], fore: [0.2, 0.04, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.029, -0.0265, 0.021], 1: [0.0015, -0.0485, -0.045] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.075, 0.0555], half: [0.0175, 0.062, 0.0265], lean: -0.21, r: 0.013 }, { at: [0, 0.0, -0.08], half: [0.022, 0.029, 0.14] }, { at: [0, -0.048, -0.0355], half: [0.0055, 0.0195, 0.035], r: 0.003 }, { at: [0, -0.02, 0.09], half: [0.0165, 0.035, 0.07], r: 0.012 }]];
      const pump: Solid[] = [{ at: [0, -0.0085, -0.364], half: [0.0262, 0.0218, 0.08], r: 0.014 }, { at: [0, 0.031, -0.38], half: [0.0218, 0.0205, 0.15], r: 0.008 }], cells: Solid[] = [{ at: [0, -0.032, -0.0745], half: [0.02, 0.0115, 0.0305], r: 0.009 }];
      left = {
        hold: [{ wrist: [-0.0585, -0.0395, -0.284], fore: [0.34, -0.08, -0.93], back: [-0.62, -0.78, -0.1], tips: { 0: [-0.0385, 0.0075, -0.372] }, thumb: [0.4, -0.5, 0.6], from: RELOADS.shotgun.rest }, pump],
        open: [{ wrist: [-0.045, -0.06, 0.075], fore: [0.3, 0.2, -0.93], back: [-0.7, -0.5, 0], most: [0.35, 0.5, 0.3] }, []],
        mag: [{ wrist: [-0.05, -0.0745, 0.012], fore: [0.42, 0.18, -0.88], back: [-0.45, -0.88, 0], tips: { 0: [-0.013, -0.0165, -0.062] }, from: RELOADS.shotgun.grab }, cells],
        rack: [{ wrist: [-0.0585, -0.0395, -0.284], fore: [0.34, -0.08, -0.93], back: [-0.62, -0.78, -0.1], tips: { 0: [-0.0385, 0.0075, -0.372] }, thumb: [0.4, -0.5, 0.6], from: RELOADS.shotgun.rest }, pump],
      };
    }
  }
  const root = new THREE.Group(), hand = new THREE.Group(), parts = id === 'mg' ? [body, slide] : id === 'shotgun' && !hands ? [body, slide] : [body, slide, mag, ...(handle ? [handle] : [])];
  const [bodyGroup, slideGroup, magGroup = new THREE.Group(), handleGroup] = Sculpt.together(parts).map((g) => { if (near) grain(g); const mesh = new THREE.Mesh(g, m.model), o = new THREE.Group(); mesh.matrixAutoUpdate = false; o.add(mesh); return o; });
  root.add(bodyGroup, magGroup, slideGroup); if (handleGroup) root.add(handleGroup);
  let counter: Counter | null = null, heat: THREE.Mesh | null = null, arms: WeaponModel['arms'] = null;
  if (hands && right) {
    const { rest } = RELOADS[id], poses = Object.fromEntries(Object.entries(left).map(([k, [h, s]]) => [k, grasp(-1, h, s)])) as Record<Fingers, Pose>;
    const trigger = grasp(1, ...right); arms = { right: new Arm(m.model, 1, trigger), left: new Arm(m.model, -1, poses.hold), trigger, poses };
    hand.add(arms.left.root); hand.position.set(...rest); root.add(hand, arms.right.root);
    counter = new Counter(beam, screen[5], id === 'rifle' || id === 'mg' || id === 'launcher' || id === 'monsoon' || id === 'raijin' ? 0.8 : 1.35); /* Yellow-green looks twice as bright as violet, white more still */ counter.mesh.position.set(screen[0], screen[1], screen[2]); counter.mesh.rotation.set(screen[3], screen[4], 0, 'YXZ'); root.add(counter.mesh);
    if (WEAPONS[id].belt) counter.endless(); (id === 'pistol' ? slideGroup : root).add(print!.build());
    // Hot metal round the muzzle after a burst, in the colour of the gun's own energy
    heat = new THREE.Mesh(hot ?? new THREE.CylinderGeometry(vent[1], vent[1] * 0.92, 0.02, 20, 1, true).rotateX(Math.PI / 2).translate(0, muzzle.y, vent[0]), new THREE.MeshBasicMaterial({ color: beam, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); heat.visible = false; (id === 'mg' ? slideGroup : root).add(heat);
  }
  const extra: Partial<WeaponModel> = {};
  if (id === 'mg') { extra.axis = axis; if (hands) { const { mesh, move } = belt(m.model); root.add(mesh); extra.load = move; } }
  if (id === 'launcher') { extra.aside = -SIGHT.x; extra.open = (by) => lid(slideGroup, by); extra.fold = (up) => raise(handleGroup, up); extra.fold(hands ? 0 : 1); if (hands) handleGroup.add((extra.reticle = ring(beam)), print!.onMag(new THREE.PlaneGeometry(1e-5, 1e-5))); }
  if (id === 'undertow' && hands) { const sees = (extra.reticle = reticle('#9db8ff')); /* Its own blue is too dark to be found in a second */ sees.position.set(0, sight - 0.0004, -0.018); root.add(sees); }
  if (id === 'monsoon') { extra.cover = (by) => lift(handleGroup, by); extra.cover(0, false); if (hands) { const { mesh, show } = cells(m.model); root.add(mesh); extra.load = show; extra.cover = (by, bare) => { lift(handleGroup, by); mesh.visible = !bare; }; } }
  if (id === 'rifle') {
    extra.handle = handleGroup;
    if (hands) {
      const { mesh, each, total } = magazineRounds(beam), rounds = new THREE.Mesh(mesh, m.model), foot = new THREE.Mesh(follower(), m.model); let shown = -1;
      magGroup.add(rounds, foot, print!.onMag(magazineShell())); root.add((extra.reticle = reticle(beam)));
      extra.load = (n) => { if (n === shown) return; shown = n; mesh.setDrawRange(0, each * Math.min(n, total)); const { y, z, rx } = followerAt(Math.min(n, total)); foot.position.set(0, y, z); foot.rotation.x = rx; }; extra.load(total);
    }
  }
  root.traverse((o) => { o.frustumCulled = false; });
  return { root, mag: magGroup, slide: slideGroup, hand, muzzle, sight, counter, arms, heat, ...extra };
}
