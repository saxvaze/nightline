import type { WeaponId } from '../core/Save';
import type { Clip } from '../sounds/reload';

/** Position, then turn: x, y, z, rx, ry, rz. */
type Six = [number, number, number, number, number, number];
type Three = [number, number, number];
type Key<T> = [at: number, ...value: T extends number[] ? T : [T]];
/** Shapes of the left hand: on the gun, moving, round a magazine, on the slide or bolt. */
export type Fingers = 'hold' | 'open' | 'mag' | 'rack';
/** A recording, or one of the three sounds made in code. */
export type ReloadSound = Clip | 'reload0' | 'reload1' | 'reload2';

interface Reload {
  /** Where the left hand is when it is not busy, in the gun's own space. */
  rest: Three;
  /** How the whole gun is held up and turned, added to its normal pose. */
  gun: Key<Six>[];
  hand: Key<Six>[];
  slide: Key<number>[];
  /** What the fingers do. Between two moments they change from one shape into the next. */
  fingers: [at: number, shape: Fingers][];
  /** The hand holds the magazine during these spans; `grab` is where the hand is when the magazine is home. */
  holds: [from: number, to: number][]; grab: Three;
  /** Where the hand is when it takes hold of the slide or bolt. */
  rack: Three;
  /** The old magazine falls out by itself from here. Without it, the hand pulls it out. */
  drop?: number;
  /** The magazine is out of sight between these. */
  gone: [number, number];
  /** When each sound starts. A recording begins before its loudest click, which has to fall when the part goes home (`hit` in `CLIPS`). */
  sounds: [number, ReloadSound][];
  /** Fed from a box of belt: how far the lid over the feed is open, and between which moments no belt lies in it. */
  cover?: Key<number>[]; bare?: [number, number];
}

