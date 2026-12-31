import * as THREE from 'three';
import { DETAIL, simplify } from './detail';
import { Batcher } from './Batcher';
import { Model, Only, Opening, Role, bend, carMaterials, coat, cross, curve, dot, dress, finish, frame, insideOut, lifted, normalAt, paneMaterial, patch, plus, seam, skin, sub, unit, type Coat, type Dress, type Guide, type Hole, type Pt, type Skin, type Template } from './carParts';
import { hdr, type Materials } from './materials';
import { lerp, seeded, smooth } from './random';
import { SURF, Sculpt, tube, type Ring, type Surf, type V3 } from './sculpt';
import { woven } from './timber';

/** Original designs. The first three nod to 90s Japanese coupes and saloons; no real names or badges. */
export type CarKind = 'coupe' | 'sedan' | 'hatch' | 'wedge' | 'van';
export interface CarSize { l: number; w: number; h: number }
export const CAR_SIZE: Record<CarKind, CarSize> = {
  coupe: { l: 4.4, w: 1.8, h: 1.25 }, sedan: { l: 4.6, w: 1.82, h: 1.4 }, hatch: { l: 4.1, w: 1.68, h: 1.36 },
  wedge: { l: 4.9, w: 2.05, h: 1.15 }, van: { l: 4.6, w: 1.85, h: 2.1 },
};

/** The shape of a body. +x is forward, 0 the middle, y 0 the road. */
interface Plan {
  axles: Pt; wheel: number; arch: number;
  /** Where the front and rear begin to turn in, seen from above, and how square their corners are. */
  nose: Pt; tail: Pt;
  /** Side view of the front and rear: height, and how far out the body reaches there. */
  front: Pt[]; rear: Pt[];
  /** Along the car: lower edge, height on the centre line, fall from there to the edge, half width, radius of the shoulder. */
  low: Pt[]; deck: Pt[]; crown: Pt[]; wide: Pt[]; round: Pt[];
  /** Up the side: share of the height, and how far that line sits in or out. */
  side: Pt[]; crease: Pt;
  /** Wheel arches pushed out: front, rear, and how far that reaches. */
  flare: [number, number, number];
  /** Bulges and hollows of the bonnet and boot. */
  extra?: (x: number, z: number) => number;
  /** Glasshouse: middle of the screen at its foot and top, depth of its curve at both, squareness. */
  screen: [foot: number, top: number, bow: number, bowTop: number, n: number]; rearScreen: [number, number, number, number, number];
  roof: Pt[]; roofHalf: Pt[]; roofCrown: number; roofRound: number; belly: number; gap: number;
  /** Drop of the roof edge above the screens, as a share of `roofRound`. */
  brow?: number;
  extraCabin?: (x: number, y: number, side: number) => number;
}

const PLANS: Record<CarKind, Plan> = {
  // Long bonnet, short tail, soft shoulders
  coupe: {
    axles: [1.31, -1.27], wheel: 0.325, arch: 0.362, nose: [1.36, 3.1], tail: [-1.5, 3.4],
    front: [[0.13, 2.1], [0.2, 2.165], [0.32, 2.19], [0.44, 2.2], [0.52, 2.185], [0.6, 2.13], [0.68, 2.03], [0.74, 1.94]],
    rear: [[0.2, -2.02], [0.3, -2.13], [0.45, -2.19], [0.6, -2.195], [0.66, -2.175], [0.8, -2.165], [0.9, -2.185], [1.0, -2.19]],
    low: [[2.2, 0.15], [1.7, 0.155], [0.9, 0.165], [-0.9, 0.17], [-1.7, 0.21], [-2.2, 0.26]],
    deck: [[2.2, 0.655], [2.0, 0.715], [1.6, 0.8], [1.2, 0.85], [0.75, 0.89], [0.2, 0.92], [-0.6, 0.95], [-1.3, 0.985], [-1.8, 0.985], [-2.05, 0.985], [-2.2, 1.005]],
    crown: [[2.2, 0.05], [1.4, 0.055], [0.6, 0.04], [-1.0, 0.045], [-2.2, 0.03]], wide: [[2.2, 0.8], [1.6, 0.86], [1.2, 0.868], [0.4, 0.848], [-0.2, 0.85], [-1.2, 0.882], [-1.7, 0.868], [-2.2, 0.82]], round: [[2.2, 0.06], [1.2, 0.07], [0.3, 0.05], [-0.8, 0.06], [-1.4, 0.075], [-2.0, 0.045], [-2.2, 0.03]],
    side: [[0, -0.07], [0.06, -0.035], [0.14, -0.012], [0.3, 0.004], [0.5, 0.002], [0.64, -0.01], [0.78, -0.012], [0.9, -0.026], [1, -0.05]], crease: [0.8, 0.011], flare: [0.024, 0.032, 0.17],
    extra: (x, z) => 0.026 * smooth(0.36, 0.22, z) * smooth(2.05, 1.5, x) * smooth(0.8, 1.2, x) + 0.02 * Math.exp(-(((x - 1.3) / 0.42) ** 2)) * smooth(0.45, 0.72, z),
    screen: [0.86, 0.13, 0.27, 0.16, 3.6], rearScreen: [-1.66, -0.8, 0.26, 0.05, 3.4],
    roof: [[0.2, 1.145], [-0.05, 1.2], [-0.33, 1.232], [-0.6, 1.218], [-0.95, 1.145]], roofHalf: [[0.2, 0.55], [-0.4, 0.56], [-1.0, 0.53]], roofCrown: 0.022, roofRound: 0.11, belly: 0.022, gap: 0.012,
  },
  sedan: {
    axles: [1.4, -1.36], wheel: 0.33, arch: 0.362, nose: [1.72, 4.6], tail: [-1.76, 5],
    front: [[0.13, 2.18], [0.2, 2.25], [0.3, 2.29], [0.5, 2.3], [0.54, 2.268], [0.6, 2.262], [0.74, 2.24], [0.8, 2.2]],
    rear: [[0.2, -2.2], [0.3, -2.28], [0.5, -2.3], [0.55, -2.27], [0.62, -2.265], [0.85, -2.25], [0.98, -2.235]],
    low: [[2.3, 0.17], [1.7, 0.17], [-1.7, 0.18], [-2.3, 0.23]],
    deck: [[2.3, 0.79], [2.1, 0.825], [1.5, 0.885], [0.95, 0.925], [0.3, 0.945], [-0.8, 0.975], [-1.5, 1.0], [-2.1, 1.01], [-2.3, 1.0]],
    crown: [[2.3, 0.03], [1.2, 0.035], [-2.3, 0.025]], wide: [[2.3, 0.86], [1.7, 0.885], [0.6, 0.888], [-1.2, 0.89], [-1.8, 0.88], [-2.3, 0.85]], round: [[2.3, 0.035], [1.2, 0.038], [-1.2, 0.036], [-2.3, 0.03]],
    side: [[0, -0.05], [0.05, -0.022], [0.12, -0.006], [0.3, 0.004], [0.5, 0.002], [0.7, -0.012], [0.9, -0.03], [1, -0.046]], crease: [0.76, 0.014], flare: [0.014, 0.014, 0.08],
    extra: (x, z) => 0.014 * smooth(0.5, 0.4, z) * smooth(2.22, 1.9, x) * smooth(0.95, 1.25, x),
    screen: [1.02, 0.42, 0.2, 0.12, 4.4], rearScreen: [-1.5, -1.0, 0.18, 0.06, 4.4],
    roof: [[0.45, 1.31], [0.15, 1.36], [-0.25, 1.39], [-0.65, 1.378], [-1.05, 1.315]], roofHalf: [[0.45, 0.6], [-0.3, 0.612], [-1.0, 0.59]], roofCrown: 0.022, roofRound: 0.085, belly: 0.018, gap: 0.012,
  },
  hatch: {
    axles: [1.24, -1.2], wheel: 0.315, arch: 0.35, nose: [1.5, 3.8], tail: [-1.56, 4.4],
    front: [[0.14, 1.96], [0.2, 2.02], [0.32, 2.045], [0.5, 2.05], [0.55, 2.01], [0.64, 2.0], [0.74, 1.97], [0.8, 1.93]],
    rear: [[0.2, -1.96], [0.3, -2.03], [0.5, -2.05], [0.55, -2.01], [0.7, -2.0], [0.95, -1.95]],
    low: [[2.05, 0.155], [1.6, 0.16], [-1.6, 0.17], [-2.05, 0.22]],
    deck: [[2.05, 0.77], [1.85, 0.815], [1.3, 0.875], [0.8, 0.915], [0.2, 0.935], [-1.0, 0.955], [-1.8, 0.965], [-2.05, 0.96]],
    crown: [[2.05, 0.05], [1.0, 0.045], [-2.05, 0.03]], wide: [[2.05, 0.76], [1.5, 0.792], [0.4, 0.785], [-1.2, 0.795], [-1.7, 0.785], [-2.05, 0.75]], round: [[2.05, 0.05], [1.0, 0.05], [-1.0, 0.045], [-2.05, 0.035]],
    side: [[0, -0.05], [0.06, -0.02], [0.14, -0.004], [0.32, 0.004], [0.55, 0.0], [0.75, -0.014], [0.9, -0.03], [1, -0.05]], crease: [0.72, 0.008], flare: [0.05, 0.05, 0.075],
    extra: (x, z) => 0.022 * smooth(0.42, 0.3, z) * smooth(1.95, 1.6, x) * smooth(0.85, 1.1, x),
    screen: [0.84, 0.32, 0.2, 0.12, 4], rearScreen: [-1.85, -1.42, 0.16, 0.1, 4],
    roof: [[0.35, 1.265], [0.05, 1.32], [-0.35, 1.35], [-0.9, 1.34], [-1.5, 1.285]], roofHalf: [[0.4, 0.54], [-0.4, 0.555], [-1.5, 0.53]], roofCrown: 0.022, roofRound: 0.085, belly: 0.018, gap: 0.012,
  },
  wedge: {
    axles: [1.52, -1.46], wheel: 0.345, arch: 0.378, nose: [1.3, 2.9], tail: [-1.7, 4],
    front: [[0.12, 2.3], [0.18, 2.4], [0.26, 2.44], [0.36, 2.45], [0.44, 2.42], [0.52, 2.3], [0.6, 2.15], [0.68, 1.98]],
    rear: [[0.2, -2.2], [0.32, -2.34], [0.46, -2.42], [0.62, -2.45], [0.7, -2.4], [0.8, -2.38], [0.9, -2.42], [1.0, -2.44]],
    low: [[2.45, 0.125], [1.9, 0.13], [0.8, 0.14], [-1.0, 0.145], [-1.9, 0.2], [-2.45, 0.28]],
    deck: [[2.45, 0.46], [2.2, 0.535], [1.8, 0.63], [1.4, 0.71], [0.9, 0.78], [0.3, 0.83], [-0.5, 0.89], [-1.3, 0.945], [-1.9, 0.955], [-2.25, 0.955], [-2.45, 0.97]],
    crown: [[2.45, 0.02], [1.5, 0.01], [0.6, 0.03], [-0.8, 0.03], [-2.45, 0.03]], wide: [[2.45, 0.86], [1.9, 0.955], [1.5, 0.965], [0.5, 0.925], [0, 0.925], [-1.3, 0.985], [-1.9, 0.975], [-2.45, 0.9]], round: [[2.45, 0.04], [1.5, 0.05], [0.4, 0.045], [-0.8, 0.06], [-1.4, 0.07], [-2.45, 0.03]],
    side: [[0, -0.1], [0.05, -0.05], [0.12, -0.012], [0.22, 0.0], [0.4, -0.03], [0.6, -0.05], [0.72, -0.03], [0.82, -0.004], [0.92, -0.025], [1, -0.06]], crease: [0.8, 0.012], flare: [0.02, 0.022, 0.13],
    extra: (x, z) => 0.135 * Math.exp(-(((x - 1.5) / 0.44) ** 2)) * smooth(0.5, 0.82, z) + 0.05 * Math.exp(-(((x + 1.4) / 0.6) ** 2)) * smooth(0.55, 0.85, z),
    screen: [1.42, 0.12, 0.36, 0.16, 3], rearScreen: [-1.75, -0.8, 0.3, 0.05, 3],
    roof: [[0.25, 1.055], [-0.02, 1.102], [-0.3, 1.13], [-0.6, 1.115], [-1.0, 1.03]], roofHalf: [[0.25, 0.46], [-0.3, 0.49], [-1.0, 0.44]], roofCrown: 0.03, roofRound: 0.11, belly: 0.03, gap: 0.03,
  },
  van: {
    axles: [1.48, -1.38], wheel: 0.33, arch: 0.365, nose: [1.72, 4.2], tail: [-2.0, 8],
    front: [[0.18, 2.2], [0.24, 2.27], [0.36, 2.3], [0.58, 2.3], [0.62, 2.265], [0.72, 2.262], [0.95, 2.22], [1.05, 2.16], [1.12, 2.08]],
    rear: [[0.24, -2.26], [0.34, -2.3], [0.52, -2.3], [0.56, -2.262], [1.2, -2.255]],
    low: [[2.3, 0.2], [1.8, 0.2], [-1.8, 0.21], [-2.3, 0.25]],
    deck: [[2.3, 1.06], [2.1, 1.12], [1.9, 1.17], [1.6, 1.19], [-2.3, 1.19]],
    crown: [[2.3, 0.05], [1.8, 0.03], [1.0, 0.0], [-2.3, 0.0]], wide: [[2.3, 0.87], [1.8, 0.898], [1.0, 0.905], [-2.3, 0.905]], round: [[2.3, 0.05], [1.8, 0.03], [1.4, 0.014], [-2.3, 0.014]],
    side: [[0, -0.04], [0.04, -0.018], [0.1, -0.004], [0.3, 0.002], [0.7, 0], [1, -0.008]], crease: [0.52, 0], flare: [0.016, 0.016, 0.06],
    screen: [2.03, 1.4, 0.2, 0.14, 4.2], rearScreen: [-2.235, -2.19, 0.18, 0.16, 7],
    roof: [[1.5, 1.94], [1.1, 2.01], [0.6, 2.05], [-0.4, 2.065], [-1.8, 2.06], [-2.25, 2.03]], roofHalf: [[1.5, 0.77], [0.8, 0.8], [-2.25, 0.8]], roofCrown: 0.03, roofRound: 0.09, belly: 0.016, gap: 0.003,
  },
};

const CHROME = 0xc9ced6;
const PAINT = coat(SURF.paint, 0xffffff, Role.Paint), HOOD = coat(SURF.paint, 0xffffff, Role.Hood), ROOF = coat(SURF.paint, 0xffffff, Role.Roof), LOW = coat(SURF.paint, 0xffffff, Role.Low), DOOR = coat(SURF.paint, 0xffffff, Role.Door);
const RUBBER = coat(SURF.rubber, 0x0a0b0d), BLACK = coat(SURF.rubber, 0x030304), PLASTIC = coat(SURF.polymer, 0x131519), GLOSS = coat(SURF.satin, 0x0b0c0f), BRIGHT = coat(SURF.chrome, CHROME), MIRROR = coat(SURF.chrome, 0x5d636d), TINT = coat(SURF.glass, 0x0d1319), CLEAR = coat(SURF.glass, 0x05070a);
const LAMP = coat(SURF.lens, 0xffffff, Role.Head), PIPE = coat(SURF.lens, 0xffffff, Role.Pipe), TAIL = coat(SURF.lens, 0xffffff, Role.Tail), AMBER = coat(SURF.lens, 0xffffff, Role.Amber), RED = coat([0.16, 0, 0, 1.8] as Surf, 0x4a0509), WHITE = coat([0.16, 0, 0, 1.8] as Surf, 0x9aa1ac);

const Q = Math.PI / 2, UF = 0.27, UR = 0.76, CF = 0.3, CR = 0.72;
/** A corner seen from above, from straight ahead (0) to the side: shares of its length and width. `n` is how square it is. */
const corner = (a: number, n: number): Pt => { const c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n); return [c * r, s * r]; };

/** The body as functions of place. Everything on a car, down to the last seam, is put where these say the surface is. */
class Body {
  private front; private rear; private low; private deckY; private crown; readonly wide; private round; private sideOff; private roofY; private roofHalf;
  /** Sides, front and rear; shoulder; bonnet and boot; glasshouse; its upper edge; roof. */
  readonly band: Skin; readonly edge: Skin; readonly deck: Skin; readonly cabin: Skin; readonly rail: Skin; readonly roof: Skin;
  private knots: Pt[];

