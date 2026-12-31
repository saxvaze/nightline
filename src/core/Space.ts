/**
 * How a sound reaches the player: past what stands in between, from how far, from which side, and through what kind of
 * place. Numbers only, nothing here plays anything, so all of it can be tested. `Audio.ts` does what it says.
 */
export type SpaceId = 'street' | 'tower' | 'roof' | 'carriage' | 'tunnel' | 'track' | 'mountain' | 'hut' | 'forest' | 'hall' | 'bowl' | 'gate' | 'sea' | 'glen';

/** One wall far enough away to be heard by itself: after so many seconds, how loud beside the start of the tail, how many seconds it smears over, and its side (-1 left, 1 right). */
type Slap = readonly [at: number, gain: number, smear: number, side: number];
export interface Space {
  /** Seconds until the low notes have died away by 60 dB, and what share of that the high ones last. */
  secs: number; highs: number;
  /** Where low ends and high begins, and how much of the high ones comes back at all. */
  cut: number; air: number;
  /** Seconds until the first wall answers, and until all of them do. Bare walls answer at once, trees slowly. */
  gap: number; rise: number;
  slaps: readonly Slap[];
  /** How loud all of it is beside the sound itself, in dB. */
  wet: number;
}

export const SPACES: Record<SpaceId, Space> = {
  // Wet tarmac between two fronts 25 m apart: the shot goes to and fro
  street: { secs: 1.05, highs: 0.55, cut: 1800, air: 0.8, gap: 0.016, rise: 0.008, slaps: [[0.073, 1.1, 0.012, -0.7], [0.146, 0.7, 0.016, 0.7], [0.219, 0.42, 0.02, -0.7]], wet: -18 },
  // Raw concrete, open at the sides
  tower: { secs: 0.9, highs: 0.5, cut: 1600, air: 0.75, gap: 0.007, rise: 0.004, slaps: [[0.031, 0.8, 0.006, 0.5]], wet: -17 },
  // Nothing close, and the next towers across the drop
  roof: { secs: 0.3, highs: 0.5, cut: 1500, air: 0.6, gap: 0.012, rise: 0.01, slaps: [[0.17, 0.55, 0.03, 0.6], [0.31, 0.32, 0.045, -0.6]], wet: -23 },
  // Seats, curtains and people: over at once, but close on every side
  carriage: { secs: 0.19, highs: 0.6, cut: 1900, air: 0.8, gap: 0.002, rise: 0.001, slaps: [[0.012, 0.7, 0.003, 0], [0.041, 0.3, 0.005, 0]], wet: -15 },
  tunnel: { secs: 2.5, highs: 0.26, cut: 900, air: 0.5, gap: 0.006, rise: 0.012, slaps: [[0.024, 0.8, 0.008, -0.4], [0.05, 0.5, 0.01, 0.4]], wet: -15 },
  // On the flatcar in the open: the wind takes it
  track: { secs: 0.12, highs: 0.5, cut: 1500, air: 0.6, gap: 0.004, rise: 0.002, slaps: [], wet: -27 },
  // Snow swallows it, until the slope across the valley answers
  mountain: { secs: 0.22, highs: 0.35, cut: 1200, air: 0.4, gap: 0.01, rise: 0.01, slaps: [[0.46, 0.5, 0.07, -0.6], [0.82, 0.24, 0.11, 0.5]], wet: -24 },
  hut: { secs: 0.15, highs: 0.35, cut: 1300, air: 0.6, gap: 0.0015, rise: 0.001, slaps: [[0.009, 0.8, 0.002, 0]], wet: -15 },
  // A thousand trunks, each giving back a little, later and later
  forest: { secs: 0.85, highs: 0.3, cut: 1000, air: 0.45, gap: 0.02, rise: 0.07, slaps: [], wet: -21 },
  // Steel and concrete, 38 by 46 m and 11 m high
  hall: { secs: 2.4, highs: 0.5, cut: 1700, air: 0.7, gap: 0.02, rise: 0.02, slaps: [[0.064, 0.9, 0.008, 0.5], [0.128, 0.7, 0.012, -0.5]], wet: -16 },
  // 88 m of bare concrete under an open sky. The first two answers are for whoever stands nearer to one wall; from the middle all of them are 44 m off and come back together, then go across and back
  bowl: { secs: 1.6, highs: 0.5, cut: 1500, air: 0.6, gap: 0.11, rise: 0.14, slaps: [[0.13, 1.1, 0.01, -0.8], [0.19, 1.1, 0.012, 0.8], [0.256, 1.7, 0.016, 0], [0.4, 0.55, 0.03, 0.7], [0.512, 0.5, 0.035, -0.7]], wet: -18 },
  // The mouth behind a door: 5 by 4 m of concrete, 8 m deep
  gate: { secs: 0.7, highs: 0.5, cut: 1400, air: 0.7, gap: 0.004, rise: 0.003, slaps: [[0.029, 0.8, 0.005, -0.5], [0.047, 0.6, 0.007, 0.5]], wet: -15 },
  // Open water on both sides: it goes out and does not come back, except for the hall behind and the town across the bay, long after
  sea: { secs: 0.45, highs: 0.3, cut: 1000, air: 0.4, gap: 0.014, rise: 0.02, slaps: [[0.24, 0.42, 0.04, -0.4], [0.74, 0.3, 0.1, 0.7]], wet: -23 },
  // From a ridge over a valley: trunks close by, then the slope on the other side, and the cliff behind it long after
  glen: { secs: 1.1, highs: 0.3, cut: 1000, air: 0.45, gap: 0.018, rise: 0.05, slaps: [[0.36, 0.8, 0.05, 0.6], [0.72, 0.55, 0.09, -0.5], [1.15, 0.3, 0.14, 0.3]], wet: -19 },
};
/** Walls and a roof. */
export const ENCLOSED: ReadonlySet<SpaceId> = new Set<SpaceId>(['carriage', 'tunnel', 'hut', 'hall', 'tower', 'gate']);