/** One line per moment, as shares of the reload time. Rest positions repeat at 0 and 1 so nothing jumps. */
const LIGHT: Record<'pistol' | 'smg' | 'rifle' | 'shotgun', Reload> = {
  pistol: {
    rest: [-0.022, -0.078, -0.002], grab: [-0.004, -0.128, 0.026], rack: [-0.03, 0.05, 0],
    fingers: [[0, 'hold'], [0.1, 'open'], [0.26, 'open'], [0.3, 'mag'], [0.55, 'mag'], [0.61, 'open'], [0.68, 'rack'], [0.8, 'rack'], [0.86, 'open'], [1, 'hold']],
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.14, -0.045, 0.05, 0.03, 0.42, 0.3, -0.42], [0.46, -0.05, 0.055, 0.03, 0.46, 0.34, -0.5], [0.555, -0.05, 0.08, 0.025, 0.56, 0.32, -0.46], [0.64, -0.045, 0.02, -0.05, 0.16, 0.16, 0.1], [0.77, -0.04, 0.012, -0.05, 0.12, 0.14, 0.16], [0.83, -0.035, 0.016, -0.09, 0.02, 0.1, 0.1], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, -0.022, -0.078, -0.002, 0, 0, 0], [0.12, -0.07, -0.16, 0.02, 0.2, 0.1, 0.3], [0.27, -0.16, -0.42, 0.12, 0.5, 0.2, 0.4], [0.33, -0.16, -0.42, 0.12, 0.5, 0.2, 0.3], [0.47, -0.02, -0.2, 0.04, 0.1, 0, 0.05], [0.55, -0.004, -0.128, 0.026, 0, 0, 0], [0.6, -0.03, -0.12, 0.03, 0.1, 0.1, 0.2], [0.7, -0.03, 0.05, 0.0, 0, 0, 0], [0.78, -0.03, 0.05, 0.036, 0, 0, 0], [0.84, -0.045, 0.045, 0.05, 0, 0, 0], [1, -0.022, -0.078, -0.002, 0, 0, 0]],
    slide: [[0, 0], [0.7, 0], [0.78, 0.036], [0.8, 0.036], [0.825, 0], [1, 0]],
    holds: [[0.27, 0.55]], drop: 0.09, gone: [0.24, 0.3], sounds: [[0.08, 'pistol-out'], [0.436, 'pistol-in'], [0.698, 'pistol-slide']],
  },
  smg: {
    rest: [-0.005, -0.064, -0.236], grab: [-0.006, -0.105, -0.128], rack: [-0.066, 0.03, -0.15],
    fingers: [[0, 'hold'], [0.05, 'open'], [0.12, 'mag'], [0.56, 'mag'], [0.62, 'open'], [0.69, 'rack'], [0.8, 'rack'], [0.87, 'open'], [1, 'hold']],
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.05, 0.045, 0.02, 0.26, 0.26, -0.4], [0.24, -0.05, 0.02, 0.02, 0.2, 0.28, -0.46], [0.46, -0.05, 0.05, 0.02, 0.3, 0.3, -0.46], [0.56, -0.05, 0.075, 0.015, 0.38, 0.28, -0.42], [0.66, -0.045, 0.02, -0.03, 0.12, 0.2, 0.18], [0.78, -0.04, 0.02, -0.01, 0.1, 0.2, 0.24], [0.84, -0.035, 0.02, -0.05, 0.03, 0.14, 0.16], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, -0.005, -0.064, -0.236, 0, 0, 0], [0.13, -0.006, -0.105, -0.128, 0, 0, 0], [0.17, -0.006, -0.112, -0.126, 0, 0, 0], [0.3, -0.18, -0.44, 0.02, 0.4, 0.2, 0.5], [0.36, -0.18, -0.44, 0.02, 0.4, 0.2, 0.4], [0.48, -0.02, -0.19, -0.1, 0.12, 0, 0.08], [0.56, -0.006, -0.105, -0.128, 0, 0, 0], [0.6, -0.03, -0.11, -0.12, 0, 0.1, 0.2], [0.7, -0.066, 0.03, -0.15, 0, 0, 0], [0.78, -0.066, 0.03, -0.098, 0, 0, 0], [0.84, -0.08, 0.02, -0.1, 0, 0, 0], [1, -0.005, -0.064, -0.236, 0, 0, 0]],
    slide: [[0, 0], [0.7, 0], [0.78, 0.052], [0.8, 0.052], [0.825, 0], [1, 0]],
    holds: [[0.15, 0.56]], gone: [0.3, 0.36], sounds: [[0.13, 'smg-out'], [0.533, 'smg-in'], [0.72, 'smg-bolt']],
  },
  rifle: {
    rest: [-0.005, -0.064, -0.292], grab: [-0.006, -0.105, -0.106], rack: [-0.069, 0.034, -0.152],
    fingers: [[0, 'hold'], [0.05, 'open'], [0.13, 'mag'], [0.55, 'mag'], [0.61, 'open'], [0.68, 'rack'], [0.79, 'rack'], [0.86, 'open'], [1, 'hold']],
    // Tilted so that the clear side of the magazine faces the player, both when it leaves and when it comes
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.055, 0.05, 0.02, 0.22, 0.3, -0.42], [0.18, -0.055, 0.03, 0.02, 0.17, 0.31, -0.45], [0.27, -0.055, 0.045, 0.025, 0.22, 0.32, -0.5], [0.46, -0.055, 0.05, 0.025, 0.27, 0.33, -0.5], [0.53, -0.055, 0.082, 0.015, 0.36, 0.3, -0.44], [0.58, -0.055, 0.06, 0.02, 0.3, 0.28, -0.36], [0.67, -0.05, 0.026, -0.02, 0.1, 0.2, 0.18], [0.77, -0.045, 0.024, 0.012, 0.1, 0.2, 0.25], [0.815, -0.04, 0.026, -0.055, 0.02, 0.15, 0.17], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, -0.005, -0.064, -0.292, 0, 0, 0], [0.13, -0.006, -0.105, -0.106, 0, 0, 0], [0.17, -0.006, -0.112, -0.1, 0.07, 0, 0], [0.29, -0.18, -0.44, 0.04, 0.4, 0.2, 0.5], [0.35, -0.18, -0.44, 0.04, 0.4, 0.2, 0.4], [0.45, -0.022, -0.2, -0.075, 0.16, 0, 0.08], [0.53, -0.006, -0.105, -0.106, 0, 0, 0], [0.555, -0.006, -0.105, -0.106, 0, 0, 0], [0.6, -0.03, -0.11, -0.11, 0, 0.1, 0.2], [0.69, -0.069, 0.034, -0.152, 0, 0, 0], [0.77, -0.069, 0.034, -0.088, 0, 0, 0], [0.83, -0.085, 0.024, -0.09, 0, 0, 0], [1, -0.005, -0.064, -0.292, 0, 0, 0]],
    slide: [[0, 0], [0.69, 0], [0.77, 0.064], [0.785, 0.064], [0.81, 0], [1, 0]],
    holds: [[0.15, 0.555]], gone: [0.29, 0.35], sounds: [[0.115, 'rifle-out'], [0.475, 'rifle-in'], [0.719, 'rifle-bolt']],
  },
  shotgun: {
    rest: [0, -0.03, -0.36], grab: [-0.004, -0.06, -0.06], rack: [0, -0.03, -0.36],
    fingers: [[0, 'hold'], [0.06, 'open'], [0.16, 'mag'], [0.6, 'mag'], [0.65, 'open'], [0.72, 'hold'], [1, 'hold']],
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.12, -0.05, 0.05, 0.03, 0.34, 0.26, -0.55], [0.28, -0.05, 0.065, 0.025, 0.4, 0.26, -0.58], [0.33, -0.05, 0.05, 0.03, 0.35, 0.26, -0.56], [0.44, -0.05, 0.065, 0.025, 0.4, 0.26, -0.58], [0.49, -0.05, 0.05, 0.03, 0.35, 0.26, -0.56], [0.6, -0.05, 0.065, 0.025, 0.4, 0.26, -0.58], [0.72, -0.03, 0.02, 0.02, 0.1, 0.1, -0.06], [0.8, -0.03, 0.02, 0.05, 0.16, 0.08, 0.02], [0.88, -0.02, 0.012, -0.01, 0.0, 0.05, 0], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, 0, -0.03, -0.36, 0, 0, 0], [0.08, -0.05, -0.12, -0.24, 0.1, 0.2, 0.2], [0.18, -0.09, -0.2, -0.02, 0.4, 0.3, 0.5], [0.27, -0.004, -0.06, -0.06, 0, 0, 0], [0.34, -0.09, -0.2, -0.02, 0.4, 0.3, 0.5], [0.43, -0.004, -0.06, -0.06, 0, 0, 0], [0.5, -0.09, -0.2, -0.02, 0.4, 0.3, 0.5], [0.59, -0.004, -0.06, -0.06, 0, 0, 0], [0.72, 0, -0.03, -0.36, 0, 0, 0], [0.8, 0, -0.03, -0.26, 0, 0, 0], [0.87, 0, -0.03, -0.36, 0, 0, 0], [1, 0, -0.03, -0.36, 0, 0, 0]],
    slide: [[0, 0], [0.72, 0], [0.8, 0.1], [0.87, 0], [1, 0]],
    holds: [[0.18, 0.27], [0.34, 0.43], [0.5, 0.59]], gone: [0, 0], sounds: [[0.05, 'shotgun-gate'], [0.21, 'shotgun-shell'], [0.37, 'shotgun-shell'], [0.53, 'shotgun-shell'], [0.783, 'shotgun-pump']],
  },
};
/** Fed by a belt: nothing to reload, but the hand has a place on the handle. */
const still: Six = [0, 0, 0, 0, 0, 0], carried: Three = [0, 0.146, -0.1655];
const mg: Reload = { rest: carried, grab: carried, rack: carried, gun: [[0, ...still], [1, ...still]], hand: [[0, ...carried, 0, 0, 0], [1, ...carried, 0, 0, 0]], slide: [[0, 0], [1, 0]], fingers: [[0, 'hold'], [1, 'hold']], holds: [], gone: [2, 2], sounds: [] };
/** The mouth swings to the left, where the other hand puts the round in. `slide` is the angle of the lid. */
const launcher: Reload = {
  rest: [0, -0.06, -0.204], grab: [0, 0.03, -0.56], rack: [-0.03, 0.15, -0.36],
  fingers: [[0, 'hold'], [0.05, 'open'], [0.1, 'rack'], [0.15, 'rack'], [0.21, 'open'], [0.26, 'mag'], [0.6, 'mag'], [0.66, 'open'], [0.7, 'rack'], [0.79, 'rack'], [0.86, 'open'], [1, 'hold']],
  gun: [[0, ...still], [0.13, 0.02, 0.0, 0.02, 0.08, 1.0, -0.1], [0.2, 0.02, 0.01, 0.02, 0.1, 1.1, -0.16], [0.46, 0.02, 0.02, 0.02, 0.1, 1.12, -0.2], [0.585, 0.05, 0.03, 0.03, 0.12, 1.1, -0.18], [0.66, 0.03, 0.02, 0.02, 0.1, 1.08, -0.14], [0.755, 0.03, -0.015, 0.02, 0.04, 1.05, -0.06], [0.82, 0.02, 0.01, 0.01, 0.08, 0.9, -0.04], [1, ...still]],
  hand: [[0, 0, -0.06, -0.204, 0, 0, 0], [0.11, -0.03, 0.15, -0.36, 0, 0, 0], [0.15, -0.03, 0.16, -0.36, 0, 0, 0], [0.245, -0.26, -0.3, -0.52, 0.3, 0.2, 0.3], [0.27, -0.26, -0.31, -0.6, 0.4, 0.25, 0.35], [0.36, -0.06, -0.07, -0.86, 0.16, 0.06, 0.1], [0.445, 0, 0.03, -0.86, 0, 0, 0], [0.575, 0, 0.03, -0.56, 0, 0, 0], [0.61, 0, 0.03, -0.56, 0, 0, 0], [0.69, 0.01, 0.24, -0.38, 0, 0, 0], [0.755, -0.03, 0.15, -0.36, 0, 0, 0], [0.79, -0.03, 0.15, -0.36, 0, 0, 0], [1, 0, -0.06, -0.204, 0, 0, 0]],
  slide: [[0, 0], [0.115, 0], [0.175, 1.95], [0.21, 1.8], [0.69, 1.8], [0.755, 0], [1, 0]],
  holds: [[0.25, 0.605]], gone: [0.001, 0.255], sounds: [[0.115, 'reload0'], [0.565, 'reload1'], [0.745, 'reload2']],
};
/** The hands do what they do on the Meridian, slower: a bigger magazine and a stiffer bolt. */
const undertow: Reload = {
  ...LIGHT.rifle, grab: [-0.006, -0.105, -0.114],
  gun: LIGHT.rifle.gun.map(([at, x, y, z, rx, ry, rz]) => [at, x * 1.1, y * 0.9, z, rx * 0.9, ry, rz * 0.86] as Key<Six>),
  hand: LIGHT.rifle.hand.map(([at, x, y, z, ...turn]) => [at, x, y, y === -0.105 ? -0.114 : z, ...turn] as Key<Six>),
};
/** The Undertow's movements, a little lower and slower: the telescope stays out of the way of the hand. */
const raijin: Reload = { ...undertow, sounds: [[0.075, 'raijin-out'], [0.487, 'raijin-in'], [0.735, 'raijin-bolt']] };
/** Lid up, box off, box on, belt laid in, lid down, bolt back. The hand goes from the top of the gun to its left side and back again. */
const monsoon: Reload = {
  rest: [-0.004, -0.072, -0.292], grab: [-0.05, -0.105, -0.142], rack: [-0.081, 0.024, -0.045],
  fingers: [[0, 'hold'], [0.05, 'open'], [0.1, 'rack'], [0.19, 'rack'], [0.24, 'open'], [0.29, 'mag'], [0.54, 'mag'], [0.58, 'open'], [0.61, 'rack'], [0.67, 'rack'], [0.7, 'open'], [0.82, 'rack'], [0.9, 'rack'], [0.94, 'open'], [1, 'hold']],
  gun: [[0, ...still], [0.1, -0.03, 0.02, 0.03, 0.14, 0.2, -0.16], [0.2, -0.035, 0.0, 0.04, 0.2, 0.24, -0.24], [0.32, -0.04, 0.03, 0.04, 0.24, 0.3, -0.34], [0.5, -0.04, 0.03, 0.04, 0.24, 0.3, -0.34], [0.54, -0.04, 0.055, 0.035, 0.3, 0.28, -0.3], [0.64, -0.035, 0.0, 0.04, 0.2, 0.24, -0.2], [0.745, -0.03, -0.02, 0.03, 0.1, 0.2, -0.08], [0.8, -0.035, 0.0, 0.02, 0.12, 0.2, 0.06], [0.875, -0.035, 0.0, 0.05, 0.12, 0.2, 0.12], [0.91, -0.03, 0.0, -0.01, 0.05, 0.14, 0.08], [1, ...still]],
  hand: [[0, -0.004, -0.072, -0.292, 0, 0, 0], [0.09, -0.036, 0.085, 0.03, 0, 0, 0], [0.12, -0.036, 0.085, 0.03, 0, 0, 0], [0.18, -0.036, 0.2, -0.03, 0.2, 0, 0], [0.28, -0.05, -0.105, -0.142, 0, 0, 0], [0.31, -0.052, -0.112, -0.142, 0, 0, 0], [0.39, -0.24, -0.46, 0.0, 0.3, 0.2, 0.4], [0.43, -0.24, -0.46, 0.0, 0.3, 0.2, 0.4], [0.52, -0.056, -0.15, -0.14, 0.05, 0, 0.05], [0.545, -0.05, -0.105, -0.142, 0, 0, 0], [0.6, -0.1, 0.0, -0.12, 0, 0, 0.2], [0.65, -0.062, 0.07, -0.135, 0, 0, 0], [0.7, -0.036, 0.2, -0.03, 0.2, 0, 0], [0.745, -0.036, 0.085, 0.03, 0, 0, 0], [0.82, -0.081, 0.024, -0.045, 0, 0, 0], [0.875, -0.081, 0.024, 0.02, 0, 0, 0], [0.91, -0.09, 0.02, 0.0, 0, 0, 0], [1, -0.004, -0.072, -0.292, 0, 0, 0]],
  slide: [[0, 0], [0.82, 0], [0.875, 0.065], [0.885, 0.065], [0.9, 0], [1, 0]],
  holds: [[0.295, 0.548]], gone: [0.39, 0.43], sounds: [[0.105, 'monsoon-open'], [0.255, 'monsoon-off'], [0.442, 'monsoon-on'], [0.605, 'monsoon-belt'], [0.731, 'monsoon-shut'], [0.839, 'monsoon-bolt']],
  cover: [[0, 0], [0.11, 0], [0.18, 1.15], [0.21, 1.05], [0.69, 1.05], [0.745, 0], [1, 0]], bare: [0.28, 0.64],
};
export const RELOADS: Record<WeaponId, Reload> = { ...LIGHT, mg, launcher, undertow, monsoon, raijin };