  constructor(readonly p: Plan) {
    this.front = curve(p.front); this.rear = curve(p.rear); this.low = curve(p.low); this.deckY = curve(p.deck); this.crown = curve(p.crown); this.wide = curve(p.wide); this.round = curve(p.round); this.sideOff = curve(p.side); this.roofY = curve(p.roof); this.roofHalf = curve(p.roofHalf);
    const k: Pt[] = [[0, 0], [this.uAt(p.screen[0] - p.screen[2] + 0.05), CF], [this.uAt(p.rearScreen[0] + p.rearScreen[2] - 0.05), CR], [1, 1]]; this.knots = k;
    this.band = skin((u, y) => this.bandAt(u, y), 0.0006, 0.0015, [0.5, 0.5, [0, 0, 1]]);
    this.edge = skin((u, s) => this.edgeAt(u, s), 0.0006, 0.01, [0.5, 0.5, [0, 1, 1]]);
    this.deck = { f: (u, w) => this.deckIn(u, w), du: 0.0006, dv: 0.004, sign: 1, n: (u, w) => { const q = this.deckIn(u, w); return this.onDeck(q[0], q[2]).n; } }; this.deck.sign = this.way(this.deck);
    this.cabin = skin((u, t) => this.cabinAt(u, t), 0.0008, 0.004, [0.5, 0.5, [0, 0.3, 1]]);
    this.rail = skin((u, s) => this.railAt(u, s), 0.0008, 0.01, [0.5, 0.5, [0, 1, 1]]);
    this.roof = { f: (u, w) => this.roofIn(u, w), du: 0.0008, dv: 0.01, sign: 1, n: (u, w) => { const [x, , z] = this.roofIn(u, w), e = 0.004; return unit([(this.roofTop(x - e, z) - this.roofTop(x + e, z)) / (2 * e), 1, (this.roofTop(x, z - e) - this.roofTop(x, z + e)) / (2 * e)]); } }; this.roof.sign = this.way(this.roof);
  }
  /** Which way round the grid of a level surface runs. */
  private way(s: Skin) { const a = sub(s.f(0.5 + s.du, 0.5), s.f(0.5 - s.du, 0.5)), b = sub(s.f(0.5, 0.5 + s.dv), s.f(0.5, 0.5 - s.dv)); return cross(a, b)[1] > 0 ? 1 : -1; }

  /** Height of the bonnet, belt line and boot. */
  top(x: number, z: number) { z = Math.abs(z); return this.deckY(x) - this.crown(x) * Math.min(1.2, z / this.wide(x)) ** 2 + (this.p.extra?.(x, z) ?? 0); }
  bottom(x: number) { return this.low(x); }
  creaseY(x: number) { const lo = this.low(x); return lo + this.p.crease[0] * (this.deckY(x) - this.crown(x) - lo); }

  /** How far the side stands in or out at a height: tuck, crease, wheel arches. */
  private out(x: number, y: number) {
    const { p } = this, lo = this.low(x), h = (y - lo) / (this.deckY(x) - this.crown(x) - lo), [hc, deep] = p.crease;
    let o = this.sideOff(h); if (deep) { const d = h - hc; o += deep * Math.exp(d > 0 ? -d / 0.09 : d / 0.13) - deep * 0.8 * Math.exp(-(((d + 0.15) / 0.09) ** 2)); }
    p.axles.forEach((a, i) => { const d = Math.hypot(x - a, y - p.wheel) - p.arch, k = Math.max(0, 1 - Math.max(0, d) / p.flare[2]); o += p.flare[i] * k * k; });
    return o;
  }

  private bandAt(u: number, y: number): V3 {
    const { nose, tail } = this.p; let x: number, s = 1;
    if (u < UF) { const [c, w] = corner((u / UF) * Q, nose[1]); x = nose[0] + (this.front(y) - nose[0]) * c; s = w; }
    else if (u > UR) { const [c, w] = corner(((1 - u) / (1 - UR)) * Q, tail[1]); x = tail[0] + (this.rear(y) - tail[0]) * c; s = w; }
    else x = lerp(nose[0], tail[0], (u - UF) / (UR - UF));
    return [x, y, (this.wide(x) + this.out(x, y)) * s];
  }

  /** The place on the body at a distance along the car, or (front and rear) across it. */
  uAt(x: number, y = 0.5): number {
    const { nose, tail } = this.p, end = (c: number, n: number) => { c = Math.min(1, Math.max(0, c)); return Math.atan2((1 - c ** n) ** (1 / n), c) / Q; };
    if (x > nose[0]) return UF * end((x - nose[0]) / (this.front(y) - nose[0]), nose[1]);
    if (x < tail[0]) return 1 - (1 - UR) * end((x - tail[0]) / (this.rear(y) - tail[0]), tail[1]);
    return lerp(UF, UR, (x - nose[0]) / (tail[0] - nose[0]));
  }
  uz(z: number, back = false, y = 0.5): number {
    const { nose, tail } = this.p, n = back ? tail[1] : nose[1]; let u = 0, x = back ? this.rear(y) : this.front(y);
    for (let i = 0; i < 4; i++) { const s = Math.min(0.9999, Math.abs(z) / (this.wide(x) + this.out(x, y))), a = Math.atan2(s, (1 - s ** n) ** (1 / n)) / Q; u = back ? 1 - (1 - UR) * a : UF * a; x = this.bandAt(u, y)[0]; }
    return u;
  }

  private hiMemo = new Map<number, number>();
  /** Where the side ends and the shoulder begins. */
  hi(u: number): number {
    let y = this.hiMemo.get(u); if (y !== undefined) return y;
    y = 0.7; for (let i = 0; i < 5; i++) { const q = this.bandAt(u, y); y = this.top(q[0], q[2]) - this.round(q[0]); }
    this.hiMemo.set(u, y); return y;
  }
  lo(u: number) { return this.low(this.bandAt(u, 0.25)[0]); }

  private foot(u: number): number { const s = Math.sign(u), k = this.knots; u = Math.abs(u); let i = 0; while (i < 2 && u > k[i + 1][0]) i++; return s * lerp(k[i][1], k[i + 1][1], (u - k[i][0]) / (k[i + 1][0] - k[i][0])); }
  /** Upper end of the shoulder, and the direction inwards from there. */
  private inner(u: number) {
    const hi = this.hi(u), a = this.bandAt(u, hi), b = this.bandAt(u, hi - 0.004), to = this.ring(this.foot(u), false), r = this.round(a[0]), l = Math.hypot(to[0] - a[0], to[1] - a[2]) || 1, d: Pt = [(to[0] - a[0]) / l, (to[1] - a[2]) / l], q: Pt = [a[0] + d[0] * r, a[2] + d[1] * r];
    return { a, up: unit(sub(a, b)), q, d, to, r };
  }
  private edgeAt(u: number, s: number): V3 {
    const { a, up, q, d, r } = this.inner(u), b: V3 = [q[0], this.top(...q), q[1]], c: V3 = [q[0] + d[0] * 0.004, this.top(q[0] + d[0] * 0.004, q[1] + d[1] * 0.004), q[1] + d[1] * 0.004], back = unit(sub(b, c)), k = 1 - s;
    const p = plus(a, up, r * 0.6), w = plus(b, back, r * 0.6), f = [k * k * k, 3 * k * k * s, 3 * k * s * s, s * s * s];
    return [0, 1, 2].map((i) => a[i] * f[0] + p[i] * f[1] + w[i] * f[2] + b[i] * f[3]) as V3;
  }
  private deckIn(u: number, w: number): V3 { const { q, to } = this.inner(u), x = lerp(q[0], to[0], w), z = lerp(q[1], to[1], w); return [x, this.top(x, z), z]; }
  /** A point of the bonnet or boot by its place seen from above. */
  onDeck(x: number, z: number) { const e = 0.004, y = this.top(x, z); return { p: [x, y, z] as V3, n: unit([(this.top(x - e, z) - this.top(x + e, z)) / (2 * e), 1, (this.top(x, z - e) - this.top(x, z + e)) / (2 * e)]) }; }

  /** Foot or upper edge of the glasshouse, seen from above. */
  private ring(u: number, up: boolean): Pt {
    const { screen: f, rearScreen: b, gap } = this.p, k = up ? 1 : 0, half = (x: number) => (up ? this.roofHalf(x) : this.wide(x) + this.sideOff(1) - this.round(x) - gap);
    const x0 = f[k] - f[2 + k], x1 = b[k] + b[2 + k];
    if (u < CF) { const [c, s] = corner((u / CF) * Q, f[4]), x = x0 + f[2 + k] * c; return [x, half(x) * s]; }
    if (u > CR) { const [c, s] = corner(((1 - u) / (1 - CR)) * Q, b[4]), x = x1 - b[2 + k] * c; return [x, half(x) * s]; }
    const x = lerp(x0, x1, (u - CF) / (CR - CF)); return [x, half(x)];
  }
  private roofTop(x: number, z: number) { return this.roofY(x) - this.p.roofCrown * (z / this.roofHalf(x)) ** 2; }
  private cabinAt(u: number, t: number): V3 {
    const a = this.ring(u, false), b = this.ring(u, true), x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t);
    let nx = 0, nz = 1; if (u < CF) { const q = (u / CF) * Q; nx = Math.cos(q); nz = Math.sin(q); } else if (u > CR) { const q = ((1 - u) / (1 - CR)) * Q; nx = -Math.cos(q); nz = Math.sin(q); }
    const y = lerp(this.top(...a) - 0.006, this.roofTop(...b) - this.p.roofRound * lerp(0.46, this.p.brow ?? 0.12, nx * nx), t);
    const o = this.p.belly * 4 * t * (1 - t) + (this.p.extraCabin?.(x, y, nz) ?? 0); return [x + nx * o, y, z + nz * o];
  }
  /** Where a pillar stands: its place along the side at the belt and at the roof. */
  post(foot: number, top: number): Guide { const { screen: f, rearScreen: b } = this.p, at = (x: number, k: 0 | 1) => { const x0 = f[k] - f[2 + k], x1 = b[k] + b[2 + k]; return lerp(CF, CR, (x - x0) / (x1 - x0)); }; const a = at(foot, 0), c = at(top, 1); return (t) => lerp(a, c, t); }
  /** Place along the glasshouse of a point on its side, for bodies with upright walls. */
  cabinU(x: number): number { const { screen: f, rearScreen: b } = this.p, x0 = f[0] - f[2], x1 = b[0] + b[2]; return lerp(CF, CR, (x - x0) / (x1 - x0)); }
  /** Upper edge of the glass, and the smaller outline inside it where the roof proper begins. */
  private inRail(u: number) {
    const a = this.cabinAt(u, 1), b = this.cabinAt(u, 0.985), { screen: f, rearScreen: r, roofRound } = this.p, mid = (f[1] + r[1]) / 2, long = (f[1] - r[1]) / 2;
    const q: Pt = [mid + (a[0] - mid) * (1 - (roofRound * 1.9) / long), a[2] * (1 - roofRound / this.roofHalf(a[0]))], l = Math.hypot(q[0] - a[0], q[1] - a[2]) || 1, d: Pt = [(q[0] - a[0]) / l, (q[1] - a[2]) / l];
    return { a, up: unit(sub(a, b)), s: mid + (q[0] - mid) * 0.75, d, q };
  }
  private railAt(u: number, s: number): V3 {
    const { a, up, q, d } = this.inRail(u), b: V3 = [q[0], this.roofTop(...q), q[1]], e = 0.004, c: V3 = [q[0] + d[0] * e, this.roofTop(q[0] + d[0] * e, q[1] + d[1] * e), q[1] + d[1] * e], back = unit(sub(b, c)), len = Math.hypot(...sub(a, b)), k = 1 - s;
    const p = plus(a, up, len * 0.36), w = plus(b, back, len * 0.4), f = [k * k * k, 3 * k * k * s, 3 * k * s * s, s * s * s];
    return [0, 1, 2].map((i) => a[i] * f[0] + p[i] * f[1] + w[i] * f[2] + b[i] * f[3]) as V3;
  }
  private roofIn(u: number, w: number): V3 { const { q, s } = this.inRail(u), x = lerp(q[0], s, w), z = q[1] * (1 - w); return [x, this.roofTop(x, z), z]; }
  onRoof(x: number, z: number, off = 0): V3 { return [x, this.roofTop(x, z) + off, z]; }
}

/** How each kind is put together: heights of the rows, and what is cut where. */
interface Cut {
  /** Front and rear: columns (from the middle outwards) and rows between the lower edge and the shoulder. */
  noseU: (b: Body) => Guide[]; noseN: number[]; noseV: number[]; noseR: number[]; noseHoles: Hole[];
  tailU: (b: Body) => Guide[]; tailN: number[]; tailV: number[]; tailR: number[]; tailHoles: Hole[];
  /** Doors: places along the car, at the belt and at the sill. */
  doors: Pt[];
  /** Glasshouse guides after the front screen (each a foot and a top), and which gaps are glass. */
  posts: Pt[]; postN: number[]; panes: number[]; black: number[]; edge: [low: number, high: number]; rearGlass: [low: number, high: number, u: number]; frontGlass: number;
}

export interface CarOpts { paint: THREE.ColorRepresentation; under?: THREE.ColorRepresentation; lights?: boolean; hover?: boolean; /** Far-away traffic: same shape, fewer details. */ far?: boolean; /** Racing stripes from nose to tail. */ stripe?: number; /** Roof sign and chequered doors. */ taxi?: boolean }

