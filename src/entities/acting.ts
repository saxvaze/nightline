/** How people act: lips, hands and gestures. Pure numbers, so the rules can be tested. */
export interface Mouth { jaw: number; wide: number; round: number; /** Lips pressed together, as for m, b and p. */ press: number }

const SHUT: Mouth = { jaw: 0, wide: 0, round: 0, press: 0 };
/** Length of a sound, then jaw, width, roundness and pressed lips. */
type Sound = [len: number, jaw: number, wide: number, round: number, press?: number];
const SOUNDS: Record<string, Sound> = {
  a: [1.5, 1, 0.3, 0], e: [1.2, 0.55, 0.7, 0], i: [1.2, 0.5, 0.75, 0], y: [1, 0.35, 0.7, 0], o: [1.5, 0.75, 0, 0.95], u: [1.3, 0.4, 0, 1], w: [0.9, 0.2, 0, 1],
  m: [1, 0, 0.1, 0, 1], b: [0.9, 0, 0.1, 0, 1], p: [0.9, 0, 0.1, 0, 1], f: [0.8, 0.1, 0.2, 0], v: [0.8, 0.1, 0.2, 0],
  ' ': [0.5, 0.05, 0, 0], ',': [4, 0, 0, 0], '.': [4, 0, 0, 0], ':': [3, 0, 0, 0], '!': [3, 0, 0, 0], '?': [3, 0, 0, 0],
};
const OTHER: Sound = [0.75, 0.22, 0.25, 0], DIGIT: Sound = [2.2, 0.7, 0.4, 0.2];
const soundOf = (c: string): Sound => SOUNDS[c] ?? (c >= '0' && c <= '9' ? DIGIT : OTHER);
/** The voice stops a little before the words leave the screen. */
const SPOKEN = 0.84;

/** How far into the sounds of a line a recording is after `t` seconds: straight through each word, and over what stands between two words in the pause. */
function heardBy(text: string, said: readonly (readonly [number, number])[], t: number): number {
  const long = (s: string) => [...s.toLowerCase()].reduce((n, c) => n + soundOf(c)[0], 0);
  let was = 0, then = 0, i = 0;
  for (const m of text.matchAll(/\S+/g)) {
    const [, open, core] = /^([^\p{L}\p{N}]*)(.*?)[^\p{L}\p{N}]*$/u.exec(m[0])!, [from, to] = said[i++] ?? [then, then], start = long(text.slice(0, m.index) + open), end = start + long(core);
    if (t < from) return was + ((start - was) * (t - then)) / (from - then);
    if (t < to) return start + ((end - start) * (t - from)) / (to - from);
    was = end; then = to;
  }
  return Infinity;
}

/** The shape of the mouth `t` seconds into a line that stays up for `secs`. With `said`, the times of its words in a recording, the lips follow that. */
export function mouthAt(text: string, t: number, secs: number, said?: readonly (readonly [number, number])[]): Mouth {
  if (!text || t < 0 || (!said && t >= secs * SPOKEN)) return SHUT;
  const all = [...text.toLowerCase()].map(soundOf), total = all.reduce((s, x) => s + x[0], 0), at = said ? heardBy(text, said, t) : (t / (secs * SPOKEN)) * total;
  if (at >= total) return SHUT;
  // Blend what is said just before and after, as a real mouth is always on its way somewhere.
  const reach = 0.95, out = { jaw: 0, wide: 0, round: 0, press: 0 };
  let from = 0, sum = 0;
  for (const [len, jaw, wide, round, press = 0] of all) {
    const w = Math.max(0, Math.min(from + len, at + reach) - Math.max(from, at - reach));
    out.jaw += jaw * w; out.wide += wide * w; out.round += round * w; out.press += press * w; sum += w; from += len;
  }
  const k = Math.min(1, at / reach) * Math.min(1, (total - at) / reach) / (sum || 1);
  return { jaw: out.jaw * k, wide: out.wide * k, round: out.round * k, press: out.press * k };
}

type V3 = [number, number, number];