/** Value between two moments, easing in and out of each. */
function track(keys: [number, ...number[]][], k: number): number[] {
  let i = 0; while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
  const [a, ...from] = keys[i], [b, ...to] = keys[i + 1], t = Math.min(1, Math.max(0, (k - a) / (b - a))), e = t * t * (3 - 2 * t);
  return from.map((v, n) => v + (to[n] - v) * e);
}

export interface ReloadPose {
  gun: number[]; hand: number[]; slide: number; mag: number[]; magShown: boolean;
  /** The left hand is this far between two shapes. */
  fingers: [from: Fingers, to: Fingers, share: number];
  /** The magazine turns with the hand, about the point where it is held. */
  held: boolean;
  /** Angle of the lid over the feed, and whether the belt is out of it. */
  cover: number; bare: boolean;
}

/** Everything that moves, at a share `k` of the reload. */
export function reloadPose(id: WeaponId, k: number): ReloadPose {
  const r = RELOADS[id], hand = track(r.hand, k), held = r.holds.some(([a, b]) => k >= a && k <= b);
  let i = 0; while (i < r.fingers.length - 2 && k > r.fingers[i + 1][0]) i++;
  const [a, from] = r.fingers[i], [b, to] = r.fingers[i + 1], t = Math.min(1, Math.max(0, (k - a) / (b - a)));
  const pose: ReloadPose = { fingers: [from, to, t * t * (3 - 2 * t)], gun: track(r.gun, k), hand, slide: track(r.slide, k)[0], mag: [0, 0, 0, 0, 0, 0], held, magShown: id === 'shotgun' ? held : k < r.gone[0] || k > r.gone[1], cover: r.cover ? track(r.cover, k)[0] : 0, bare: !!r.bare && k > r.bare[0] && k < r.bare[1] };
  if (r.drop !== undefined && k > r.drop && k < r.gone[1]) { const t = (k - r.drop) / 0.15; pose.mag = [0, -0.02 * t - 0.36 * t * t, 0.02 * t, 0.35 * t, 0, 0.25 * t]; } // Falls free
  else if (held) pose.mag = hand;
  return pose;
}