const CUTS: Record<CarKind, Cut> = {
  coupe: {
    noseU: (b) => [0, b.uz(0.38, false, 0.3), b.uz(0.44, false, 0.58), b.uz(0.52, false, 0.3), b.uz(0.71, false, 0.3), b.uAt(1.93, 0.57)], noseN: [7, 1, 2, 4, 4, 4],
    noseV: [0.225, 0.345, 0.475, 0.545, 0.607], noseR: [1, 3, 3, 1, 3, 1], noseHoles: [{ i: [0, 1], j: [1, 2], r: 0.035, open: true }, { i: [3, 4], j: [1, 2], r: 0.03 }, { i: [2, 5], j: [4, 5], r: 0.022 }],
    tailU: (b) => [0, b.uz(0.26, true, 0.8), b.uz(0.3, true, 0.8), b.uz(0.72, true, 0.8)], tailN: [4, 1, 6, 8], tailV: [0.34, 0.6, 0.665, 0.79, 0.86], tailR: [2, 4, 1, 3, 1, 2], tailHoles: [{ i: [0, 3], j: [3, 4], r: 0.045, open: true }],
    doors: [[0.6, 0.66], [-0.62, -0.58]], posts: [[0.5, 0.0], [-0.5, -0.42], [-0.555, -0.46], [-1.12, -0.74]], postN: [2, 8, 1, 4, 3], panes: [2, 4], black: [3], edge: [0.05, 0.93], rearGlass: [0.05, 0.93, 0.62], frontGlass: 0.6,
  },
  sedan: {
    noseU: (b) => [0, b.uz(0.34, false, 0.66), b.uz(0.375, false, 0.66), b.uz(0.5, false, 0.3), b.uz(0.78, false, 0.66), b.uAt(2.0, 0.66)], noseN: [6, 1, 2, 5, 4, 3],
    noseV: [0.27, 0.38, 0.535, 0.59, 0.735], noseR: [1, 3, 3, 1, 4, 1], noseHoles: [{ i: [0, 1], j: [4, 5], r: 0.012, open: true }, { i: [2, 4], j: [4, 5], r: 0.014 }, { i: [0, 3], j: [1, 2], r: 0.02, open: true }],
    tailU: (b) => [0, b.uz(0.3, true, 0.8), b.uz(0.34, true, 0.8), b.uz(0.8, true, 0.8), b.uAt(-2.0, 0.8)], tailN: [4, 1, 6, 5, 4], tailV: [0.34, 0.54, 0.6, 0.74, 0.9], tailR: [2, 3, 1, 2, 3, 1], tailHoles: [{ i: [2, 4], j: [4, 5], r: 0.014 }, { i: [0, 1], j: [3, 4], r: 0.014, open: true }],
    doors: [[0.8, 0.84], [-0.2, -0.16], [-0.95, -0.9]], posts: [[0.78, 0.31], [-0.1, -0.14], [-0.18, -0.22], [-0.98, -0.78], [-1.02, -0.815], [-1.2, -0.9]], postN: [2, 6, 1, 6, 1, 2, 2], panes: [2, 4, 6], black: [3, 5], edge: [0.05, 0.93], rearGlass: [0.05, 0.93, 0.62], frontGlass: 0.6,
  },
  hatch: {
    noseU: (b) => [0, b.uz(0.32, false, 0.65), b.uz(0.36, false, 0.65), b.uz(0.48, false, 0.3), b.uz(0.63, false, 0.65), b.uAt(1.8, 0.65)], noseN: [6, 1, 3, 4, 4, 3],
    noseV: [0.25, 0.4, 0.54, 0.575, 0.725], noseR: [1, 3, 2, 1, 5, 1], noseHoles: [{ i: [0, 5], j: [4, 5], r: 0.05, open: true }, { i: [0, 3], j: [1, 2], r: 0.04, open: true }],
    tailU: (b) => [0, b.uz(0.44, true, 0.75), b.uz(0.5, true, 0.75), b.uAt(-1.86, 0.75)], tailN: [5, 1, 5, 5], tailV: [0.34, 0.54, 0.6, 0.68, 0.86], tailR: [2, 3, 1, 1, 4, 1], tailHoles: [{ i: [2, 3], j: [4, 5], r: 0.03 }, { i: [0, 1], j: [3, 4], r: 0.02, open: true }],
    doors: [[0.62, 0.68], [-0.56, -0.5]], posts: [[0.58, 0.22], [-0.5, -0.46], [-0.565, -0.52], [-1.36, -1.12]], postN: [2, 8, 1, 6, 2], panes: [2, 4], black: [3], edge: [0.05, 0.93], rearGlass: [0.12, 0.93, 0.66], frontGlass: 0.6,
  },
  wedge: {
    noseU: (b) => [0, b.uz(0.5, false, 0.27), b.uz(0.56, false, 0.27), b.uz(0.78, false, 0.27), b.uAt(1.98, 0.44)], noseN: [7, 1, 3, 4, 4],
    noseV: [0.19, 0.31, 0.375, 0.41], noseR: [1, 3, 1, 1, 2], noseHoles: [{ i: [0, 1], j: [1, 2], r: 0.02, open: true }, { i: [2, 3], j: [1, 2], r: 0.03 }, { i: [0, 4], j: [3, 4], r: 0.012, open: true }],
    tailU: (b) => [0, b.uz(0.6, true, 0.55), b.uz(0.66, true, 0.55), b.uAt(-2.2, 0.8)], tailN: [6, 1, 5, 5], tailV: [0.42, 0.68, 0.77, 0.825], tailR: [2, 4, 1, 2, 2], tailHoles: [{ i: [0, 1], j: [1, 2], r: 0.05, open: true }, { i: [0, 3], j: [3, 4], r: 0.02, open: true }],
    doors: [[0.92, 1.0], [-0.5, -0.4]], posts: [[0.86, -0.02], [-0.5, -0.4], [-0.56, -0.44], [-1.0, -0.7]], postN: [2, 9, 1, 3, 3], panes: [2, 4], black: [3], edge: [0.05, 0.94], rearGlass: [0.05, 0.94, 0.66], frontGlass: 0.66,
  },
  van: {
    noseU: (b) => [0, b.uz(0.38, false, 0.8), b.uz(0.44, false, 0.8), b.uz(0.72, false, 0.8), b.uAt(2.02, 0.8)], noseN: [5, 1, 5, 3, 4],
    noseV: [0.32, 0.46, 0.6, 0.68, 0.72, 0.89], noseR: [1, 3, 2, 1, 1, 4, 2], noseHoles: [{ i: [0, 1], j: [5, 6], r: 0.03, open: true }, { i: [2, 4], j: [5, 6], r: 0.05 }, { i: [0, 2], j: [1, 2], r: 0.03, open: true }],
    tailU: (b) => [0, b.uz(0.74, true, 0.9), b.uz(0.84, true, 0.9)], tailN: [6, 3, 4], tailV: [0.36, 0.54, 0.6, 0.8, 1.13], tailR: [1, 2, 1, 2, 3, 1], tailHoles: [{ i: [1, 2], j: [4, 5], r: 0.02 }],
    doors: [[1.05, 1.05], [0.34, 0.36], [-0.78, -0.78]], posts: [[1.5, 1.12], [0.4, 0.42], [0.3, 0.3]], postN: [2, 6, 2, 12], panes: [2], black: [], edge: [0.05, 0.9], rearGlass: [0.12, 0.86, 0.8], frontGlass: 0.62,
  },
};

/** One car being built. `half` is its right side; `once` holds what is not the same on both sides. */
interface Kit { kind: CarKind; p: Plan; b: Body; half: Model; once: Model; pane: Model; fine: boolean; nose: Opening[]; tail: Opening[]; front: Opening; sides: Opening[]; back: Opening }

const flipped = (s: Skin, probe: V3): Skin => skin((u, v) => s.f(1 - u, v), s.du, s.dv, [0.02, 0.5, probe]);

/** The painted shell with all its openings, the glass in them, and what is hidden underneath. */
function shellOf(kind: CarKind, fine: boolean): Kit {
  const p = PLANS[kind], c = CUTS[kind], b = new Body(p), half = new Model(), once = new Model(), pane = new Model(), n = (a: number[]) => (fine ? a : a.map(() => 1));
  const lo = (u: number) => b.lo(u), hi = (u: number) => b.hi(u), x = (u: number) => b.band.f(u, 0.5)[0], tops: number[] = [], add = (list: number[]) => { for (const u of list) if (!tops.length || Math.abs(u - tops[tops.length - 1]) > 1e-6) tops.push(u); };
  const under = (y: number, room = 0.01): Guide => (u) => Math.min(y, hi(u) - room), line = (d: number): Guide => (u) => b.creaseY(x(u)) + d;
  const far = (list: Coat[]) => (fine ? undefined : (i: number) => list[Math.min(i, list.length - 1)]);
  const arch = (i: number) => { const a = p.axles[i], k = fine ? 16 : 6; return Array.from({ length: k + 1 }, (_, j) => b.uAt(a + Math.cos((j / k) * Math.PI) * p.arch, p.wheel)); }, archU = [arch(0), arch(1)];

  // Below the middle of the wheel the ends of an arch go straight down, whatever the bumper does there
  const drop = (i: number, side: number): Guide => (y) => b.uAt(p.axles[i] + side * p.arch, Math.min(y, p.wheel));
  // ---- Front, wheel arches, doors, tail
  const near = (a: Guide, z: Guide, list: number[]): Guide[] => (fine ? list.map((k) => (t: number) => lerp(typeof a === 'number' ? a : a(t), typeof z === 'number' ? z : z(t), k)) : []), noseU = c.noseU(b), tailU = c.tailU(b), last = <T,>(l: T[]) => l[l.length - 1], more = (l: number[]) => (fine ? [...l.slice(0, -1), Math.max(1, last(l) - 3), 1, 1] : n(l));
  const front = patch(half, b.band, [...noseU, ...near(last(noseU), drop(0, 1), [0.5, 0.8]), drop(0, 1)], more(c.noseN), [lo, ...c.noseV.map((y) => under(y)), hi], n(c.noseR), PAINT, { holes: c.noseHoles, fill: far(kind === 'coupe' ? [BLACK, BLACK, LAMP] : kind === 'sedan' ? [BLACK, LAMP, BLACK] : kind === 'hatch' ? [BLACK, BLACK] : kind === 'wedge' ? [BLACK, BLACK, LAMP] : [BLACK, LAMP, BLACK]), paint: (_, j) => (j === 0 ? LOW : kind === 'van' && j < 3 ? PLASTIC : PAINT) });
  add(front.top);
  const over = (i: number) => {
    const U = archU[i], cut = (u: number) => { let xx = x(u); const d = Math.max(0, p.arch ** 2 - (xx - p.axles[i]) ** 2); let y = p.wheel + Math.sqrt(d); for (let k = 0; k < 3; k++) { xx = b.band.f(u, y)[0]; y = p.wheel + Math.sqrt(Math.max(0, p.arch ** 2 - (xx - p.axles[i]) ** 2)); } return y; };
    const ridge = (d: number): Guide => (u) => Math.max(cut(u) + 0.02 + d * 0.5, b.creaseY(x(u)) + d); const q = patch(half, b.band, U, U.slice(1).map(() => 1), [cut, ridge(-0.012), ridge(0), ridge(0.012), hi], fine ? [4, 1, 1, 2] : [1, 0, 0, 1], PAINT, { paint: (j) => (kind === 'van' && i === 0 && x(U[j + 1] as number) < 1.41 ? DOOR : PAINT) }); add(q.top);
  };
  over(0);
  const doorAt = (d: Pt): Guide => (y) => b.uAt(lerp(d[1], d[0], smooth(p.low[0][1], 0.95, y)), y);
  const g0 = drop(0, -1), g1 = drop(1, 1), dF = doorAt(c.doors[0]), dR = doorAt(last(c.doors)), door = fine ? 3 : 1;
  patch(half, b.band, [g0, ...near(g0, dF, [0.2, 0.5]), dF, ...c.doors.slice(1).map(doorAt), ...near(dR, g1, [0.5, 0.8]), g1], fine ? [1, 1, 1, ...c.doors.slice(1).map(() => (c.doors.length > 2 ? 4 : 6)), 2, 1, 1] : [1, ...c.doors.map(() => 1)], [lo, (u) => lo(u) + 0.045, line(-0.09), line(-0.012), line(0), line(0.012), hi], fine ? [2, 4, 2, 1, 1, 2] : [1, 1, 0, 0, 0, 1], PAINT, { paint: (i, j) => (j === 0 ? LOW : i === door ? DOOR : PAINT) }).top.forEach((u) => add([u]));
  over(1);
  const turn = (g: Guide): Guide => (typeof g === 'number' ? (g === 0 ? 0 : 1 - g) : (t: number) => 1 - g(t)), tb = flipped(b.band, [-1, 0, 0]), back = patch(half, tb, [...tailU.map(turn), ...near(turn(last(tailU)), turn(drop(1, -1)), [0.5, 0.8]), turn(drop(1, -1))], more(c.tailN), [(u) => lo(1 - u), ...c.tailV.map((y): Guide => (u) => Math.min(y, hi(1 - u) - 0.01)), (u) => hi(1 - u)], n(c.tailR), PAINT, { holes: c.tailHoles, fill: far(kind === 'coupe' ? [TAIL] : kind === 'sedan' ? [TAIL, BLACK] : kind === 'hatch' ? [TAIL, BLACK] : kind === 'wedge' ? [BLACK, TAIL] : [TAIL]), paint: (_, j) => (j === 0 ? (kind === 'coupe' || kind === 'wedge' ? PLASTIC : LOW) : kind === 'van' && j < 2 ? PLASTIC : PAINT) });
  add(back.top.map((u) => 1 - u).reverse());

  // ---- Shoulder, bonnet, belt line, boot
  const one = (list: number[]) => list.slice(1).map(() => 1), kF = b.uAt(p.screen[0] - p.screen[2] + 0.05), kR = b.uAt(p.rearScreen[0] + p.rearScreen[2] - 0.05), iF = tops.findIndex((u) => u >= kF - 0.004), iR = tops.findIndex((u) => u >= kR - 0.004);
  patch(half, b.edge, tops, one(tops), [0, 1], [fine ? 3 : 1], PAINT);
  const bonnet = tops.slice(0, iF + 1), belt = tops.slice(iF, iR + 1), boot = tops.slice(iR);
  patch(half, b.deck, bonnet, one(bonnet), [0, 0.95, 1], fine ? [7, 1] : [1, 1], HOOD, { paint: (_, j) => (j === 1 ? PLASTIC : HOOD) });
  patch(half, b.deck, belt, one(belt), [0, 1], [1], PAINT);
  patch(half, b.deck, boot, one(boot), [0, 1], [fine ? 4 : 1], PAINT);

  // ---- Glasshouse
  const uW = CF * c.frontGlass, uS = 1 - (1 - CR) * c.rearGlass[2], rows: Guide[] = [0, c.edge[0], c.edge[1], 1], posts = c.posts.map(([a, d]) => b.post(a, d)), U: Guide[] = [0, uW, ...posts, CR], nU = fine ? [7, ...c.postN] : U.slice(1).map(() => 1);
  const glass: Hole[] = [{ i: [0, 1], j: [1, 2], r: 0.05, open: true }, ...c.panes.map((i): Hole => ({ i: [i, i + 1], j: [1, 2], r: kind === 'sedan' ? 0.022 : 0.035 }))], roofed = kind === 'wedge' ? GLOSS : ROOF;
  const cf = patch(half, b.cabin, U, nU, rows, fine ? [1, 5, 1] : [1, 1, 1], roofed, { holes: glass, fill: far([TINT]), paint: (i, j) => (c.black.includes(i) ? GLOSS : kind === 'van' && i > 1 && i < 4 && j < 3 ? DOOR : roofed) });
  const cr = flipped(b.cabin, [-1, 0.4, 0]), rR: Guide[] = [0, c.rearGlass[0], c.rearGlass[1], 1], cb = patch(half, cr, [0, 1 - uS, 1 - CR], fine ? [7, 5] : [1, 1], rR, fine ? [1, 5, 1] : [1, 1, 1], roofed, { holes: [{ i: [0, 1], j: [1, 2], r: 0.05, open: true }], fill: far([TINT]) });
  const rim: number[] = []; for (const u of [...cf.top, ...cb.top.map((q) => 1 - q).reverse()]) if (!rim.length || Math.abs(u - rim[rim.length - 1]) > 1e-6) rim.push(u);
  patch(half, b.rail, rim, one(rim), [0, 1], [fine ? 3 : 1], roofed); patch(half, b.roof, rim, one(rim), [0, 1], [fine ? 3 : 1], roofed);
  const kit: Kit = { kind, p, b, half, once, pane, fine, nose: front.holes, tail: back.holes, front: cf.holes[0], sides: cf.holes.slice(1), back: cb.holes[0] };

  if (fine) {
    // Lining, so that a pillar seen through the far window has an inside
    const lining = coat(SURF.cloth, 0x1b1c20), few = rim.filter((_, i) => i % 2 === 0 || i === rim.length - 1), nI = nU.map((q) => Math.max(1, Math.round(q / 2)));
    patch(half, b.cabin, U, nI, rows, [1, 2, 1], lining, { holes: glass, inner: 0.028 }); patch(half, cr, [0, 1 - uS, 1 - CR], [3, 2], rR, [1, 2, 1], lining, { holes: [{ i: [0, 1], j: [1, 2], r: 0.05, open: true }], inner: 0.028 });
    patch(half, b.rail, few, one(few), [0, 1], [2], lining, { inner: 0.028 }); patch(half, b.roof, few, one(few), [0, 1], [1], lining, { inner: 0.028 });
    for (const w of [kit.front, ...kit.sides, kit.back]) {
      const trim = kind === 'sedan' && kit.sides.includes(w) ? BRIGHT : RUBBER;
      w.steps(half, [[-0.004, -0.0002], [0.001, -0.004], [0.01, -0.0025]], trim, { crease: 80 }); w.steps(half, [[0.01, -0.0025], [0.02, 0.007]], RUBBER, { crease: 60 });
      w.steps(half, [[0.02, 0.007], [0.0, 0.028]], RUBBER, { inside: true }); w.sheet(pane, 0.004, CLEAR, 7, 5);
    }
  } else half.box(BLACK, 0, 0.42, 0.3, (p.nose[0] - p.tail[0]) * 0.9, 0.3, 0.5);

  // ---- Wheel arches: a rolled lip, then a dark liner. Below, a flat floor.
  const zIn: number[] = [];
  for (const [i, a] of p.axles.entries()) {
    const k = fine ? 18 : 6, base = b.bottom(a), edge: Pt[] = [[a + p.arch, base], [a + p.arch, (base + p.wheel) / 2], ...Array.from({ length: k + 1 }, (_, j): Pt => [a + Math.cos((j / k) * Math.PI) * p.arch, p.wheel + Math.sin((j / k) * Math.PI) * p.arch]), [a - p.arch, (base + p.wheel) / 2], [a - p.arch, base]];
    const z = (q: Pt) => b.band.f(b.uAt(q[0], q[1]), q[1])[2], ring = (grow: number, dz: number, fix?: number): V3[] => edge.map((q) => { const l = Math.hypot(q[0] - a, Math.max(0, q[1] - p.wheel)) || 1; return [q[0] + ((q[0] - a) / l) * grow, q[1] + (Math.max(0, q[1] - p.wheel) / l) * grow, fix ?? z(q) + dz]; }), inside = Math.min(...edge.map(z)) - 0.31; zIn.push(inside);
    if (fine) half.loft([ring(0, 0), ring(-0.005, -0.001), ring(-0.009, -0.006), ring(-0.009, -0.03)], PAINT, { crease: 60, out: (q) => unit([a - q[0], p.wheel - q[1], 0.6]) });
    half.loft([ring(0.012, -0.024), ring(0.02, 0, inside), edge.map((): V3 => [a, p.wheel, inside])], BLACK, { crease: 40, out: (q) => unit([a - q[0], p.wheel - q[1], 0.3]) });
    half.loft([[p.axles[i] + p.arch + 0.02, inside], [p.axles[i] - p.arch - 0.02, inside]].map(([xx, zz]): V3[] => [[xx, base + 0.012, 0], [xx, base + 0.012, zz]]), BLACK, { out: () => [0, -1, 0] });
  }
  const floor = (list: number[]) => half.loft(list.map((u): V3[] => { const q = b.band.f(u, lo(u)), i: V3 = [q[0] - Math.sign(q[0]) * (Math.abs(q[0]) > Math.abs(p.axles[0]) ? 0.05 : 0), q[1] - 0.004, Math.max(0, q[2] - 0.05)]; return [q, i, [i[0], q[1] + 0.012, 0]]; }), BLACK, { crease: 80, out: () => [0, -1, 0] });
  const a0 = archU[0][0], a1 = archU[0][archU[0].length - 1], a2 = archU[1][0], a3 = archU[1][archU[1].length - 1], some = (u0: number, u1: number, k: number) => Array.from({ length: k + 1 }, (_, i) => lerp(u0, u1, i / k));
  floor(some(0, a0, fine ? 14 : 4)); floor(some(a1, a2, fine ? 6 : 1)); floor(some(a3, 1, fine ? 14 : 4));
  return kit;
}