// ---- Hands -----------------------------------------------------------------
/** Thumb: its three turns, then two joints. Then four fingers from first to little: how far it is spread, and three joints. All in radians. */
export type Fingers = number[];
type Finger = [spread: number, root: number, middle: number, tip: number];
const hand = (thumb: [number, number, number, number, number], first: Finger, middle: Finger, ring: Finger, little: Finger): Fingers => [...thumb, ...first, ...middle, ...ring, ...little];
/** No two fingers are ever bent alike: they close a little more towards the small one, as in a real hand. */
export const HANDS = {
  /** Hanging, doing nothing. */
  relax: hand([0.5, -0.4, 0.95, 0.16, 0.24], [0.05, 0.3, 0.46, 0.24], [0.02, 0.42, 0.52, 0.28], [-0.03, 0.5, 0.56, 0.3], [-0.09, 0.52, 0.5, 0.28]),
  /** Spread, for a greeting. */
  open: hand([0.86, -0.22, 0.95, 0.04, 0.02], [0.13, 0.06, 0.12, 0.06], [0.03, 0.04, 0.14, 0.08], [-0.08, 0.08, 0.16, 0.09], [-0.22, 0.14, 0.18, 0.1]),
  /** Holding out an argument. */
  offer: hand([0.74, -0.3, 0.95, 0.1, 0.12], [0.09, 0.1, 0.22, 0.12], [0.02, 0.22, 0.32, 0.16], [-0.05, 0.32, 0.36, 0.18], [-0.15, 0.34, 0.34, 0.18]),
  /** Closed a little, under something round. */
  cradle: hand([0.8, -0.2, 0.95, 0.2, 0.2], [0.06, 0.28, 0.34, 0.2], [0.02, 0.3, 0.36, 0.2], [-0.03, 0.32, 0.36, 0.2], [-0.08, 0.34, 0.36, 0.2]),
  /** Flat, to cut something off or to press it down. */
  flat: hand([0.6, -0.26, 0.92, 0.06, 0.06], [0.05, 0.02, 0.1, 0.05], [0.01, 0.04, 0.12, 0.06], [-0.03, 0.06, 0.13, 0.06], [-0.09, 0.1, 0.14, 0.08]),
  one: hand([0.42, -0.72, 1.0, 0.62, 0.55], [0.04, 0.08, 0.14, 0.08], [0, 1.18, 1.5, 0.8], [-0.02, 1.28, 1.52, 0.82], [-0.04, 1.3, 1.45, 0.8]),
  two: hand([0.36, -0.8, 1.0, 0.7, 0.6], [0.16, 0.06, 0.12, 0.07], [-0.08, 0.08, 0.14, 0.08], [-0.02, 1.26, 1.5, 0.82], [-0.04, 1.26, 1.42, 0.8]),
  /** Something small held between thumb and first finger. */
  pinch: hand([0.52, -0.66, 1.0, 0.3, 0.42], [0.03, 0.82, 0.72, 0.34], [0, 0.66, 0.7, 0.34], [-0.04, 0.58, 0.6, 0.3], [-0.1, 0.46, 0.5, 0.26]),
  loose: hand([0.44, -0.56, 0.98, 0.4, 0.4], [0.03, 0.72, 0.9, 0.46], [0.01, 0.84, 0.98, 0.5], [-0.02, 0.9, 1.0, 0.5], [-0.06, 0.88, 0.94, 0.48]),
} satisfies Record<string, Fingers>;
export type Hand = keyof typeof HANDS;

// ---- Gestures --------------------------------------------------------------
/** Where the hands are, in metres on a standing body that faces -z, and what the rest of the body and the face add. Angles in radians. */
export interface Pose {
  /** The left wrist, how far its elbow swings out, and the hand from the forearm: `turn` 0 is thumb up, above it the palm turns up; `bend` towards the palm; `side` towards the little finger. */
  left: V3; out: number; turn: number; bend: number; side: number;
  fingers: Fingers;
  /** The middle of the cup in the right hand, the swing of that elbow, how far the cup tips towards the mouth, and which way the hand comes from. */
  right: V3; outR: number; tip: number; yaw: number;
  /** First finger of the cup hand comes off the cup, to point with it. */
  finger: number;
  nod: number; tilt: number; lean: number;
  /** Shoulders lifted. */
  shrug: number;
  /** Both brows up; one brow up; inner ends up; drawn together. */
  brow: number; quirk: number; worry: number; frown: number;
  smile: number;
  /** Lower lids and cheeks pushed up; eyes wide open. */
  squint: number; wide: number;
}
/** Left arm hanging beside the coat, the cup held in front of the belly. */
export const REST: Pose = { left: [-0.262, 0.872, -0.045], out: 0.12, turn: -0.3, bend: 0.12, side: 0.04, fingers: HANDS.relax, right: [0.108, 1.13, -0.29], outR: 0.14, tip: 0, yaw: 0.22, finger: 0, nod: 0, tilt: 0, lean: 0, shrug: 0, brow: 0, quirk: 0, worry: 0, frown: 0, smile: 0, squint: 0, wide: 0 };