export type Place = 'city' | 'skyline' | 'train' | 'mountain' | 'valley' | 'range' | 'breakwater' | 'cedar';
/** Every space a map can put the player in, so they are ready before it starts. */
export const SPACES_OF: Record<Place, readonly SpaceId[]> = { city: ['street'], skyline: ['tower', 'roof'], train: ['carriage', 'tunnel', 'track'], mountain: ['mountain', 'hut'], valley: ['forest', 'hall'], range: ['bowl', 'gate'], cedar: ['glen'], breakwater: ['sea', 'hall', 'hut'] };
/** `roofed` is under a roof; `tunnel` only means something on the train, where the carriages keep most of it out. */
export function spaceAt(map: Place, roofed: boolean, tunnel = false): SpaceId {
  if (map === 'city') return 'street';
  if (map === 'skyline') return roofed ? 'tower' : 'roof';
  if (map === 'train') return roofed ? 'carriage' : tunnel ? 'tunnel' : 'track';
  if (map === 'mountain') return roofed ? 'hut' : 'mountain';
  if (map === 'range') return roofed ? 'gate' : 'bowl';
  if (map === 'cedar') return 'glen';
  if (map === 'breakwater') return roofed ? 'hall' : 'sea';
  return roofed ? 'hall' : 'forest';
}

/** Seconds of the tail that are worth keeping. */
export const lengthOf = (s: Space) => Math.max(s.gap + s.secs, ...s.slaps.map((q) => q[0] + q[2] * 5));