const at = (x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number } = {}) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')).setPosition(x, y, z);

/** A wheel standing at the origin, its outer side towards +z and level with z 0. */
function wheelOf(kind: CarKind, r: number, fine: boolean): Model {
  const m = new Model(), I = new THREE.Matrix4(), tyre = coat(SURF.tyre, 0x17181b), rim = coat(SURF.alu, 0xffffff, Role.Rim), w = kind === 'wedge' ? 0.26 : kind === 'van' ? 0.19 : kind === 'sedan' ? 0.205 : 0.225, R = r * (kind === 'van' ? 0.63 : kind === 'wedge' ? 0.76 : kind === 'hatch' ? 0.71 : 0.75);
  if (!fine) { m.spin(rim, [[0.001, -0.03], [R * 0.95, -0.03], [R, -0.008]], 10, I); m.spin(tyre, [[R, -0.008], [r - 0.02, -0.006], [r, -0.03], [r, -w + 0.03], [r - 0.02, -w]], 12, I); return m; }
  const seg = 32, tread: Pt[] = []; for (const z of [0.068, 0.12]) tread.push([r, -z], [r - 0.009, -z - 0.005], [r - 0.009, -z - 0.012], [r, -z - 0.017]);
  m.spin(tyre, [[R + 0.003, -0.013], [R + 0.013, -0.003], [lerp(R, r, 0.55), 0.002], [r - 0.024, -0.003], [r - 0.009, -0.013], [r, -0.036], ...tread, [r, -w + 0.03], [r - 0.03, -w]], seg, I, 40);
  const deep = kind === 'wedge' ? 0.05 : kind === 'coupe' ? 0.075 : 0.06;
  if (kind === 'van') {
    // Pressed steel with a hub cap
    m.spin(coat(SURF.satin, 0xffffff, Role.Rim), [[0.055, -0.03], [0.075, -0.052], [0.105, -0.05], [0.125, -0.038], [R * 0.78, -0.042], [R * 0.86, -0.06], [R - 0.012, -0.062], [R - 0.01, -0.02], [R - 0.005, -0.009], [R + 0.004, -0.008], [R + 0.006, -0.014]], seg, I, 50);
    m.spin(coat(SURF.chrome, 0xaab0b9), [[0.001, -0.004], [0.035, -0.006], [0.05, -0.014], [0.058, -0.032]], 24, I, 50);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.add(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 10).scale(1, 1, 0.62).rotateX(Q), BLACK, at(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72, -0.0395, { rz: a + Q })); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; m.add(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 6).rotateX(Q), coat(SURF.metal, 0x8a9099), at(Math.cos(a) * 0.09, Math.sin(a) * 0.09, -0.046)); }
    return m;
  }
  // Barrel with a rolled outer lip, a disc and its caliper behind the spokes
  m.spin(coat(SURF.alu, 0x55585f, Role.Rim), [[R - 0.024, -w + 0.04], [R - 0.02, -deep - 0.02], [R - 0.016, -0.034]], seg, I, 50); m.spin(coat(SURF.chrome, 0xe8e8e8, Role.Rim), [[R - 0.016, -0.034], [R - 0.01, -0.012], [R + 0.001, -0.007], [R + 0.006, -0.013]], seg, I, 60);
  m.spin(BLACK, [[0.001, -w + 0.06], [R - 0.022, -w + 0.05]], 18, I);
  const disc = R * 0.82; m.spin(coat(SURF.metal, 0x9a9fa8), [[disc * 0.56, -deep - 0.052], [disc * 0.58, -deep - 0.05], [disc, -deep - 0.05], [disc, -deep - 0.072]], 24, I); m.spin(coat(SURF.satin, 0x2b2e35), [[0.001, -deep - 0.03], [disc * 0.42, -deep - 0.03], [disc * 0.57, -deep - 0.05]], 18, I);
  m.spin(coat(SURF.satin, 0xffffff, Role.Brake), [[disc * 0.6, -deep - 0.052], [disc * 0.62, -deep - 0.032], [disc * 0.7, -deep - 0.026], [disc * 0.98, -deep - 0.026], [disc * 1.06, -deep - 0.034], [disc * 1.06, -deep - 0.09]], 8, I, 40, [0.25, 1.25]);

  // ---- Spokes: beams with a flat face, bevelled sides and real depth
  const spoke = (a0: number, turn: (k: number) => number, wide: (k: number) => number, face: (k: number) => number, thick = 0.026, c: Coat = rim) => {
    const r0 = 0.03, r1 = R - 0.014, rows = [0, 0.22, 0.56, 0.86, 1].map((k): V3[] => {
      const q = lerp(r0, r1, k), a = a0 + turn(k), h = wide(k) / 2, z = face(k), e = Math.min(0.005, h * 0.45), C = Math.cos(a), S = Math.sin(a), put = (t: number, d: number): V3 => [C * q - S * t, S * q + C * t, z - d];
      return [put(-h * 0.8, thick), put(-h, e * 1.2), put(-h + e, 0), put(h - e, 0), put(h, e * 1.2), put(h * 0.8, thick)];
    });
    m.loft(rows, c, { crease: 28, out: () => [0, 0, 1] });
  };
  const dish = (a: number, e: number) => (k: number) => lerp(-deep + a, e, k ** 1.5);
  if (kind === 'coupe') for (let i = 0; i < 5; i++) for (const s of [-1, 1]) spoke((i / 5) * Math.PI * 2, (k) => s * lerp(0.3, 0.17, k), (k) => lerp(0.03, 0.026, k) + 0.012 * smooth(0.8, 1, k), dish(0.03, -0.03));
  else if (kind === 'sedan') for (let i = 0; i < 12; i++) spoke((i / 12) * Math.PI * 2, () => 0, (k) => lerp(0.02, 0.024, k) + 0.02 * smooth(0.75, 1, k), dish(0.036, -0.022), 0.022);
  else if (kind === 'hatch') for (let i = 0; i < 6; i++) spoke((i / 6) * Math.PI * 2, () => 0, (k) => 0.05 - 0.012 * Math.sin(k * Math.PI) + 0.03 * smooth(0.7, 1, k), (k) => -0.045 + 0.02 * Math.sin(k * Q) + 0.006 * k, 0.03);
  else for (let i = 0; i < 9; i++) spoke((i / 9) * Math.PI * 2, (k) => 0.62 * k ** 1.4, (k) => lerp(0.02, 0.066, k), (k) => lerp(-0.036, -0.014, k), 0.02);
  const hub = kind === 'wedge' ? 0.05 : 0.054, hz = kind === 'hatch' ? -0.03 : kind === 'wedge' ? -0.026 : -deep + 0.04;
  m.spin(rim, [[0.026, hz + 0.002], [hub - 0.006, hz], [hub, hz - 0.005], [hub + 0.004, hz - 0.04]], 20, I, 40); m.spin(GLOSS, [[0.001, hz + 0.008], [0.02, hz + 0.007], [0.025, hz + 0.004], [0.027, hz]], 14, I, 60);
  if (kind !== 'wedge') for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; m.add(new THREE.CylinderGeometry(0.0062, 0.0068, 0.014, 6).rotateX(Q), coat(SURF.metal, 0x6d727b), at(Math.cos(a) * 0.039, Math.sin(a) * 0.039, hz + 0.004)); }
  else m.spin(coat(SURF.satin, 0xffffff, Role.Brake), [[0.028, hz + 0.004], [0.034, hz + 0.004], [0.036, hz]], 6, I);
  return m;
}

/** Seats, dashboard and wheel: seen as dark shapes through the glass, against the lights on the far side of the street. */
function interior(k: Kit) {
  const { b, p, half, once, kind } = k, van = kind === 'van', wedge = kind === 'wedge', belt = b.top(0, p.wide[0][1]), cloth = coat(kind === 'sedan' ? SURF.leather : woven('herringbone'), kind === 'sedan' ? 0x3b2f27 : kind === 'coupe' ? 0x1d1f25 : 0x23262d), trim = coat(SURF.polymer, 0x15171b);
  const head = Math.max(...p.roof.map((q) => q[1])) - (van ? 0.42 : 0.13), dash = p.screen[1] - (van ? -0.1 : wedge ? 0.05 : 0.02) + 0.22, wide = b.wide(dash) - 0.13;
  // Door cards and the ledge under the glass
  const u0 = b.uAt(dash + 0.35), u1 = b.uAt(p.rearScreen[0] + 0.25);
  half.loft([[-0.02, 0.07], [-0.1, 0.09], [-0.3, 0.08], [-0.62, 0.1]].map(([dy, inn]): V3[] => Array.from({ length: 6 }, (_, i) => { const q = b.band.f(lerp(u0, u1, i / 5), belt - 0.12); return [q[0], Math.max(0.2, belt + dy), q[2] - inn]; })), trim, { crease: 50, out: () => [0, 0.2, -1] });
  half.loft([[u0, 0], [u1, 0]].map(([u]): V3[] => { const q = b.band.f(u, belt - 0.12); return [[q[0], 0.21, 0], [q[0], 0.21, q[2] - 0.05]]; }), coat(SURF.cloth, 0x0e0f12), { out: () => [0, 1, 0] });
  // Dashboard: one moulded beam from door to door, a hood over the dials
  const foot = b.top(p.screen[0] - 0.25, 0.3) - 0.02, prof = (z: number): V3[] => [[p.screen[0] - 0.12 - z * z * 0.25, foot, z], [lerp(p.screen[0], dash, 0.55), foot + 0.012, z], [dash + 0.05, foot - 0.005, z], [dash + 0.012, foot - 0.03, z], [dash + 0.03, foot - 0.12, z], [dash + 0.08, foot - 0.3, z]];
  half.loft([prof(0), prof(wide * 0.5), prof(wide)], trim, { crease: 40, out: () => [-0.6, 0.6, 0] });
  const driver = wide * 0.5; once.add(tube([[-0.17, 0.03, 0.02], [-0.14, 0.055, 0.045], [0.14, 0.055, 0.045], [0.17, 0.03, 0.02]], { seg: 10, square: 2.6, smooth: 1 }).rotateX(Q), trim, at(dash + 0.03, foot + 0.022, driver), 60);
  once.box(coat(SURF.glow, 0xffffff, Role.Dash), dash - 0.022, foot + 0.018, driver, 0.004, 0.034, 0.2, { r: 0.001 }); once.box(coat(SURF.glow, 0xffffff, Role.Dash), dash + 0.006, foot - 0.045, 0, 0.004, 0.05, 0.13, { r: 0.001 });
  const wheel = at(dash - 0.14, foot - 0.02, driver, { rz: van ? 0.75 : 0.38 }).multiply(new THREE.Matrix4().makeRotationY(Q)); once.add(new THREE.TorusGeometry(0.172, 0.014, 7, 26), coat(SURF.leather, 0x101114), wheel); once.add(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 12).rotateX(Q), trim, wheel); for (const a of [0, Math.PI, -Q]) once.box(coat(SURF.alu, 0x3a3e46), Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0, 0.13, 0.025, 0.014, { at: wheel, rz: a, r: 0.004 });
  half.box(trim, dash - 0.3, 0.34, 0, 0.8, 0.26, 0.14, { r: 0.03 });
  const seat = (x: number, z: number, w: number, tall: number, rest = true) => {
    const s0 = van ? 0.75 : wedge || kind === 'coupe' ? 0.36 : 0.44, h = tall - s0, rows: Ring[] = [[0, 0.06, w * 0.8], [h * 0.12, 0.085, w * 0.96], [h * 0.4, 0.07, w, -h * 0.1], [h * 0.68, 0.06, w * 0.94, -h * 0.2], [h * 0.79, 0.035, w * 0.7, -h * 0.24]];
    half.add(tube(rows, { seg: 12, square: 3, smooth: 2 }), cloth, at(x - 0.22, s0, z), 60); half.add(tube([[-0.27, 0.05, w * 0.85], [-0.22, 0.075, w * 0.97], [0.12, 0.07, w], [0.24, 0.05, w * 0.93], [0.28, 0.02, w * 0.7]], { seg: 10, square: 3.4, smooth: 1 }).rotateZ(-Q), cloth, at(x, s0, z, { rz: 0.12 }), 60);
    if (rest) half.add(tube([[-0.09, 0.02, 0.09], [-0.07, 0.04, 0.125], [0.03, 0.045, 0.13], [0.07, 0.022, 0.1]], { seg: 10, square: 2.8, smooth: 2 }), cloth, at(x - 0.22 - h * 0.25, tall - 0.06, z), 60);
  };
  const z = b.wide(0) * 0.42; seat(dash - 0.62, z, 0.23, head);
  if (kind === 'sedan') { seat(dash - 1.5, z, 0.3, head - 0.06); } else if (kind === 'coupe' || kind === 'hatch') seat(dash - 1.32, z * 0.94, 0.25, head - 0.2, kind === 'hatch');
  if (van) half.loft([0.3, 1.95].map((y): V3[] => [[dash - 1.05, y, 0], [dash - 1.05, y, 0.84]]), trim, { out: () => [1, 0, 0] });
  else half.loft([[p.rearScreen[0] + 0.12, 0.02], [p.rearScreen[1] - 0.1, -0.03]].map(([x, dy]): V3[] => [[x, b.top(p.rearScreen[0], 0) - 0.04 + dy, 0], [x, b.top(p.rearScreen[0], 0) - 0.04 + dy, b.wide(x) - 0.2]]), coat(SURF.cloth, 0x121317), { out: () => [0, 1, 0] });
  // Mirror on the front screen
  const m = b.cabin.f(0, 0.86); once.add(tube([[-0.11, 0.008, 0.02], [-0.1, 0.014, 0.033], [0.1, 0.014, 0.033], [0.11, 0.008, 0.02]], { seg: 10, square: 3, smooth: 1 }).rotateX(Q), GLOSS, at(m[0] - 0.09, m[1] - 0.02, 0, { rz: 0.1 }), 60);
}