export type Act = 'wave' | 'explain' | 'count' | 'point' | 'warn' | 'sip' | 'shrug' | 'warm' | 'watch';
type Key = Partial<Omit<Pose, 'fingers'>> & { hand?: Hand };
/** On its way up or down beside the coat. */
const RISE: Key = { left: [-0.292, 0.985, -0.17], out: 0.14, turn: -0.1, bend: 0.1, hand: 'relax' };
/**
 * One line per moment, as shares of the gesture. What a line leaves out is at rest. A gesture starts with a small move the
 * other way, has one or two strokes that fall on the words that matter, holds, and settles.
 */
export const ACTS: Record<Act, [at: number, pose: Key][]> = {
  // "There you are": the forearm swings from the elbow and the hand trails behind it
  wave: [[0, {}], [0.08, { left: [-0.268, 0.868, -0.03], hand: 'relax', brow: 0.4 }], [0.2, { left: [-0.315, 1.16, -0.25], turn: -0.5, hand: 'offer', brow: 0.8, smile: 0.5, nod: -0.06 }],
    [0.31, { left: [-0.315, 1.475, -0.2], out: 0.2, turn: -1.2, bend: -0.12, side: 0.12, hand: 'open', brow: 0.8, smile: 0.9, nod: -0.05, tilt: 0.05, squint: 0.4 }],
    [0.4, { left: [-0.385, 1.45, -0.19], out: 0.2, turn: -1.2, bend: -0.12, side: -0.12, hand: 'open', brow: 0.6, smile: 1, tilt: 0.07, squint: 0.5 }], [0.49, { left: [-0.31, 1.475, -0.2], out: 0.2, turn: -1.2, bend: -0.12, side: 0.14, hand: 'open', brow: 0.5, smile: 1, tilt: 0.05, squint: 0.5 }],
    [0.58, { left: [-0.375, 1.45, -0.19], out: 0.2, turn: -1.2, bend: -0.1, side: -0.08, hand: 'open', brow: 0.4, smile: 1, tilt: 0.04, squint: 0.5 }], [0.7, { left: [-0.33, 1.38, -0.24], out: 0.16, turn: -0.9, hand: 'offer', brow: 0.2, smile: 0.8, nod: 0.06, squint: 0.4 }],
    [0.86, { ...RISE, smile: 0.5, squint: 0.2 }], [1, {}]],
  // "Orison cuts the power" is a flat hand that cuts; "they told the news it is empty" an open one that asks to be believed
  explain: [[0, {}], [0.07, { left: [-0.268, 0.88, -0.03], brow: 0.3 }], [0.17, { left: [-0.27, 1.165, -0.31], out: 0.12, turn: 0.75, hand: 'offer', brow: 0.5, nod: 0.03 }], [0.27, { left: [-0.255, 1.175, -0.325], out: 0.14, turn: 0.95, hand: 'offer', brow: 0.35, nod: 0.05 }],
    [0.35, { left: [-0.165, 1.235, -0.335], out: 0.3, turn: -0.95, hand: 'flat', frown: 0.35, nod: 0.02 }], [0.43, { left: [-0.36, 1.175, -0.295], out: 0.16, turn: -1.15, side: 0.12, hand: 'flat', frown: 0.6, nod: 0.11 }], [0.53, { left: [-0.355, 1.17, -0.29], out: 0.16, turn: -1.05, side: 0.08, hand: 'flat', frown: 0.45, nod: 0.05 }],
    [0.66, { left: [-0.325, 1.2, -0.3], out: 0.12, turn: 0.95, bend: 0.05, hand: 'offer', quirk: 0.8, tilt: -0.09, shrug: 0.4, smile: 0.12 }], [0.8, { left: [-0.33, 1.185, -0.295], out: 0.12, turn: 0.85, bend: 0.1, hand: 'offer', quirk: 0.6, tilt: -0.1, shrug: 0.2, smile: 0.1 }],
    [0.91, { ...RISE, tilt: -0.03 }], [1, {}]],
  // One: pull it. Two: get on the train.
  count: [[0, {}], [0.06, { left: [-0.267, 0.88, -0.03] }], [0.15, { left: [-0.285, 1.13, -0.29], turn: 0.1, hand: 'loose', brow: 0.3 }], [0.23, { left: [-0.292, 1.415, -0.23], out: 0.2, turn: -0.35, bend: -0.1, hand: 'one', brow: 0.7, nod: -0.02 }], [0.29, { left: [-0.288, 1.38, -0.255], out: 0.2, turn: -0.35, bend: 0.05, hand: 'one', brow: 0.45, nod: 0.11 }],
    [0.39, { left: [-0.295, 1.405, -0.24], out: 0.2, turn: -0.4, bend: -0.05, hand: 'one', brow: 0.4, nod: 0.02 }], [0.47, { left: [-0.292, 1.425, -0.23], out: 0.2, turn: -0.45, bend: -0.12, hand: 'two', brow: 0.7, nod: -0.02, tilt: 0.04 }], [0.54, { left: [-0.288, 1.385, -0.255], out: 0.2, turn: -0.45, bend: 0.05, hand: 'two', brow: 0.4, nod: 0.12, tilt: 0.04 }],
    [0.66, { left: [-0.298, 1.4, -0.24], out: 0.2, turn: -0.4, hand: 'two', brow: 0.3, nod: 0.02 }], [0.77, { left: [-0.3, 1.14, -0.3], turn: 0.5, hand: 'offer', frown: 0.25, squint: 0.3, nod: 0.09 }], [0.9, { ...RISE }], [1, {}]],
  // Eleven thousand people: an open hand, wide. The kiosk: the cup and the finger on it point there
  point: [[0, {}], [0.06, { left: [-0.268, 0.88, -0.03], brow: 0.2 }], [0.16, { left: [-0.325, 1.14, -0.29], turn: 0.75, hand: 'offer', worry: 0.6, brow: 0.4 }], [0.26, { left: [-0.385, 1.11, -0.255], out: 0.16, turn: 0.9, side: 0.1, hand: 'open', worry: 0.8, brow: 0.3, nod: 0.08 }], [0.36, { left: [-0.35, 1.08, -0.255], turn: 0.7, hand: 'offer', worry: 0.6, nod: 0.03 }],
    [0.46, { ...RISE, right: [0.17, 1.19, -0.3], yaw: 0.3, finger: 0.4, brow: 0.3 }], [0.57, { right: [0.4, 1.27, -0.26], outR: 0.3, yaw: -0.25, finger: 1, brow: 0.5, lean: 0.02 }], [0.68, { right: [0.415, 1.285, -0.25], outR: 0.3, yaw: -0.3, finger: 1, brow: 0.4 }], [0.77, { right: [0.38, 1.25, -0.26], outR: 0.26, yaw: -0.2, finger: 0.9, nod: 0.1 }], [0.9, { right: [0.19, 1.15, -0.3], yaw: 0.35, finger: 0.2 }], [1, {}]],
  // The eyes go first, then the head; the hand presses everybody down
  warn: [[0, {}], [0.14, { brow: 0.3, wide: 0.7, lean: -0.02 }], [0.28, { left: [-0.27, 0.93, -0.12], turn: -0.2, brow: 0.9, wide: 1, lean: -0.05, worry: 0.4, shrug: 0.3 }], [0.42, { left: [-0.27, 1.27, -0.32], out: 0.24, turn: -1.05, bend: -0.45, hand: 'open', brow: 0.7, wide: 1, frown: 0.4, lean: 0.03, shrug: 0.4 }],
    [0.56, { left: [-0.275, 1.05, -0.36], out: 0.2, turn: -1.25, bend: -0.5, hand: 'flat', brow: 0.4, wide: 0.7, frown: 0.9, lean: 0.17, nod: 0.05, shrug: 0.3 }], [0.68, { left: [-0.275, 1.1, -0.355], out: 0.2, turn: -1.2, bend: -0.45, hand: 'flat', frown: 0.9, wide: 0.7, lean: 0.17, shrug: 0.3 }], [0.78, { left: [-0.275, 1.03, -0.35], out: 0.2, turn: -1.2, bend: -0.45, hand: 'flat', frown: 1, wide: 0.6, lean: 0.2, nod: 0.04, shrug: 0.3 }],
    [0.92, { ...RISE, frown: 0.7, lean: 0.12, wide: 0.4 }], [1, {}]],
  sip: [[0, {}], [0.08, { right: [0.108, 1.125, -0.295], nod: 0.08 }], [0.28, { right: [0.045, 1.43, -0.255], outR: 0.8, yaw: 0.85, tip: 0.12, nod: 0.05 }], [0.38, { right: [0.02, 1.525, -0.19], outR: 0.95, yaw: 0.86, tip: 0.42, nod: 0.03, squint: 0.2 }], [0.47, { right: [0.008, 1.543, -0.177], outR: 1.15, yaw: 0.92, tip: 0.72, nod: -0.06, squint: 0.5 }], [0.62, { right: [0.008, 1.55, -0.173], outR: 1.15, yaw: 0.92, tip: 0.86, nod: -0.11, squint: 0.6 }],
    [0.72, { right: [0.03, 1.48, -0.24], outR: 0.8, yaw: 0.85, tip: 0.3, nod: 0.02, squint: 0.2 }], [0.86, { right: [0.1, 1.17, -0.295], nod: 0.02, smile: 0.35, squint: 0.15 }], [1, {}]],
  shrug: [[0, {}], [0.09, { left: [-0.268, 0.88, -0.03], nod: 0.05 }], [0.24, { left: [-0.32, 1.175, -0.28], turn: 0.7, hand: 'offer', brow: 0.5, shrug: 0.4 }], [0.38, { left: [-0.35, 1.205, -0.275], turn: 1.1, bend: -0.05, hand: 'open', right: [0.15, 1.15, -0.285], shrug: 1, brow: 0.8, worry: 0.4, tilt: 0.1 }], [0.56, { left: [-0.35, 1.195, -0.275], turn: 1.1, hand: 'open', right: [0.145, 1.145, -0.285], shrug: 0.8, brow: 0.6, worry: 0.4, tilt: 0.11, smile: 0.15 }],
    [0.74, { left: [-0.325, 1.135, -0.27], turn: 0.7, hand: 'offer', shrug: 0.1, tilt: 0.05, brow: 0.2 }], [0.88, { ...RISE }], [1, {}]],
  // The left hand goes under the cup and stays there for a while: it is cold out here
  warm: [[0, {}], [0.07, { ...RISE }], [0.13, { left: [-0.16, 1.03, -0.315], out: 0.3, turn: 0.9, hand: 'offer', nod: 0.08 }], [0.18, { left: [0, 1.1, -0.312], out: 0.42, turn: 1.25, side: -0.1, hand: 'cradle', nod: 0.1, smile: 0.12 }],
    [0.5, { left: [0, 1.11, -0.312], out: 0.42, turn: 1.25, side: -0.1, hand: 'cradle', right: [0.108, 1.14, -0.29], shrug: 0.25, smile: 0.15, squint: 0.2 }], [0.82, { left: [0, 1.1, -0.312], out: 0.42, turn: 1.25, side: -0.1, hand: 'cradle', smile: 0.1 }], [0.88, { left: [-0.16, 1.03, -0.315], out: 0.3, turn: 0.9, hand: 'offer' }], [0.94, { ...RISE }], [1, {}]],
  // The time on the left wrist
  watch: [[0, {}], [0.12, { ...RISE }], [0.26, { left: [-0.15, 1.27, -0.31], out: 0.5, turn: -1.15, hand: 'loose', nod: 0.02, lean: 0.03 }], [0.34, { left: [-0.115, 1.3, -0.31], out: 0.52, turn: -1.3, hand: 'loose', nod: 0.03, frown: 0.3, lean: 0.04 }], [0.62, { left: [-0.115, 1.3, -0.31], out: 0.52, turn: -1.3, hand: 'loose', nod: 0.03, frown: 0.45, lean: 0.04, squint: 0.3 }],
    [0.74, { left: [-0.17, 1.13, -0.31], out: 0.34, turn: -0.8, hand: 'loose', brow: 0.3 }], [0.88, { ...RISE }], [1, {}]],
};