/** The answer of a place to one click: noise that dies away, the highs first, and its far walls. Two different ears. All of it together has the energy of `wet`. */
export function tail(s: Space, rate: number, random: () => number = Math.random): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.ceil(lengthOf(s) * rate), ears: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(n), new Float32Array(n)];
  ears.forEach((d, i) => { decay(d, s, rate, random); for (const q of s.slaps) slap(d, q, s, rate, i ? 1 : -1, random); });
  let e = 0; for (const d of ears) e += energy(d);
  const k = Math.pow(10, s.wet / 20) / Math.sqrt(e / 2); for (const d of ears) for (let i = 0; i < n; i++) d[i] *= k;
  return ears;
}
function energy(d: Float32Array) { let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i]; return e; }
const onePole = (hz: number, rate: number) => 1 - Math.exp((-6.2832 * hz) / rate), fade = (secs: number, rate: number) => Math.pow(10, -3 / (secs * rate));
function decay(d: Float32Array, s: Space, rate: number, random: () => number) {
  const a = onePole(s.cut, rate), low = fade(s.secs, rate), high = fade(s.secs * s.highs, rate), up = 1 - Math.exp(-3 / (s.rise * rate));
  let lp = 0, l = 1, h = s.air, r = 0;
  for (let i = Math.round(s.gap * rate); i < d.length; i++) { const w = random() * 2 - 1; lp += (w - lp) * a; r += (1 - r) * up; d[i] = (lp * l + (w - lp) * h) * r; l *= low; h *= high; }
}
/** Far walls are rough, so what comes back is a soft burst and not a click. */
function slap(d: Float32Array, [at, gain, smear, side]: Slap, s: Space, rate: number, ear: number, random: () => number) {
  const a = onePole(s.cut * 1.5, rate), k = Math.exp(-1 / (smear * rate)), up = 1 - Math.exp(-8 / (smear * rate)), from = Math.round(at * rate), g = gain * (1 + side * ear * 0.7) * 1.8;
  let lp = 0, e = 1, r = 0;
  for (let i = from, end = Math.min(d.length, from + Math.round(smear * 5 * rate)); i < end; i++) { lp += (random() * 2 - 1 - lp) * a; r += (1 - r) * up; d[i] += lp * e * r * g; e *= k; }
}

/** Metres sound covers in a second, how near it counts as immediate, and the longest anything is ever late. */
export const SOUND_SPEED = 343, AT_ONCE = 12, LATEST = 0.25;
export interface Heard {
  /** Of the sound itself, 0 to 1. */
  gain: number;
  /** Highest note that gets through, in Hz. */
  cut: number;
  /** 0 in front and beside the player, 1 straight behind. */
  behind: number;
  /** Seconds it arrives late. */
  late: number;
  /** How much louder the walls answer than they would to a sound right here, in steps of 3 dB, 0 to `STEPS`. */
  walls: number;
}
export const STEPS = 4;
/** What the back of the head takes off the high notes, in dB. */
export const SHADE = -15;
/**
 * What is left of a sound `d` metres away. `front` is 1 straight ahead and -1 straight behind. `wall` is 0 in the open and
 * 1 behind something solid with no way round. `big` things (shots, explosions) take their time over long distances.
 */
export function heard(d: number, front: number, wall = 0, big = false): Heard {
  const near = 1 / (1 + d * 0.09), back = Math.max(0, Math.min(1, -front * 1.25)), w = Math.max(0, Math.min(1, wall));
  return {
    // Turned away it should sound different, not quieter: people behind are the ones that matter
    gain: near * (1 - 0.5 * w) * (1 + 0.4 * back),
    cut: Math.max(420, Math.max(900, 16000 - d * 380) * Math.pow(0.07, w)),
    behind: back,
    late: big && d > AT_ONCE ? Math.min(LATEST, (d - AT_ONCE) / SOUND_SPEED) : 0,
    // The walls hear everything about equally well, so far away or behind a corner most of a sound comes from them
    walls: Math.max(0, Math.min(STEPS, Math.round((-20 * Math.log10(near * (1 - 0.5 * w)) * 0.5) / 3))),
  };
}

interface Spot { x: number; y: number; z: number }
/**
 * How much stands between the ears and a sound: 0 when they could see each other, 1 when there is no way round either.
 * Sound bends, so a way over the top or past one side lets part of it through. At most four looks for one sound.
 */
export function wallBetween(clear: (a: Spot, b: Spot) => boolean, ear: Spot, at: Spot): number {
  if (clear(ear, at)) return 0;
  const dx = at.x - ear.x, dz = at.z - ear.z, k = 1.8 / Math.max(0.01, Math.hypot(dx, dz)); let shut = 0.4;
  for (const [x, y, z] of [[0, 2.2, 0], [-dz * k, 0, dx * k], [dz * k, 0, -dx * k]]) if (!clear(ear, { x: at.x + x, y: at.y + y, z: at.z + z })) shut += 0.2;
  return shut;
}