/** Works on one side of the body. Paths are lists of places on it, so whatever is laid along them lies flat. */
class Fitter {
  constructor(readonly k: Kit) {}
  /** Along the sides: places as distance along the car and height. */
  side(pts: Pt[], r = 0.05, step = 0.075) { const { band, } = this.k.b; return bend(pts, r, step).map(([x, y]) => { const u = this.k.b.uAt(x, y); return { p: band.f(u, y), n: normalAt(band, u, y) }; }); }
  on(s: Skin, list: Pt[]) { return list.map(([u, v]) => ({ p: s.f(u, v), n: normalAt(s, u, v) })); }
  /** From the side up over the shoulder to the foot of the glass. */
  up(u: number) { const { b } = this.k; return [...this.on(b.edge, [[u, 0.25], [u, 0.5], [u, 0.75], [u, 1]]), ...this.on(b.deck, [[u, 0.5], [u, 1]])]; }
  gap(path: { p: V3; n: V3 }[], c = PAINT, w?: number, closed = false, to = this.k.half) { seam(to, path, c, w, closed); }
  /** A strip with a soft edge along a path: chrome, rubber, rails. */
  trim(path: { p: V3; n: V3 }[], w: number, h: number, c: Coat, to = this.k.half) {
    const rows: V3[][] = [[], [], [], [], []]; path.forEach(({ p, n }, i) => { const a = path[Math.max(0, i - 1)].p, b = path[Math.min(path.length - 1, i + 1)].p, s = unit(cross(n, unit(sub(b, a)))); ([[-0.5, -0.001], [-0.42, h * 0.8], [0, h], [0.42, h * 0.8], [0.5, -0.001]] as Pt[]).forEach(([k, q], j) => rows[j].push(plus(plus(p, s, k * w), n, q))); });
    to.loft(rows, c, { crease: 50, out: () => path[path.length >> 1].n });
  }
  /** A pressed panel, a flap or a block standing `high` off a surface, with a soft edge. */
  block(s: Skin, u: [Guide, Guide], v: [Guide, Guide], r: number, high: number, c: Coat, o: { edge?: number; n?: Pt; to?: Model; bow?: number } = {}) {
    const n = o.n ?? [3, 2], mid = ((typeof v[0] === 'number' ? v[0] : v[0](0.5)) + (typeof v[1] === 'number' ? v[1] : v[1](0.5))) / 2, w = new Opening(s, u, v, { i: [0, 1], j: [0, 1], r }, [Math.max(2, n[0]), Math.max(2, n[1])], mid), e = o.edge ?? high * 0.8, to = o.to ?? this.k.half;
    w.steps(to, [[0, 0.001], [0.0008, -high * 0.55], [e, -high]], c, { crease: 80 });
    // Closed with a fan from the middle, which keeps the rounded corners
    const ring = w.ring(e, -high), [mu, mv] = w.at(0.5, 0.5), nn = normalAt(s, mu, mv), a = to.vert(plus(s.f(mu, mv), nn, high + (o.bow ?? 0)), nn, c), ids = ring.map((p) => to.vert(p, nn, c));
    ids.forEach((q, i) => { const t = ids[(i + 1) % ids.length], A = ring[i], B = ring[(i + 1) % ring.length], C = plus(s.f(mu, mv), nn, high); if (dot(cross(sub(A, C), sub(B, C)), nn) > 0) to.idx.push(a, q, t); else to.idx.push(a, t, q); });
    return w;
  }
}

/** Slats across an intake. */
function slats(m: Model, w: Opening, n: number, depth: number, c: Coat, o: { thick?: number; deep?: number; upright?: boolean; from?: number; to?: number } = {}) {
  const t = (o.thick ?? 0.008) / 2, d = o.deep ?? 0.018, a0 = o.from ?? 0, a1 = o.to ?? 1;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n, rows: V3[][] = []; const k = o.upright ? 2 : 7;
    for (let j = 0; j <= k; j++) { const q = lerp(o.upright ? 0 : a0, o.upright ? 1 : a1, j / k), f = o.upright ? w.frame(lerp(a0, a1, s), q, depth) : w.frame(q, s, depth); rows.push([[-t, -d], [-t, 0], [t, 0], [t, -d]].map(([y, z]) => { const v = new THREE.Vector3(o.upright ? y : 0, o.upright ? 0 : y, z).applyMatrix4(f); return [v.x, v.y, v.z] as V3; })); }
    const mid = w.frame(0.5, 0.5).elements; m.loft(rows, c, { crease: 20, out: () => [mid[8], mid[9], mid[10]] });
  }
}

/** The walls and back of a recess. */
function pocket(m: Model, w: Opening, depth: number, wall: Coat, back: Coat, lip = 0.004) { w.steps(m, [[0, 0], [lip, 0.004], [lip + 0.004, depth]], wall, { crease: 40 }); w.sheet(m, depth - 0.001, back, 5, 2); }

/** A lamp with a bright ring, a bowl and a lens in it. `f` has z pointing out of the car. */
function projector(m: Model, f: THREE.Matrix4, r: number, c = LAMP, seg = 18) {
  m.spin(MIRROR, [[r * 0.72, -0.022], [r * 0.95, -0.004], [r * 1.02, 0], [r * 1.12, -0.002], [r * 1.16, -0.03]], seg, f, 60);
  m.spin(c, [[0.001, r * 0.1], [r * 0.3, r * 0.05], [r * 0.56, -r * 0.14], [r * 0.74, -r * 0.42]], seg, f, 80);
  m.spin(coat(SURF.glow, 0xffffff, c.role), [[0.0005, r * 0.12], [r * 0.24, r * 0.09]], 10, f);
}

/** Number plate, 33 by 16.5 cm, with four figures. */
function numberPlate(k: Kit, f: THREE.Matrix4, digits: string) {
  const m = k.once, green = coat(SURF.satin, 0x14472f), SEG: Record<string, number[]> = { 0: [0, 1, 2, 3, 4, 5], 1: [1, 2], 2: [0, 1, 6, 4, 3], 3: [0, 1, 6, 2, 3], 4: [5, 6, 1, 2], 5: [0, 5, 6, 2, 3], 6: [0, 5, 4, 3, 2, 6], 7: [0, 1, 2], 8: [0, 1, 2, 3, 4, 5, 6], 9: [0, 1, 2, 3, 5, 6] };
  m.box(PLASTIC, 0, 0, -0.006, 0.35, 0.185, 0.014, { at: f, r: 0.006 }); m.box(coat(SURF.satin, 0xd8d6cc), 0, 0, 0.003, 0.33, 0.165, 0.008, { at: f, r: 0.004 });
  const bar = (x: number, y: number, w: number, h: number) => m.add(new THREE.PlaneGeometry(w, h), green, f.clone().multiply(new THREE.Matrix4().setPosition(x, y, 0.0078)));
  [...digits].forEach((d, i) => { const x = -0.098 + i * 0.058 + (i > 1 ? 0.022 : 0), y = -0.022, w = 0.034, h = 0.072, t = 0.0095; for (const s of SEG[d]) { if (s === 0) bar(x, y + h / 2, w, t); if (s === 1) bar(x + w / 2, y + h / 4, t, h / 2 + t * 0.6); if (s === 2) bar(x + w / 2, y - h / 4, t, h / 2 + t * 0.6); if (s === 3) bar(x, y - h / 2, w, t); if (s === 4) bar(x - w / 2, y - h / 4, t, h / 2 + t * 0.6); if (s === 5) bar(x - w / 2, y + h / 4, t, h / 2 + t * 0.6); if (s === 6) bar(x, y, w, t); } });
  bar(0.009, -0.022, 0.012, 0.007); for (const [x, w] of [[-0.05, 0.02], [-0.022, 0.02], [0.022, 0.012], [0.04, 0.012], [0.058, 0.012]]) bar(x, 0.054, w, 0.02);
}

/** A thin blade along the lower edge of the body: splitters and side skirts. */
function blade(k: Kit, u0: number, u1: number, out: number, n: number, c: Coat, drop = 0) {
  const { b } = k, rows: V3[][] = [[], [], [], [], []];
  for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n), y = b.lo(u), q = b.band.f(u, y + 0.03), d = normalAt(b.band, u, y + 0.05), l = Math.hypot(d[0], d[2]), dx = d[0] / l, dz = d[2] / l, put = (o: number, h: number) => [q[0] + dx * o, y + h - drop, q[2] + dz * o] as V3; [put(-0.02, 0.03), put(out - 0.006, 0.012), put(out, 0.006), put(out - 0.004, -0.004), put(-0.06, -0.006)].forEach((p, j) => rows[j].push(p)); }
  k.half.loft(rows, c, { crease: 50, out: (p) => [p[0] * 0.3, p[1] > b.bottom(p[0]) - drop + 0.004 ? 1 : -1, p[2]] });
}

/** Seams, handles, mirrors, wipers and the like: what every car has. */
function fittings(k: Kit) {
  const { p, b, half, once, kind } = k, f = new Fitter(k), c = CUTS[kind], van = kind === 'van', wedge = kind === 'wedge';
  const hiAt = (x: number) => b.hi(b.uAt(x, 0.7));
  // ---- Doors
  const sill = (x: number) => b.bottom(x) + (wedge ? 0.1 : 0.062), line = (d: Pt, i: number): Pt[] => { const y1 = hiAt(d[0]), y0 = sill(d[1]); return Array.from({ length: i }, (_, j) => { const y = lerp(y1, y0, j / (i - 1)); return [lerp(d[1], d[0], smooth(p.low[0][1], 0.95, y)), y]; }); };
  const F = c.doors[0], Z = c.doors[c.doors.length - 1], down = line(F, 7), upward = line(Z, 7).reverse(), low = Array.from({ length: 5 }, (_, i): Pt => { const x = lerp(F[1], Z[1], (i + 1) / 6); return [x, sill(x)]; });
  if (van) { f.gap(f.side([[1.42, hiAt(1.42)], [1.415, 1.0], [1.4, 0.8], [1.385, p.wheel + p.arch * 0.985]], 0.03)); f.gap(f.side([[p.axles[0] - p.arch * 0.99, sill(1)], ...low, ...upward], 0.05)); }
  else f.gap([...f.up(b.uAt(F[0], hiAt(F[0]))).reverse(), ...f.side([...down, ...low, ...upward], 0.05), ...f.up(b.uAt(Z[0], hiAt(Z[0])))]);
  for (const d of c.doors.slice(1, -1)) f.gap([...f.up(b.uAt(d[0], hiAt(d[0]))).reverse(), ...f.side(line(d, 7), 0.02)]);
  c.doors.slice(1).forEach((d, i) => {
    if (van && i === 1) return; const x = lerp(d[1], d[0], 0.8) + (wedge ? 0.2 : 0.17), y = van ? 1.0 : b.creaseY(x) + (wedge ? 0.01 : 0.026), q = frame(b.band, b.uAt(x, y), y, 0), bright = kind === 'sedan';
    half.add(new THREE.CylinderGeometry(1, 1, 0.003, 18).rotateX(Q).scale(0.082, 0.026, 1), GLOSS, q); half.box(bright ? BRIGHT : van ? PLASTIC : PAINT, 0, 0.004, 0.015, 0.15, 0.02, 0.013, { at: q, r: 0.005 }); for (const s of [-1, 1]) half.box(bright ? BRIGHT : GLOSS, s * 0.062, 0.004, 0.007, 0.018, 0.016, 0.014, { at: q, r: 0.003 });
    half.add(new THREE.CylinderGeometry(0.007, 0.007, 0.003, 10).rotateX(Q), BRIGHT, q.clone().multiply(new THREE.Matrix4().setPosition(-0.1, 0.004, 0.001)));
  });
  // ---- Bonnet and boot lid: along the shoulder, and across the nose or tail
  const kF = b.uAt(p.screen[0] - p.screen[2] + 0.05), span = (a: number, z: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lerp(a, z, i / n)), w0 = 0.035;
  f.gap(f.on(b.deck, span(-0.0001, kF * 0.97, 44).map((u): Pt => [u, w0])), HOOD);
  const uB = b.uAt(p.rearScreen[0] + 0.1);
  if (kind === 'coupe' || kind === 'sedan') { const x = b.uz(kind === 'coupe' ? 0.74 : 0.7, true, 0.9); f.gap(f.on(b.deck, span(uB + 0.015, x, 10).map((u): Pt => [u, 0.12])).concat(f.on(b.edge, [[x, 1], [x, 0.7], [x, 0.4], [x, 0.1]]), f.on(b.band, span(b.hi(x), kind === 'coupe' ? 0.6 : 0.56, 8).map((y): Pt => [x, y])))); }
  // ---- Bumpers: the line that parts them from the wings
  const yF = kind === 'coupe' ? 0.475 : kind === 'sedan' ? 0.545 : kind === 'hatch' ? 0.545 : wedge ? 0.34 : 0.6, yR = kind === 'coupe' ? 0.6 : kind === 'sedan' ? 0.545 : kind === 'hatch' ? 0.545 : wedge ? 0.6 : 0.55, uF = b.uAt(p.axles[0] + p.arch, yF), uR = b.uAt(p.axles[1] - p.arch, yR);
  f.gap(f.on(b.band, span(0, uF, 30).map((u): Pt => [u, yF]))); f.gap(f.on(b.band, span(uR, 1, 30).map((u): Pt => [u, yR])));
  // ---- Fuel flap on the left rear wing, repeater on the front ones
  if (!van) { const x = p.axles[1] + (kind === 'sedan' ? -0.1 : 0.02), y = b.creaseY(x) + 0.055, ring = bend([[x - 0.075, y - 0.05], [x + 0.075, y - 0.05], [x + 0.075, y + 0.05], [x - 0.075, y + 0.05]], 0.03, 0.05, true), left = ring.map(([a, h]) => { const u = b.uAt(a, h), q = b.band.f(u, h), n = normalAt(b.band, u, h); return { p: [q[0], q[1], -q[2]] as V3, n: [n[0], n[1], -n[2]] as V3 }; }); f.gap(left, PAINT, 0.004, true, once); }
  { const x = p.axles[0] - p.arch - 0.13, y = van ? 0.86 : b.creaseY(x) - 0.03, u = b.uAt(x, y), d = 0.0075; f.block(b.band, [u - d, u + d], [y - 0.013, y + 0.013], 0.01, 0.006, AMBER); }
  // ---- Mirrors on stalks, with glass in the back
  const s = van ? 1.25 : 1, foot = b.cabin.f(CF + 0.012, 0.03), mx = foot[0] + 0.02, mz = b.wide(mx) + (van ? 0.02 : -0.02), my = foot[1] + (van ? 0.16 : 0.075);
  half.add(tube([[-0.095, 0.018, 0.03], [-0.085, 0.036, 0.046], [-0.02, 0.05, 0.056], [0.05, 0.044, 0.05], [0.088, 0.022, 0.03], [0.095, 0.006, 0.01]].map(([h, rx, ry]): Ring => [h * s, rx, ry * s * (van ? 1.5 : 1), rx * 0.35]), { seg: 16, square: 2.6, smooth: 2 }).rotateX(Q), van ? PLASTIC : PAINT, at(mx, my, mz + 0.075, { ry: -0.12, rz: -0.04 }), 70);
  half.add(new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Q).rotateZ(Q).scale(0.004, 0.043 * s * (van ? 1.5 : 1), 0.078 * s), coat(SURF.chrome, 0x8a94a2), at(mx - 0.033, my, mz + 0.075, { ry: -0.12, rz: -0.04 }));
  half.limb(PLASTIC, [mx + 0.01, foot[1] - 0.004, foot[2] + 0.012], [mx, my - 0.022, mz + 0.05], 0.022, 0.014);
  // ---- Wipers asleep at the foot of the screen, washer jets on the bonnet
  const across = (z: number, t: number): Pt => { const n = p.screen[4], v = Math.min(0.98, Math.abs(z) / Math.abs(b.cabin.f(CF, t)[2])); return [(Math.sign(z) * CF * Math.atan2(v, (1 - v ** n) ** (1 / n))) / Q, t]; };
  for (const [z0, z1, zp] of [[0.6, 0.04, 0.48], [-0.02, -0.56, -0.12]]) {
    const lie = (z: number, t: number, off: number) => lifted(b.cabin, ...across(z, t), off), t0 = van ? 0.085 : 0.09;
    once.wire(RUBBER, span(z0, z1, 5).map((z, i) => lie(z, t0 + i * 0.004, 0.012)), 0.0055, 4); once.wire(PLASTIC, [lie(zp, -0.015, 0.008), lie(lerp(zp, (z0 + z1) / 2, 0.45), 0.03, 0.022), lie((z0 + z1) / 2, t0 + 0.006, 0.024)], (t) => lerp(0.009, 0.0055, t), 5); once.add(new THREE.CylinderGeometry(0.012, 0.014, 0.02, 10), PLASTIC, at(...lie(zp, -0.015, 0.006)));
  }
  if (!wedge && !van) { const q = b.onDeck(p.screen[0] + 0.14, 0.3); half.box(PLASTIC, q.p[0], q.p[1] + 0.004, q.p[2], 0.022, 0.009, 0.014, { r: 0.003 }); }
  // ---- Aerial
  if (!wedge) { const x = p.roof[p.roof.length - 1][0] + (van ? 0.3 : 0.24), q = b.onRoof(x, 0); once.limb(PLASTIC, q, [x - 0.03, q[1] + 0.03, 0], 0.016, 0.008); once.limb(PLASTIC, [x - 0.03, q[1] + 0.028, 0], [x - 0.14, Math.min(q[1] + 0.2, CAR_SIZE[kind].h + 0.03), 0], 0.004, 0.0022); }
}

/** Pipe ends under the tail: polished outside, dark inside. */
function exhaust(k: Kit, y: number, z: number, r: number, side: Model = k.half) { const x = k.b.band.f(k.b.uz(z, true, y + 0.03), y + 0.03)[0] - 0.015, f = at(x, y, z, { ry: -Q }); side.spin(coat(SURF.chrome, 0x9aa0a8), [[r * 0.84, -0.09], [r * 0.86, 0.018], [r * 0.93, 0.024], [r, 0.018], [r * 0.98, -0.12]], 18, f, 40); side.spin(BLACK, [[0.001, -0.085], [r * 0.86, -0.085]], 12, f); }