const NAMES = Object.keys(REST) as (keyof Pose)[];
/** A pose as one row of numbers, so everything moves by the same rule. */
const flat = (p: Pose): number[] => NAMES.flatMap((n) => p[n]);
const WIDE = NAMES.map((n) => (Array.isArray(REST[n]) ? (REST[n] as number[]).length : 0));
const unflat = (v: ArrayLike<number>): Pose => { let i = 0; return Object.fromEntries(NAMES.map((n, k) => [n, WIDE[k] ? Array.from({ length: WIDE[k] }, () => v[i++]) : v[i++]])) as unknown as Pose; };
export const full = ({ hand: shape, ...rest }: Key): Pose => ({ ...REST, ...rest, fingers: shape ? HANDS[shape] : rest.left ? HANDS.relax : REST.fingers });

interface Track { at: number[]; rows: number[][]; slope: number[][] }
const tracks = {} as Record<Act, Track>;
/** Curves through the moments of a gesture: they flow through a moment on the way, stop where a movement turns, and never swing past one. */
function track(act: Act): Track {
  if (tracks[act]) return tracks[act];
  const at = ACTS[act].map(([t]) => t), rows = ACTS[act].map(([, p]) => flat(full(p))), n = at.length;
  const slope = rows.map((row, i) => row.map((v, c) => {
    if (i === 0 || i === n - 1) return 0;
    const h0 = at[i] - at[i - 1], h1 = at[i + 1] - at[i], a = (v - rows[i - 1][c]) / h0, b = (rows[i + 1][c] - v) / h1; if (a * b <= 0) return 0;
    const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; return (w0 + w1) / (w0 / a + w1 / b);
  }));
  return (tracks[act] = { at, rows, slope });
}

