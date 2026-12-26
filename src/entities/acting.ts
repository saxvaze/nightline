/** How people act: lips and gestures. Pure numbers, so the rules can be tested. */
export interface Mouth { jaw: number; wide: number; round: number }

const SHUT: Mouth = { jaw: 0, wide: 0, round: 0 };
/** Length of a sound, then jaw, width and roundness. */
type Sound = [len: number, jaw: number, wide: number, round: number];
const SOUNDS: Record<string, Sound> = {
  a: [1.5, 1, 0.3, 0], e: [1.2, 0.55, 0.7, 0], i: [1.2, 0.5, 0.75, 0], y: [1, 0.35, 0.7, 0], o: [1.5, 0.75, 0, 0.95], u: [1.3, 0.4, 0, 1], w: [0.9, 0.2, 0, 1],
  m: [1, 0, 0.1, 0], b: [0.9, 0, 0.1, 0], p: [0.9, 0, 0.1, 0], f: [0.8, 0.1, 0.2, 0], v: [0.8, 0.1, 0.2, 0],
  ' ': [0.5, 0.05, 0, 0], ',': [4, 0, 0, 0], '.': [4, 0, 0, 0], ':': [3, 0, 0, 0], '!': [3, 0, 0, 0], '?': [3, 0, 0, 0],
};
const OTHER: Sound = [0.75, 0.22, 0.25, 0], DIGIT: Sound = [2.2, 0.7, 0.4, 0.2];
const soundOf = (c: string): Sound => SOUNDS[c] ?? (c >= '0' && c <= '9' ? DIGIT : OTHER);
/** The voice stops a little before the words leave the screen. */
const SPOKEN = 0.84;

/** The shape of the mouth `t` seconds into a line that stays up for `secs`. */
export function mouthAt(text: string, t: number, secs: number): Mouth {
  if (!text || t < 0 || t >= secs * SPOKEN) return SHUT;
  const all = [...text.toLowerCase()].map(soundOf), total = all.reduce((s, x) => s + x[0], 0), at = (t / (secs * SPOKEN)) * total;
  // Blend what is said just before and after, as a real mouth is always on its way somewhere.
  const reach = 0.95, out = { jaw: 0, wide: 0, round: 0 };
  let from = 0, sum = 0;
  for (const [len, jaw, wide, round] of all) {
    const w = Math.max(0, Math.min(from + len, at + reach) - Math.max(from, at - reach));
    out.jaw += jaw * w; out.wide += wide * w; out.round += round * w; sum += w; from += len;
  }
  const k = Math.min(1, at / reach) * Math.min(1, (total - at) / reach) / (sum || 1);
  return { jaw: out.jaw * k, wide: out.wide * k, round: out.round * k };
}

type V3 = [number, number, number];
/** Where the hands are, in metres on a standing body, and what the head and face add. */
export interface Pose {
  left: V3;
  /** Turn of the left palm round the forearm, bend at the wrist, how far the fingers curl (index on its own). */
  twist: number; bend: number; curl: number; index: number;
  right: V3;
  /** The cup tips towards the mouth. */
  tip: number;
  nod: number; tilt: number; lean: number; brow: number; frown: number; smile: number;
}
/** Left hand in the coat pocket, right hand holding the cup in front of the chest. */
export const REST: Pose = { left: [-0.15, 0.945, -0.075], twist: 0, bend: 0, curl: 1, index: 1, right: [0.15, 1.2, -0.3], tip: 0, nod: 0, tilt: 0, lean: 0, brow: 0, frown: 0, smile: 0 };