/** A foil across the car. Points run from the middle out: distance from the middle, height, place along the car, depth of the blade. */
function wing(k: Kit, pts: [number, number, number, number][], c = PAINT, thick = 0.16) {
  const foil: Pt[] = [[0.5, 0], [0.42, 0.6], [0.15, 1], [-0.25, 0.75], [-0.5, 0.12], [-0.49, -0.1], [-0.1, -0.35], [0.35, -0.4]];
  const rows = pts.map(([z, y, x, d], i): V3[] => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nz = i ? -(b[1] - a[1]) / l : 0, ny = i ? (b[0] - a[0]) / l : 1; return foil.map(([f, t]) => { const h = t * thick * d * 0.5 - f * d * 0.1; return [x + f * d, y + ny * h, z + nz * h] as V3; }); });
  k.half.loft(rows, c, { ring: true, crease: 45, out: (p) => { let best = pts[0], m = 9; for (const q of pts) { const e = Math.hypot(q[0] - p[2], q[1] - p[1]); if (e < m) { m = e; best = q; } } return [(p[0] - best[2]) * 0.05, p[1] - best[1], p[2] - best[0]]; } });
}

/** Front and tail of each kind: what gives it its character. */
const FACES: Record<CarKind, (k: Kit) => void> = {
  coupe(k) {
    const { b, half, pane, p } = k, f = new Fitter(k), [mouth, duct, lamp] = k.nose, [panel] = k.tail, a0 = b.uAt(p.axles[0] + p.arch), a1 = b.uAt(p.axles[0] - p.arch), a2 = b.uAt(p.axles[1] + p.arch), a3 = b.uAt(p.axles[1] - p.arch);
    pocket(half, mouth, 0.1, PLASTIC, BLACK); slats(half, mouth, 4, 0.014, PLASTIC); pocket(half, duct, 0.075, PLASTIC, BLACK); slats(half, duct, 3, 0.03, PLASTIC, { from: 0.55 }); projector(half, duct.frame(0.32, 0.5, 0.02), 0.036, PIPE);
    pocket(half, lamp, 0.06, GLOSS, MIRROR); for (const a of [0.17, 0.43]) projector(half, lamp.frame(a, 0.54, 0.026), 0.027); lamp.sheet(half, 0.02, AMBER, 3, 1, { from: [0.66, 0.1], to: [0.96, 0.9] }); lamp.sheet(half, 0.012, PIPE, 7, 1, { from: [0.02, 0.05], to: [0.62, 0.16] }); lamp.sheet(pane, 0.001, CLEAR, 8, 2);
    blade(k, 0, a0, 0.026, 18, PLASTIC); blade(k, a1, a2, 0.016, 8, PLASTIC); blade(k, a3, 1, 0.004, 8, PLASTIC);
    numberPlate(k, frame(b.band, 0, 0.4, 0.018), '2719');
    // Tail: one dark panel from side to side, blocks of red behind it, only bars of them lit
    pocket(half, panel, 0.045, GLOSS, BLACK); for (let i = 0; i < 3; i++) { const a = 0.44 + i * 0.182; panel.sheet(half, 0.022, RED, 2, 1, { from: [a, 0.1], to: [a + 0.17, 0.9], ribs: 9 }); if (i) panel.sheet(half, 0.014, TAIL, 2, 1, { from: [a + 0.016, 0.42], to: [a + 0.154, 0.62], ribs: 7 }); else panel.sheet(half, 0.014, AMBER, 2, 1, { from: [a + 0.016, 0.54], to: [a + 0.154, 0.84], ribs: 7 }); }
    panel.sheet(half, 0.02, WHITE, 2, 1, { from: [0.345, 0.2], to: [0.425, 0.8], ribs: 3 }); panel.sheet(pane, 0.001, CLEAR, 9, 2); numberPlate(k, frame(b.band, 1, 0.5, 0.006), '2719');
    for (const z of [0.1, 0.22]) half.box(PLASTIC, -1.93, 0.25, z, 0.26, 0.06, 0.012, { r: 0.004 }); exhaust(k, 0.265, 0.5, 0.048); exhaust(k, 0.265, 0.39, 0.048);
    const deck = b.top(-1.96, 0.7); wing(k, [[0, 1.135, -2.0, 0.24], [0.3, 1.137, -1.995, 0.24], [0.55, 1.13, -1.98, 0.24], [0.66, 1.112, -1.965, 0.24], [0.718, 1.07, -1.95, 0.23], [0.735, 1.02, -1.935, 0.22], [0.738, deck - 0.03, -1.91, 0.24]]);
    // Breather behind the front wheel
    { const u = b.uAt(p.axles[0] - p.arch - 0.07), v = b.uAt(p.axles[0] - p.arch - 0.2); for (let i = 0; i < 3; i++) f.block(b.band, [u, v], [0.5 + i * 0.045, 0.523 + i * 0.045], 0.01, 0.005, GLOSS); }
  },
  sedan(k) {
    const { b, half, pane, p } = k, f = new Fitter(k), [grille, lamp, low] = k.nose, [cluster, recess] = k.tail, a0 = b.uAt(p.axles[0] + p.arch), a1 = b.uAt(p.axles[0] - p.arch), a2 = b.uAt(p.axles[1] + p.arch), a3 = b.uAt(p.axles[1] - p.arch), run = (u0: number, u1: number, n: number, y: number) => f.on(b.band, Array.from({ length: n + 1 }, (_, i): Pt => [lerp(u0, u1, i / n), y]));
    pocket(half, grille, 0.055, GLOSS, BLACK); slats(half, grille, 11, 0.004, coat(SURF.chrome, 0xaab0ba), { upright: true, thick: 0.006, deep: 0.03 }); slats(half, grille, 1, 0.012, BRIGHT, { thick: 0.006 }); grille.steps(half, [[-0.012, -0.001], [-0.009, -0.007], [-0.001, -0.008], [0.004, 0.002]], BRIGHT, { crease: 60 });
    pocket(half, lamp, 0.06, MIRROR, coat(SURF.chrome, 0x7d848f)); for (const a of [0.27, 0.71]) projector(half, lamp.frame(a, 0.48, 0.026), 0.052); lamp.sheet(half, 0.016, PIPE, 6, 1, { from: [0.03, 0.9], to: [0.97, 0.97] }); lamp.sheet(pane, 0.001, CLEAR, 6, 2);
    { const w = new Opening(b.band, [b.uz(0.805, false, 0.66), b.uAt(2.03, 0.66)], [0.594, 0.731], { i: [0, 1], j: [0, 1], r: 0.012 }, [6, 2], 0.66); w.steps(half, [[0, 0.002], [0.001, -0.004]], AMBER, { crease: 70 }); w.sheet(half, -0.004, AMBER, 6, 2); }
    pocket(half, low, 0.08, PLASTIC, BLACK); slats(half, low, 3, 0.014, PLASTIC); f.trim(run(0, a0, 26, 0.5), 0.04, 0.012, RUBBER); f.trim(run(0, a0, 26, 0.523), 0.008, 0.013, BRIGHT); f.trim(run(a1, a2, 12, 0.5), 0.04, 0.012, RUBBER); f.trim(run(a1, a2, 12, 0.523), 0.008, 0.013, BRIGHT); f.trim(run(a3, 1, 26, 0.5), 0.04, 0.012, RUBBER); f.trim(run(a3, 1, 26, 0.523), 0.008, 0.013, BRIGHT);
    blade(k, 0, a0, 0.012, 16, PLASTIC); numberPlate(k, frame(b.band, 0, 0.425, 0.022), '5804');
    // Tail: broad lamps in three rows of blocks
    pocket(half, cluster, 0.05, GLOSS, BLACK); cluster.sheet(half, 0.02, RED, 8, 1, { from: [0.02, 0.05], to: [0.98, 0.95] });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const a = 0.03 + i * 0.19, h = 0.08 + j * 0.295; cluster.sheet(half, 0.012, j === 2 ? (i < 2 ? PIPE : TAIL) : j === 1 ? (i > 2 ? AMBER : RED) : i % 2 ? RED : TAIL, 2, 1, { from: [a, h], to: [a + 0.176, h + 0.26] }); }
    cluster.sheet(pane, 0.001, CLEAR, 8, 2); cluster.steps(half, [[-0.007, -0.001], [-0.005, -0.004], [0.001, -0.004], [0.003, 0.002]], BRIGHT, { crease: 60 });
    pocket(half, recess, 0.02, PAINT, PAINT, 0.008); numberPlate(k, frame(b.band, 1, 0.672, -0.008), '5804'); exhaust(k, 0.245, 0.52, 0.036); f.trim(f.on(b.band, Array.from({ length: 7 }, (_, i): Pt => [b.uz(0.32 * (i / 6), true, 0.78), 0.775])), 0.016, 0.009, BRIGHT);
    // A quiet lip on the boot
    wing(k, [[0, 1.012, -2.19, 0.13], [0.4, 1.01, -2.185, 0.13], [0.66, 1.002, -2.165, 0.13], [0.76, 0.985, -2.13, 0.12]], PAINT, 0.34);
  },
  hatch(k) {
    const { b, half, pane, p } = k, f = new Fitter(k), [face, low] = k.nose, [cluster, recess] = k.tail, a0 = b.uAt(p.axles[0] + p.arch), a1 = b.uAt(p.axles[0] - p.arch), a2 = b.uAt(p.axles[1] + p.arch);
    pocket(half, face, 0.07, GLOSS, BLACK); slats(half, face, 5, 0.014, PLASTIC, { to: 0.37, thick: 0.007 }); projector(half, face.frame(0.66, 0.5, 0.008), 0.066, LAMP, 26); projector(half, face.frame(0.45, 0.5, 0.014), 0.048, PIPE, 22); face.sheet(half, 0.012, AMBER, 3, 1, { from: [0.86, 0.12], to: [0.96, 0.88] });
    face.steps(half, [[0.006, -0.0005], [0.008, -0.004], [0.012, -0.004], [0.014, 0.002]], coat(SURF.alu, 0x8b919b), { crease: 60 }); face.sheet(pane, 0.001, CLEAR, 10, 2);
    pocket(half, low, 0.09, PLASTIC, BLACK); slats(half, low, 4, 0.016, PLASTIC); blade(k, 0, a0, 0.03, 16, PLASTIC); blade(k, a1, a2, 0.02, 8, PLASTIC); numberPlate(k, frame(b.band, 0, 0.45, 0.012), '8612');
    { const q = b.uz(0.6, false, 0.35); projector(half, frame(b.band, q, 0.35, 0.002), 0.045, PIPE, 20); }
    // Bolted-on arches
    for (const a of p.axles) { const ring = (r: number, o: number): V3[] => Array.from({ length: 21 }, (_, i) => { const q = lerp(-0.16, Math.PI + 0.16, i / 20), x = a + Math.cos(q) * r, y = Math.max(b.bottom(a), p.wheel + Math.sin(q) * r); return lifted(b.band, b.uAt(x, y), Math.min(y, b.hi(b.uAt(x, y))), o); }); half.loft([ring(p.arch - 0.006, -0.03), ring(p.arch - 0.008, 0.012), ring(p.arch - 0.002, 0.018), ring(p.arch + 0.03, 0.016), ring(p.arch + 0.046, 0.007), ring(p.arch + 0.05, -0.002)], PLASTIC, { crease: 40, out: (q) => [(a - q[0]) * 0.2, (p.wheel - q[1]) * 0.2, 1] }); for (let i = 1; i < 6; i++) { const q = (i / 6) * Math.PI, x = a + Math.cos(q) * (p.arch + 0.022), y = p.wheel + Math.sin(q) * (p.arch + 0.022); half.add(new THREE.CylinderGeometry(0.006, 0.008, 0.005, 6).rotateX(Q), coat(SURF.metal, 0x7b818a), frame(b.band, b.uAt(x, y), y, 0.018)); } }
    // Scoop on the bonnet
    { const x0 = 1.2, x1 = 0.98; for (let i = 0; i < 4; i++) { const x = lerp(x0, x1, i / 3), q = b.onDeck(x, 0.22); half.box(GLOSS, q.p[0], q.p[1] + 0.001, q.p[2] + 0.06, 0.03, 0.014, 0.17, { r: 0.004, rz: 0.3 }); } }
    pocket(half, cluster, 0.05, GLOSS, BLACK); cluster.sheet(half, 0.022, RED, 5, 1, { from: [0.02, 0.04], to: [0.98, 0.96] }); cluster.sheet(half, 0.012, TAIL, 5, 1, { from: [0.06, 0.62], to: [0.94, 0.9] }); cluster.sheet(half, 0.012, AMBER, 3, 1, { from: [0.5, 0.36], to: [0.94, 0.56] }); cluster.sheet(half, 0.012, PIPE, 2, 1, { from: [0.06, 0.36], to: [0.44, 0.56] }); cluster.sheet(half, 0.012, TAIL, 5, 1, { from: [0.06, 0.1], to: [0.94, 0.3] }); cluster.sheet(pane, 0.001, CLEAR, 6, 2);
    pocket(half, recess, 0.03, PAINT, GLOSS, 0.008); numberPlate(k, frame(b.band, 1, 0.44, 0.004), '8612'); exhaust(k, 0.24, 0.42, 0.055, k.once); exhaust(k, 0.24, 0.3, 0.055, k.once);
    // Tailgate seam and roof spoiler
    f.gap(f.on(b.band, [[b.uz(0.68, true, 0.9), b.hi(b.uz(0.68, true, 0.9))], [b.uz(0.68, true, 0.88), 0.88]])); const rx = p.rearScreen[1] - 0.06, ry = b.onRoof(p.rearScreen[1] + 0.05, 0)[1]; wing(k, [[0, ry - 0.004, rx, 0.26], [0.3, ry - 0.008, rx + 0.005, 0.26], [0.46, ry - 0.02, rx + 0.02, 0.25], [0.53, ry - 0.05, rx + 0.04, 0.2]], PAINT, 0.2);
  },
  wedge(k) {
    const { b, half, pane, p } = k, [mouth, duct, bar] = k.nose, [panel, tail] = k.tail, a0 = b.uAt(p.axles[0] + p.arch), a1 = b.uAt(p.axles[0] - p.arch), a2 = b.uAt(p.axles[1] + p.arch), a3 = b.uAt(p.axles[1] - p.arch), carbon = coat(SURF.carbon, 0x15171b);
    pocket(half, mouth, 0.12, carbon, BLACK); slats(half, mouth, 2, 0.02, carbon, { deep: 0.05 }); pocket(half, duct, 0.09, carbon, BLACK); for (const a of [0.3, 0.7]) projector(half, duct.frame(a, 0.55, 0.03), 0.026);
    pocket(half, bar, 0.025, GLOSS, BLACK, 0.002); bar.sheet(half, 0.007, PIPE, 16, 1, { from: [0, 0.32], to: [0.97, 0.68] }); bar.sheet(pane, 0.001, CLEAR, 14, 1);
    blade(k, 0, a0, 0.03, 18, carbon); blade(k, a1, a2, 0.03, 10, carbon); numberPlate(k, frame(b.band, 1, 0.55, -0.004), '4410');
    pocket(half, panel, 0.09, carbon, BLACK); slats(half, panel, 6, 0.02, GLOSS, { deep: 0.03 }); pocket(half, tail, 0.03, GLOSS, BLACK, 0.002); tail.sheet(half, 0.012, RED, 14, 1, { from: [0, 0.1], to: [0.98, 0.9] }); tail.sheet(half, 0.006, TAIL, 14, 1, { from: [0, 0.36], to: [0.97, 0.64] }); tail.sheet(pane, 0.001, CLEAR, 12, 1); tail.sheet(half, 0.005, AMBER, 2, 1, { from: [0.8, 0.08], to: [0.96, 0.26] });
    blade(k, a3, 1, 0.02, 12, carbon); for (const z of [0.12, 0.34, 0.56]) half.box(carbon, -2.12, 0.29, z, 0.26, 0.07, 0.012, { r: 0.004, rz: -0.2 });
    // Air intake behind the door
    { const post = (x0: number, x1: number): Guide => (y) => b.uAt(lerp(x0, x1, (y - 0.42) / 0.34), y); const w = new Opening(b.band, [post(-0.62, -0.56), post(-0.86, -0.98)], [0.42, 0.76], { i: [0, 1], j: [0, 1], r: 0.04 }, [3, 4], 0.6); w.steps(half, [[0, 0.001], [0.002, -0.008], [0.012, -0.01], [0.02, 0.0025]], carbon, { crease: 50 }); w.sheet(half, -0.002, BLACK, 3, 3, { from: [0.05, 0.03], to: [0.95, 0.97] }); slats(half, w, 5, -0.009, carbon, { deep: 0.012, from: 0.06, to: 0.94 }); }
    // Fins on the rear corners
    for (const [x0, x1] of [[-1.98, -2.42]]) half.loft([0, 1].map((t): V3[] => { const z = 0.77, base = (x: number) => b.top(x, z) - 0.02; return [[x0, base(x0), z - 0.004 + t * 0.018], [lerp(x0, x1, 0.45), base(lerp(x0, x1, 0.45)) + 0.07, z + t * 0.018], [x1 + 0.02, base(x1) + 0.12, z + 0.012 + t * 0.016], [x1, base(x1), z + t * 0.018]]; }), carbon, { ring: true, crease: 20, out: (q) => [0, 0, q[2] > 0.777 ? 1 : -1] });
    wing(k, [[0, 0.985, -2.33, 0.2], [0.4, 0.985, -2.32, 0.2], [0.76, 0.982, -2.28, 0.2]], carbon, 0.14);
  },
  van(k) {
    const { b, half, once, pane, p } = k, f = new Fitter(k), [grille, lamp, low] = k.nose, [cluster] = k.tail, a1 = b.uAt(p.axles[0] - p.arch), a2 = b.uAt(p.axles[1] + p.arch), run = (u0: number, u1: number, n: number, y: number) => f.on(b.band, Array.from({ length: n + 1 }, (_, i): Pt => [lerp(u0, u1, i / n), y]));
    pocket(half, grille, 0.06, PLASTIC, BLACK); slats(half, grille, 5, 0.006, PLASTIC, { thick: 0.016 }); pocket(half, lamp, 0.08, GLOSS, MIRROR); projector(half, lamp.frame(0.36, 0.5, 0.02), 0.074, LAMP, 26); lamp.sheet(half, 0.03, AMBER, 3, 1, { from: [0.72, 0.1], to: [0.96, 0.9] }); lamp.sheet(pane, 0.001, CLEAR, 6, 3);
    pocket(half, low, 0.08, PLASTIC, BLACK); slats(half, low, 3, 0.016, PLASTIC); numberPlate(k, frame(b.band, 0, 0.52, 0.006), '3047'); { const q = b.uz(0.66, false, 0.4); projector(half, frame(b.band, q, 0.4, 0.002), 0.042, PIPE); }
    f.trim(run(a1, a2, 10, 0.56), 0.11, 0.014, PLASTIC); f.trim(run(b.uAt(p.axles[1] - p.arch), b.uAt(-2.02), 4, 0.56), 0.11, 0.014, PLASTIC); f.trim(run(b.uAt(p.axles[0] + p.arch), b.uAt(1.9), 2, 0.6), 0.03, 0.01, PLASTIC);
    // Pressed panels along the load space, the rail and seam of the sliding door
    for (const [x0, x1] of [[0.2, -0.68], [-0.88, -1.86]]) { f.block(b.cabin, [b.post(x0, x0), b.post(x1, x1)], [0.14, 0.82], 0.07, 0.009, ROOF, { n: [4, 4], edge: 0.016 }); for (const t of [0.3, 0.48, 0.66]) f.block({ ...b.cabin, f: (u, v) => plus(b.cabin.f(u, v), [0, 0, 1], 0.009) }, [b.post(x0 - 0.08, x0 - 0.08), b.post(x1 + 0.08, x1 + 0.08)], [t - 0.025, t + 0.025], 0.02, 0.007, ROOF, { n: [4, 1], edge: 0.012 }); }
    const side = (x: number, y0: number, y1: number) => Array.from({ length: 7 }, (_, i): Pt => [b.cabinU(x), lerp(y0, y1, i / 6)]); for (const x of [0.3, -0.78]) f.gap(f.on(b.cabin, side(x, 0, 0.96)), ROOF); f.gap(f.on(b.cabin, side(1.38, 0, 0.02)), ROOF);
    f.gap(f.on(b.cabin, Array.from({ length: 7 }, (_, i): Pt => [b.cabinU(lerp(0.3, -0.78, i / 6)), 0.96])), ROOF); f.trim(run(b.uAt(-0.8), b.uAt(-1.95), 8, 1.09), 0.034, 0.016, GLOSS); f.trim(run(b.uAt(-0.8), b.uAt(-1.95), 8, 1.09), 0.012, 0.018, coat(SURF.alu, 0x7f858f));
    // Rear doors: seam, hinges, handle, step
    f.gap([...f.on(b.band, [0.57, 0.7, 0.85, 1.0, 1.15].map((y): Pt => [1, y])), ...f.on(b.cabin, [0.02, 0.25, 0.5, 0.75, 0.97].map((t): Pt => [1, t]))], PAINT, 0.007, false, once);
    for (const y of [0.72, 1.12]) half.box(PAINT, -2.262, y, 0.86, 0.03, 0.09, 0.03, { r: 0.008 }); half.box(PAINT, b.cabin.f(1, 0.7)[0], 1.74, 0.85, 0.03, 0.09, 0.03, { r: 0.008 }); once.box(GLOSS, -2.268, 0.98, 0.11, 0.022, 0.05, 0.16, { r: 0.008 }); once.box(BRIGHT, -2.282, 0.985, 0.11, 0.014, 0.018, 0.13, { r: 0.004 }); once.box(PLASTIC, -2.31, 0.5, 0, 0.06, 0.03, 1.2, { r: 0.01 }); numberPlate(k, frame(b.band, 1, 0.74, 0.006), '3047');
    pocket(half, cluster, 0.05, GLOSS, BLACK); cluster.sheet(half, 0.02, RED, 2, 3, { from: [0.05, 0.03], to: [0.95, 0.97] }); for (const [h0, h1, c] of [[0.05, 0.28, PIPE], [0.31, 0.54, AMBER], [0.57, 0.76, TAIL], [0.79, 0.95, TAIL]] as const) cluster.sheet(half, 0.01, c, 2, 1, { from: [0.1, h0], to: [0.9, h1] }); cluster.sheet(pane, 0.001, CLEAR, 2, 3);
    // Roof rack: two rails on feet, bars across
    for (const x of [1.0, 0.15, -0.7, -1.55, -2.05]) { const q = b.onRoof(x, 0.64); half.box(PLASTIC, x, q[1] + 0.018, 0.64, 0.07, 0.05, 0.04, { r: 0.01 }); once.limb(coat(SURF.alu, 0x4a4e57), [x, q[1] + 0.052, -0.64], [x, q[1] + 0.052, 0.64], 0.013, 0.013, 8); }
    half.wire(coat(SURF.alu, 0x5b606a), [1.12, 0.5, -0.4, -1.3, -2.14].map((x): V3 => [x, b.onRoof(Math.min(x, 1.1), 0.64)[1] + 0.056, 0.64]), 0.016, 8); exhaust(k, 0.27, 0.5, 0.03, once);
  },
};