/** The pose at some share of a gesture, from 0 to 1. */
export function actPose(act: Act, k: number): Pose {
  const { at, rows, slope } = track(act), n = at.length; if (k <= 0) return unflat(rows[0]); if (k >= 1) return unflat(rows[n - 1]);
  let i = 1; while (at[i] < k) i++;
  const h = at[i] - at[i - 1], u = (k - at[i - 1]) / h, v = 1 - u, a = rows[i - 1], b = rows[i], p = slope[i - 1], q = slope[i];
  return unflat(a.map((x, c) => x * (1 + 2 * u) * v * v + b[c] * u * u * (3 - 2 * u) + h * (p[c] * u * v * v - q[c] * u * u * v)));
}

/** Something between two poses. A hand that goes far up or down does so in a bow in front of the body, or the elbow would have to go behind the back. */
export function mix(a: Pose, b: Pose, k: number): Pose { const q = flat(b), o = unflat(flat(a).map((v, i) => v + (q[i] - v) * k)); o.left[2] -= Math.abs(a.left[1] - b.left[1]) * 0.9 * k * (1 - k); if (a.right[1] > b.right[1] + 0.1) { o.yaw = a.yaw + (b.yaw - a.yaw) * k * k; o.outR = a.outR + (b.outR - a.outR) * k * k; } return o; } // The elbow comes down after the cup, or the wrist would bend too far

/** How fast each part follows: the wrist leads, the hand trails a little, the fingers come last. That is what makes a gesture flow. */
const PACE: Partial<Record<keyof Pose, number>> = { left: 17, right: 17, out: 12, outR: 12, turn: 12, bend: 10, side: 9, fingers: 10, finger: 10, lean: 7, shrug: 9, tip: 15, yaw: 14, brow: 14, quirk: 12, frown: 11, worry: 9, smile: 7, squint: 8, wide: 16 };
/** Moves `p` towards `goal`. `sure` holds a pose still for a picture or a test. */
export function follow(p: Pose, goal: Pose, dt: number, sure = false) {
  for (const n of NAMES) {
    const k = sure ? 1 : 1 - Math.exp(-(PACE[n] ?? 11) * dt), g = goal[n]; if (Array.isArray(g)) { const a = p[n] as number[]; for (let i = 0; i < a.length; i++) a[i] += (g[i] - a[i]) * k; } else (p as unknown as Record<string, number>)[n] += (g - (p[n] as number)) * k;
  }
}