/** One line per moment, as shares of the gesture. What a line leaves out is at rest. */
export type Act = 'wave' | 'explain' | 'count' | 'point' | 'warn' | 'sip' | 'shrug';
const OUT: V3 = [-0.3, 1.0, -0.16];
export const ACTS: Record<Act, [at: number, pose: Partial<Pose>][]> = {
  wave: [[0, {}], [0.14, { left: OUT, curl: 0.2, index: 0.2 }], [0.3, { left: [-0.36, 1.62, -0.2], twist: 0, curl: 0.05, index: 0, brow: 0.7, smile: 0.8, nod: -0.05 }],
    [0.4, { left: [-0.46, 1.6, -0.2], curl: 0.05, index: 0, brow: 0.7, smile: 1, tilt: 0.06 }], [0.5, { left: [-0.33, 1.63, -0.2], curl: 0.05, index: 0, brow: 0.7, smile: 1 }], [0.6, { left: [-0.46, 1.6, -0.2], curl: 0.05, index: 0, brow: 0.6, smile: 1, tilt: 0.06 }], [0.7, { left: [-0.34, 1.62, -0.2], curl: 0.1, index: 0, brow: 0.4, smile: 0.9 }],
    [0.88, { left: OUT, curl: 0.4, index: 0.4, smile: 0.5 }], [1, {}]],
  explain: [[0, {}], [0.1, { left: OUT, curl: 0.3, index: 0.2 }], [0.22, { left: [-0.3, 1.22, -0.36], twist: 1.5, bend: 0.2, curl: 0.25, index: 0.1, brow: 0.6, nod: 0.05 }],
    [0.36, { left: [-0.38, 1.17, -0.32], twist: 1.7, bend: 0.3, curl: 0.2, index: 0.1, tilt: 0.08, brow: 0.3 }], [0.48, { left: [-0.14, 1.25, -0.38], twist: 0.7, curl: 0.1, index: 0, frown: 0.6 }],
    [0.58, { left: [-0.42, 1.18, -0.28], twist: 0.7, curl: 0.1, index: 0, frown: 0.9, nod: 0.1 }], [0.74, { left: [-0.32, 1.2, -0.34], twist: 1.5, bend: 0.2, curl: 0.3, index: 0.2, frown: 0.5, tilt: -0.07 }], [0.9, { left: OUT, curl: 0.5, index: 0.4 }], [1, {}]],
  count: [[0, {}], [0.1, { left: OUT, curl: 0.6, index: 0.3 }], [0.24, { left: [-0.24, 1.42, -0.34], twist: 0.4, curl: 1, index: 0, brow: 0.8, nod: 0.04 }], [0.36, { left: [-0.24, 1.37, -0.38], twist: 0.4, curl: 1, index: 0, brow: 0.4, nod: 0.13 }],
    [0.48, { left: [-0.25, 1.43, -0.34], twist: 0.4, curl: 1, index: 0, brow: 0.8, nod: 0 }], [0.62, { left: [-0.24, 1.36, -0.39], twist: 0.4, curl: 1, index: 0, brow: 0.3, frown: 0.4, nod: 0.14 }], [0.78, { left: [-0.26, 1.4, -0.34], twist: 0.4, curl: 1, index: 0.1, brow: 0.5 }], [0.92, { left: OUT, curl: 0.6, index: 0.5 }], [1, {}]],
  // The cup does the pointing: that hand is on the side of the plaza.
  point: [[0, {}], [0.14, { right: [0.2, 1.24, -0.32], brow: 0.8, nod: 0.06 }], [0.34, { right: [0.28, 1.26, -0.28], frown: 0.4, tilt: -0.05 }], [0.46, { right: [0.5, 1.33, -0.24], brow: 0.4, lean: 0.03 }], [0.62, { right: [0.52, 1.35, -0.24], brow: 0.4 }], [0.72, { right: [0.49, 1.31, -0.25], nod: 0.12 }], [0.88, { right: [0.22, 1.22, -0.32] }], [1, {}]],
  warn: [[0, {}], [0.2, { brow: 1, lean: -0.04 }], [0.34, { left: OUT, curl: 0.2, index: 0.1, brow: 1, frown: 0.5, lean: 0.06 }], [0.52, { left: [-0.3, 1.36, -0.4], twist: 1.5, curl: 0, index: 0, brow: 1, frown: 0.8, lean: 0.12 }], [0.68, { left: [-0.3, 1.1, -0.42], twist: 2.5, bend: -0.5, curl: 0, index: 0, brow: 0.8, frown: 1, lean: 0.22 }], [0.86, { left: OUT, curl: 0.3, index: 0.3, brow: 0.6, frown: 1, lean: 0.12 }], [1, {}]],
  sip: [[0, {}], [0.26, { right: [0.075, 1.5, -0.235], tip: 0.2, nod: 0.04 }], [0.38, { right: [0.035, 1.555, -0.185], tip: 0.7, nod: -0.1 }], [0.6, { right: [0.035, 1.565, -0.182], tip: 0.95, nod: -0.17 }], [0.72, { right: [0.07, 1.5, -0.24], tip: 0.25, nod: 0 }], [0.86, { right: [0.13, 1.28, -0.3], smile: 0.4 }], [1, {}]],
  shrug: [[0, {}], [0.16, { left: OUT, curl: 0.3, index: 0.2, nod: 0.05 }], [0.34, { left: [-0.36, 1.2, -0.32], twist: 1.6, curl: 0.2, index: 0.1, right: [0.24, 1.26, -0.28], brow: 0.9, tilt: 0.12 }], [0.56, { left: [-0.36, 1.19, -0.32], twist: 1.6, curl: 0.2, index: 0.1, right: [0.24, 1.25, -0.28], brow: 0.6, tilt: 0.12, smile: 0.4 }], [0.8, { left: OUT, curl: 0.5, index: 0.4 }], [1, {}]],
};

/** The pose at some share of a gesture, from 0 to 1. */
export function actPose(act: Act, k: number): Pose {
  const keys = ACTS[act], i = Math.max(0, keys.findIndex(([at]) => at >= k)), b = { ...REST, ...keys[i][1] };
  if (i === 0) return b;
  const a = { ...REST, ...keys[i - 1][1] }, u = (Math.min(1, k) - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]), t = u * u * (3 - 2 * u), out = {} as Record<string, unknown>;
  if (t >= 1) return b;
  for (const n of Object.keys(REST) as (keyof Pose)[]) { const p = a[n], q = b[n]; out[n] = Array.isArray(p) ? p.map((v, j) => v + ((q as V3)[j] - v) * t) : (p as number) + ((q as number) - (p as number)) * t; }
  return out as unknown as Pose;
}