/** Racing stripes, taxi signs and the light tube: laid on every body, shown on the cars that have them. */
function extras(k: Kit) {
  const { p, b, half, once, kind } = k; if (kind === 'van') return;
  half.part = Only.Stripe; const c = coat(SURF.paint, 0xffffff, Role.Stripe);
  for (const [z0, z1] of kind === 'coupe' ? [[0.07, 0.25]] : [[0, 0.13], [0.16, 0.19]]) {
    const lay = (cols: number, rows: { p: V3; n: V3 }[][]) => { const ids = rows.map((r) => r.map((q) => half.vert(plus(q.p, q.n, 0.002), q.n, c))); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < cols; j++) { const a = ids[i][j], d = ids[i][j + 1], e = ids[i + 1][j + 1], g = ids[i + 1][j], A = rows[i][j].p, up = dot(cross(sub(rows[i][j + 1].p, A), sub(rows[i + 1][j].p, A)), rows[i][j].n) > 0; if (up) half.idx.push(a, d, e, a, e, g); else half.idx.push(a, e, d, a, g, e); } };
    const q = (s: Skin, u: number, v: number) => ({ p: s.f(u, v), n: normalAt(s, u, v) }), n = 2, zs = Array.from({ length: n + 1 }, (_, i) => lerp(z0, z1, i / n));
    const front = zs.map((z) => b.uz(z, false, 0.6)), y0 = kind === 'coupe' ? 0.48 : 0.74; lay(n, [...[...[0.482, 0.5, 0.522, 0.545, 0.576, 0.607, 0.64, 0.674, 0.7, 0.725].filter((y) => y > y0), 9].map((y) => front.map((u) => q(b.band, u, y === 9 ? b.hi(u) : Math.min(y, b.hi(u) - 0.01 + y * 0.01)))), ...[1, 2, 3, 4, 5, 6].map((t) => front.map((u) => q(b.edge, u, t / 6))), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((t) => front.map((u) => q(b.deck, u, (t / 14) * 0.945)))]);
    if (kind !== 'hatch') { const back = zs.map((z) => b.uz(z, true, 0.9)); lay(n, [...[0.04, 0.35, 0.7, 1].reverse().map((t) => back.map((u) => q(b.deck, u, t))), ...[5, 4, 3, 2, 1, 0].map((t) => back.map((u) => q(b.edge, u, t / 6)))]); }
    const at0 = (z: number, k0: number, m: number): number => { const h = curve(p.roofHalf)(k0), v = Math.min(0.97, z / h); return Math.atan2(v, (1 - v ** m) ** (1 / m)) / Q; };
    const uf = zs.map((z) => CF * at0(z, p.screen[1], p.screen[4])), ur = zs.map((z) => 1 - (1 - CR) * at0(z, p.rearScreen[1], p.rearScreen[4])), a = uf.map((u) => b.rail.f(u, 1)), e = ur.map((u) => b.rail.f(u, 1));
    lay(n, [...[0, 1, 2, 3, 4, 5].map((t) => uf.map((u) => q(b.rail, u, t / 6))), ...[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => a.map((v, i) => { const x = lerp(v[0], e[i][0], t), z = lerp(v[2], e[i][2], t), h = 0.004, o = b.onRoof(x, z); return { p: o, n: unit([(b.onRoof(x - h, z)[1] - b.onRoof(x + h, z)[1]) / (2 * h), 1, (b.onRoof(x, z - h)[1] - b.onRoof(x, z + h)[1]) / (2 * h)]) }; })), ...[5, 4, 3, 2, 1, 0].map((t) => ur.map((u) => q(b.rail, u, t / 6)))]);
  }
  half.part = once.part = Only.Taxi;
  if (kind === 'sedan') {
    const x = p.screen[1] - 0.42, y = b.onRoof(x, 0)[1]; once.box(PLASTIC, x, y + 0.012, 0, 0.2, 0.03, 0.56, { r: 0.012 }); for (const s of [-1, 1]) once.box(BRIGHT, x, y + 0.012, s * 0.24, 0.05, 0.035, 0.03);
    once.add(tube([[-0.24, 0.03, 0.04], [-0.232, 0.055, 0.058], [0.232, 0.055, 0.058], [0.24, 0.03, 0.04]], { seg: 14, square: 3.4, smooth: 1 }).rotateX(Q), coat(SURF.lens, hdr('#ffc23a', 1.5)), at(x, y + 0.082, 0), 50); for (const s of [-1, 1]) once.box(coat(SURF.satin, 0x16171b), x + s * 0.054, y + 0.082, 0, 0.004, 0.05, 0.3, { r: 0.002 });
    const x0 = p.axles[0] - p.arch - 0.06, x1 = p.axles[1] + p.arch + 0.05, n = 34, size = 0.034; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const u = b.uAt(lerp(x0, x1, i / n)), v = b.uAt(lerp(x0, x1, (i + 1) / n)), y1 = 0.6 + j * size, col = coat(SURF.satin, (i + j) % 2 ? 0x0d0e10 : 0xe9e6da), ids = [[u, y1], [v, y1], [v, y1 + size], [u, y1 + size]].map(([s, h]) => half.vert(lifted(b.band, s, h, 0.0014), normalAt(b.band, s, h), col)); half.idx.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]); }
  }
  half.part = Only.Tube; { const x0 = p.axles[0] - p.arch - 0.08, x1 = p.axles[1] + p.arch + 0.08, z = b.wide(0) - 0.13; half.wire(coat(SURF.glow, 0xffffff, Role.Tube), [0, 0.33, 0.66, 1].map((t): V3 => [lerp(x0, x1, t), b.bottom(0) - 0.012, z]), 0.009, 5); }
  half.part = once.part = Only.All;
}

function buildCar(kind: CarKind, fine: boolean): { body: Template; glass: Template } {
  const k = shellOf(kind, fine), { p, b, half } = k;
  const w = wheelOf(kind, p.wheel, fine);
  half.part = Only.Wheels; for (const [i, a] of p.axles.entries()) { const face = Math.min(...[-0.24, 0, 0.24].map((d) => b.band.f(b.uAt(a + d, p.wheel + p.arch * 0.75), p.wheel + p.arch * 0.75)[2])) - 0.012; half.stamp(w, at(a, p.wheel, face, { rz: i * 0.7 + 0.2 })); } half.part = Only.All;
  if (fine) { interior(k); fittings(k); FACES[kind](k); extras(k); }
  return finish(half, k.once, k.pane, { ground: true });
}
const templates = new Map<string, ReturnType<typeof buildCar>>();

/** Moulded lamp glass with nothing lit behind it. */
const UNLIT: Surf = [0.16, 0, 0, 1.6], RIMS = [0xb4b8c0, 0x3a3d44, 0x8a6a3c, 0xd8d8d4, 0x24262b], BRAKES = [0xa01820, 0xb8860f, 0x30343c, 0x2358a8];

/** What sets one car apart from the next of its kind. It follows from where the car stands and its colour, so it never changes. */
/** A colour no brighter than `most`: white paint under a lamp would burn out and take the shape with it. */
const calm = (c: THREE.ColorRepresentation, most: number) => { const q = new THREE.Color(c); return q.multiplyScalar(Math.min(1, most / Math.max(q.r, q.g, q.b, 0.001))); };
function character(kind: CarKind, o: CarOpts, x: number, z: number): { looks: Partial<Record<Role, Dress>>; dirt: number } {
  const paint = calm(o.paint, 0.5), hsl = { h: 0, s: 0, l: 0 }; paint.getHSL(hsl); const luck = seeded(Math.round(Math.abs(x) * 71 + Math.abs(z) * 13 + paint.getHex() % 977) + 5), on = o.lights !== false, dark = hsl.l < 0.12;
  const main: Dress = { c: paint }, black: Dress = { c: new THREE.Color(0x0c0d10) }, looks: Partial<Record<Role, Dress>> = { [Role.Paint]: main, [Role.Hood]: main, [Role.Roof]: main, [Role.Low]: main, [Role.Door]: main };
  const style = luck(), carbon: Dress = { c: new THREE.Color(0x1a1c20), s: SURF.carbon };
  if (kind === 'coupe' && o.stripe === undefined && style < 0.6) looks[Role.Hood] = carbon;
  if (kind === 'sedan') looks[Role.Low] = { c: paint.clone().multiplyScalar(0.55) };
  if (kind === 'hatch' && o.stripe === undefined) looks[Role.Roof] = dark ? { c: new THREE.Color(0x7c1419) } : black;
  // A courier's van has had a door replaced and never been polished
  if (kind === 'van') { const flat: Surf = [0.27, 0.12, 0, 0.8]; for (const r of [Role.Paint, Role.Hood, Role.Roof, Role.Low] as const) looks[r] = { c: paint, s: flat }; looks[Role.Door] = { c: style < 0.6 ? paint.clone().lerp(new THREE.Color(dark ? 0x4a4f58 : 0x2d3340), 0.55) : paint, s: flat }; }
  const rim = kind === 'van' ? 0x9b9fa6 : kind === 'wedge' ? (dark ? 0x3b3e46 : 0x1b1d22) : kind === 'hatch' ? (hsl.l > 0.6 ? 0xc9a24a : 0xd9d9d6) : kind === 'coupe' && dark ? RIMS[2] : RIMS[Math.floor(luck() * 2)];
  looks[Role.Rim] = { c: new THREE.Color(rim) }; looks[Role.Brake] = { c: new THREE.Color(BRAKES[Math.floor(luck() * BRAKES.length)]) }; looks[Role.Stripe] = { c: calm(o.stripe ?? 0, 0.36), s: [0.27, 0.05, 0, 0.35] }; looks[Role.Tube] = { c: hdr(o.under ?? 0, 2.6) };
  const lit = (c: string, k: number, off: number): Dress => (on ? { c: hdr(c, k) } : { c: new THREE.Color(off), s: UNLIT });
  looks[Role.Head] = lit('#dcebff', 3.4, 0x8a929e); looks[Role.Pipe] = lit('#cfe2ff', 1.3, 0x7c838e); looks[Role.Tail] = lit('#ff0810', 2.1, 0x7a0a10); looks[Role.Amber] = lit('#ff7a10', 0.55, 0x9a4a0c); looks[Role.Dash] = { c: on ? hdr('#ff8a3a', 0.55) : new THREE.Color(0x020203) };
  return { looks, dirt: (kind === 'van' ? 1.15 : o.taxi ? 0.7 : kind === 'wedge' ? 0.35 : 0.55) * lerp(0.75, 1.2, luck()) };
}

/** Light lying on the road, brightest close to the car and gone long before its edge. `f` says how strong it is at a place. */
function glowOn(b: Batcher, mats: Materials, base: THREE.Matrix4, x0: number, x1: number, wide: number, nx: number, nz: number, color: THREE.Color, f: (x: number, z: number) => number) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], c: number[] = [], v = new THREE.Vector3();
  const put = (i: number, j: number) => { const x = lerp(x0, x1, i / nx), z = lerp(-wide, wide, j / nz), k = i === 0 || j === 0 || i === nx || j === nz ? 0 : Math.max(0, f(x, z)); v.set(x, 0.03, z).applyMatrix4(base); pos.push(v.x, v.y, v.z); nor.push(0, 1, 0); uv.push(0.5, 0.5); c.push(color.r * k, color.g * k, color.b * k); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (const [a, d] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) put(i + a, j + d);
  const g = new THREE.BufferGeometry(); for (const [name, list, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', c, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  b.put(mats.halo, g);
}

/** Adds a car to a batch. At `ry` 0 it points towards -z. */
export function addCar(b: Batcher, mats: Materials, kind: CarKind, x: number, y: number, z: number, ry: number, o: CarOpts) {
  const { l, w } = CAR_SIZE[kind], half = l / 2, on = o.lights !== false;
  const made = (name: string, fine: boolean) => { let q = templates.get(name); if (!q) templates.set(name, (q = buildCar(kind, fine))); return q; }, t = made(kind + (o.far ? '-far' : ''), !o.far);
  const base = new THREE.Matrix4().makeRotationY(ry + Math.PI / 2).setPosition(x, y, z), { looks, dirt } = character(kind, o, x, z);
  const has = (part: Only) => part === Only.All || (part === Only.Wheels && !o.hover) || (part === Only.Hover && !!o.hover) || (part === Only.Stripe && o.stripe !== undefined) || (part === Only.Taxi && !!o.taxi) || (part === Only.Tube && !!o.under);
  const body = dress(t.body, base, looks, has, { amount: o.far ? 0 : dirt, seed: x * 3 + z }); if (DETAIL.lite && !o.far) simplify(body, 0.04);
  b.put(o.far || DETAIL.lite ? mats.model : carMaterials(mats).near, body);
  if (!o.far && !DETAIL.lite) b.put(carMaterials(mats).distant, insideOut(dress(made(kind + '-far', false).body, base, looks, has, { amount: dirt, seed: x * 3 + z })));
  if (t.glass.idx.length) b.put(paneMaterial(mats), dress(t.glass, base, looks, has, { amount: 0, seed: 0 }));
  if (o.far) return; // Nobody sees the road under the highway traffic
  if (o.under) glowOn(b, mats, base, -half - 0.7, half + 0.7, w / 2 + 0.75, 26, 14, new THREE.Color(o.under), (px, pz) => { const tyre = PLANS[kind].axles.reduce((q, a) => Math.max(q, Math.exp(-(((px - a) / 0.3) ** 2) - ((Math.abs(pz) - w / 2 + 0.12) / 0.26) ** 2)), 0); const d = Math.hypot(Math.max(0, Math.abs(px) - half + 0.35), Math.max(0, Math.abs(pz) - w / 2 + 0.3)); return 0.4 * (1 - 0.9 * tyre) * Math.exp(-d * d * 7); }); // darker round the tyres, or the car seems to float
  if (!on || o.hover) return;
  const beam = (px: number, pz: number) => { const d = px - half; return [-0.6, 0.6].reduce((s, e) => { const q = (pz - e * (1 + d * 0.12)) / (0.3 + d * 0.24); return s + Math.exp(-q * q) * smooth(0.0, 0.7, d) * Math.exp(-d * 0.8); }, 0); };
  glowOn(b, mats, base, half, half + 4.2, 2.1, 12, 14, new THREE.Color('#bcd2ff'), (px, pz) => 0.62 * beam(px, pz)); glowOn(b, mats, base, -half - 1.7, -half + 0.2, 1.35, 8, 8, new THREE.Color('#ff1418'), (px, pz) => { const d = -half - px; return 0.42 * Math.exp(-((pz / 0.8) ** 2)) * smooth(-0.2, 0.3, d) * Math.exp(-Math.max(0, d) * 1.7); });
}

/** A car that can move on its own. */
export function carModel(mats: Materials, kind: CarKind, o: CarOpts): THREE.Group {
  const b = new Batcher();
  addCar(b, mats, kind, 0, 0, 0, 0, o);
  return b.build();
}

/** Parked motorcycle: 2.1 long, 0.6 wide, 1.1 high. Points along -z before `ry`. */
export function motorbike(s: Sculpt, x: number, y: number, z: number, ry: number, paint: number, glow: string) {
  const old = s.base; s.base = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry + Math.PI / 2, 0, 'YXZ')).setPosition(x, y, z).multiply(new THREE.Matrix4().makeRotationX(0.09));
  const r = 0.33, lathe = (pts: Pt[], seg = 32) => new THREE.LatheGeometry(pts.map(([a, h]) => new THREE.Vector2(a, h)), seg).rotateX(Q);
  /** A shell along the bike: place, half height, half width, height of its middle. */
  const shell = (rings: [number, number, number, number][], square = 2.4, seg = 18) => tube(rings.map(([a, h, w, m]): Ring => [a, h, w, -m]), { seg, square, smooth: 3 }).rotateZ(-Q);
  for (const [ax, w, front] of [[0.72, 0.06, 1], [-0.7, 0.092, 0]]) {
    s.add(lathe([[0.235, -w * 0.8], [0.262, -w], [0.295, -w * 0.9], [0.32, -w * 0.5], [0.33, -0.012], [0.324, -0.006], [0.324, 0.006], [0.33, 0.012], [0.32, w * 0.5], [0.295, w * 0.9], [0.262, w], [0.235, w * 0.8]], 36), SURF.tyre, 0x17181b, { x: ax, y: r }, 50);
    s.add(lathe([[0.2, 0], [0.206, -w * 0.62], [0.236, -w * 0.84], [0.242, -w * 0.7], [0.242, w * 0.7], [0.236, w * 0.84], [0.206, w * 0.62], [0.2, 0]], 36), SURF.alu, 0x3b3f48, { x: ax, y: r }, 50); s.rod(SURF.alu, 0x3b3f48, ax, r, 0, 0.045, w * 1.5, { axis: 'z', seg: 16 });
    for (let i = 0; i < 5; i++) for (const d of [-0.11, 0.11]) { const a = (i / 5) * Math.PI * 2 + 0.3; s.limb(SURF.alu, 0x3b3f48, [ax + Math.cos(a) * 0.035, r + Math.sin(a) * 0.035, 0], [ax + Math.cos(a + d) * 0.208, r + Math.sin(a + d) * 0.208, 0], [[0, 0.014, 0.024], [1, 0.009, 0.02]], { seg: 6, smooth: 1 }); }
    for (const e of front ? [-1, 1] : [1]) { s.add(lathe([[0.1, -0.003], [0.158, -0.003], [0.158, 0.003], [0.1, 0.003], [0.1, -0.003]], 28), SURF.metal, 0xa2a8b2, { x: ax, y: r, z: e * (w + 0.014) }, 30); s.box(SURF.satin, 0xb8862e, ax - 0.1, r + 0.09, e * (w + 0.018), 0.075, 0.06, 0.045, { r: 0.012, rz: 0.7 }); }
    for (const e of [-1, 1]) s.add(new THREE.TorusGeometry(0.238, 0.004, 4, 32), SURF.glow, hdr(glow, 1.7), { x: ax, y: r, z: e * w * 0.86 });
  }
  // Fairing, tank, seat and tail are separate shells, with dark gaps between them
  s.add(shell([[0.34, 0.15, 0.15, 0.76], [0.5, 0.225, 0.18, 0.76], [0.7, 0.22, 0.175, 0.785], [0.88, 0.13, 0.12, 0.76], [0.99, 0.05, 0.06, 0.71], [1.02, 0.012, 0.02, 0.7]], 2.7, 20), SURF.paint, paint, {}, 50);
  s.add(shell([[-0.13, 0.03, 0.06, 0.86], [-0.06, 0.085, 0.115, 0.875], [0.12, 0.135, 0.158, 0.9], [0.3, 0.13, 0.155, 0.92], [0.42, 0.07, 0.1, 0.92], [0.45, 0.02, 0.04, 0.92]], 2.5, 20), SURF.paint, paint, {}, 50); s.rod(SURF.chrome, 0xa6acb8, 0.2, 1.05, 0, 0.035, 0.016, { seg: 18 });
  s.add(shell([[-0.66, 0.02, 0.08, 0.86], [-0.6, 0.042, 0.11, 0.86], [-0.42, 0.045, 0.125, 0.825], [-0.24, 0.045, 0.115, 0.81], [-0.12, 0.05, 0.085, 0.84], [-0.09, 0.02, 0.05, 0.85]], 2.6, 16), SURF.leather, 0x121316, {}, 60);
  s.add(shell([[-1.07, 0.02, 0.035, 0.935], [-0.95, 0.045, 0.07, 0.915], [-0.7, 0.07, 0.115, 0.85], [-0.5, 0.075, 0.12, 0.775], [-0.3, 0.05, 0.1, 0.735]], 2.6, 16), SURF.paint, paint, {}, 50);
  s.add(shell([[-0.32, 0.03, 0.07, 0.25], [-0.2, 0.07, 0.13, 0.26], [0.1, 0.1, 0.155, 0.29], [0.34, 0.13, 0.15, 0.38], [0.46, 0.09, 0.1, 0.45], [0.49, 0.03, 0.05, 0.47]], 2.8, 18), SURF.paint, new THREE.Color(paint).multiplyScalar(0.5), {}, 50);
  // Engine: finned block, round covers, frame
  s.box(SURF.satin, 0x24272f, 0.06, 0.55, 0, 0.42, 0.34, 0.22, { r: 0.04 }); for (let i = 0; i < 6; i++) s.box(SURF.metal, 0x5a606c, 0.13, 0.48 + i * 0.036, 0, 0.3, 0.012, 0.27, { r: 0.004 });
  for (const e of [-1, 1]) {
    s.rod(SURF.satin, 0x3a3e48, -0.08, 0.44, e * 0.12, 0.1, 0.06, { axis: 'z', seg: 22 }); s.rod(SURF.metal, 0x7d838f, -0.08, 0.44, e * 0.155, 0.07, 0.016, { axis: 'z', seg: 20 }); for (let i = 0; i < 6; i++) s.rod(SURF.metal, 0x9aa0aa, -0.08 + Math.cos(i * 1.047) * 0.085, 0.44 + Math.sin(i * 1.047) * 0.085, e * 0.153, 0.008, 0.01, { axis: 'z', seg: 6 });
    s.limb(SURF.alu, 0x6d737e, [0.46, 0.84, e * 0.1], [-0.2, 0.5, e * 0.125], [[0, 0.04, 0.022], [1, 0.05, 0.026]], { seg: 10, smooth: 1 }); s.limb(SURF.alu, 0x6d737e, [-0.7, r, e * 0.125], [-0.16, 0.42, e * 0.11], [[0, 0.03, 0.018], [0.2, 0.034, 0.02], [1, 0.055, 0.026]], { seg: 10, smooth: 1 });
    s.limb(SURF.chrome, 0xa6acb8, [0.72, r, e * 0.105], [0.45, 0.98, e * 0.105], [[0, 0.03, 0.03], [0.3, 0.03, 0.03], [0.31, 0.02, 0.02], [0.6, 0.02, 0.02], [0.61, 0.028, 0.028], [1, 0.028, 0.028]], { seg: 12, smooth: 1 });
    s.limb(SURF.rubber, 0x0b0c0e, [0.42, 0.99, e * 0.1], [0.3, 0.97, e * 0.34], [[0, 0.013, 0.013], [0.5, 0.013, 0.013], [0.52, 0.021, 0.021], [1, 0.019, 0.019]], { seg: 10, smooth: 1 }); s.limb(SURF.metal, 0x8d94a1, [0.4, 0.98, e * 0.2], [0.35, 0.965, e * 0.33], [[0, 0.007, 0.007], [1, 0.006, 0.006]], { seg: 6, smooth: 1 });
    s.limb(SURF.satin, 0x15171c, [0.6, 0.98, e * 0.13], [0.52, 1.07, e * 0.25], [[0, 0.007, 0.007], [1, 0.007, 0.007]], { seg: 6, smooth: 1 }); s.ball(SURF.satin, 0x15171c, 0.52, 1.075, e * 0.275, 0.018, 0.032, 0.05, 12); s.box(SURF.chrome, 0x6d737e, 0.502, 1.075, e * 0.275, 0.004, 0.04, 0.07, { r: 0.002 });
    s.box(SURF.glow, hdr(glow, 1.5), 0.08, 0.76, e * 0.14, 0.3, 0.01, 0.008, { rz: 0.35 }); s.limb(SURF.metal, 0x8d94a1, [-0.3, 0.4, e * 0.12], [-0.3, 0.4, e * 0.22], [[0, 0.011, 0.011], [1, 0.013, 0.013]], { seg: 8, smooth: 1 });
  }
  // Chain on the left, exhaust on the right, mudguard, screen, lamps
  for (const h of [0.37, 0.29]) s.limb(SURF.metal, 0x4a4438, [-0.7, h, -0.1], [-0.1, h + 0.11, -0.1], [[0, 0.009, 0.009], [1, 0.009, 0.009]], { seg: 6, smooth: 1 }); s.rod(SURF.metal, 0x6d6656, -0.7, r, -0.1, 0.075, 0.01, { axis: 'z', seg: 24 });
  s.limb(SURF.chrome, 0x8f8a86, [0.3, 0.4, 0.09], [-0.35, 0.3, 0.17], [[0, 0.026, 0.026], [1, 0.03, 0.03]], { seg: 12, smooth: 1 }); s.limb(SURF.alu, 0x4a4e58, [-0.35, 0.3, 0.17], [-0.93, 0.5, 0.2], [[0, 0.032, 0.032], [0.14, 0.062, 0.055], [0.9, 0.062, 0.055], [1, 0.045, 0.04]], { seg: 16, smooth: 2 }); s.rod(SURF.rubber, 0x030304, -0.925, 0.498, 0.2, 0.032, 0.03, { axis: 'x', seg: 14 });
  s.add(new THREE.TorusGeometry(0.335, 0.052, 8, 18, 2.0).rotateZ(0.75), SURF.paint, paint, { x: 0.72, y: r }, 50); s.add(new THREE.TorusGeometry(0.34, 0.06, 6, 12, 1.1).rotateZ(1.4), SURF.satin, 0x15171c, { x: -0.7, y: r }, 50);
  s.add(shell([[0.44, 0.09, 0.115, 1.0], [0.6, 0.085, 0.12, 0.975], [0.78, 0.03, 0.08, 0.91], [0.84, 0.008, 0.03, 0.885]], 2.3, 16), SURF.glass, 0x1a222e, {}, 60);
  for (const e of [-1, 1]) { s.box(SURF.satin, 0x08090b, 0.915, 0.765, e * 0.098, 0.05, 0.05, 0.085, { r: 0.014, ry: e * -0.45, rz: 0.4 }); s.box(SURF.lens, hdr('#e2ecff', 1.9), 0.934, 0.766, e * 0.106, 0.026, 0.026, 0.06, { r: 0.008, ry: e * -0.45, rz: 0.4 }); }
  s.box(SURF.lens, hdr('#ff1420', 1.8), -1.06, 0.935, 0, 0.03, 0.022, 0.08, { r: 0.008 }); s.box(SURF.satin, 0x15171c, -1.0, 0.72, 0, 0.012, 0.13, 0.15, { r: 0.004, rz: -0.3 }); s.box(SURF.satin, 0x15171c, -0.96, 0.83, 0, 0.1, 0.03, 0.05, { r: 0.008, rz: 0.6 }); s.box(SURF.glow, hdr('#ffb45e', 0.9), 0.405, 1.0, 0, 0.01, 0.035, 0.1, { rz: 0.5 });
  s.limb(SURF.metal, 0x5a606c, [-0.1, 0.3, -0.12], [-0.2, 0.0, -0.34], [[0, 0.012, 0.012], [0.92, 0.012, 0.012], [0.94, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 8, smooth: 1 });
  s.base = old; s.bake();
}
