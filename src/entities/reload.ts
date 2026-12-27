import type { WeaponId } from '../core/Save';

/** Position, then turn: x, y, z, rx, ry, rz. */
type Six = [number, number, number, number, number, number];
type Three = [number, number, number];
type Key<T> = [at: number, ...value: T extends number[] ? T : [T]];
/** Shapes of the left hand: on the gun, moving, round a magazine, on the slide or bolt. */
export type Fingers = 'hold' | 'open' | 'mag' | 'rack';
export type ReloadSound = 'reload0' | 'reload1' | 'reload2';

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
  sounds: [number, ReloadSound][];
}

/** One line per moment, as shares of the reload time. Rest positions repeat at 0 and 1 so nothing jumps. */
const LIGHT: Record<'pistol' | 'smg' | 'rifle' | 'shotgun', Reload> = {
  pistol: {
    rest: [-0.022, -0.078, -0.002], grab: [-0.004, -0.128, 0.026], rack: [-0.03, 0.05, 0],
    fingers: [[0, 'hold'], [0.1, 'open'], [0.26, 'open'], [0.3, 'mag'], [0.55, 'mag'], [0.61, 'open'], [0.68, 'rack'], [0.8, 'rack'], [0.86, 'open'], [1, 'hold']],
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.14, -0.045, 0.05, 0.03, 0.42, 0.3, -0.42], [0.46, -0.05, 0.055, 0.03, 0.46, 0.34, -0.5], [0.555, -0.05, 0.08, 0.025, 0.56, 0.32, -0.46], [0.64, -0.045, 0.02, -0.05, 0.16, 0.16, 0.1], [0.77, -0.04, 0.012, -0.05, 0.12, 0.14, 0.16], [0.83, -0.035, 0.016, -0.09, 0.02, 0.1, 0.1], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, -0.022, -0.078, -0.002, 0, 0, 0], [0.12, -0.07, -0.16, 0.02, 0.2, 0.1, 0.3], [0.27, -0.16, -0.42, 0.12, 0.5, 0.2, 0.4], [0.33, -0.16, -0.42, 0.12, 0.5, 0.2, 0.3], [0.47, -0.02, -0.2, 0.04, 0.1, 0, 0.05], [0.55, -0.004, -0.128, 0.026, 0, 0, 0], [0.6, -0.03, -0.12, 0.03, 0.1, 0.1, 0.2], [0.7, -0.03, 0.05, 0.0, 0, 0, 0], [0.78, -0.03, 0.05, 0.036, 0, 0, 0], [0.84, -0.045, 0.045, 0.05, 0, 0, 0], [1, -0.022, -0.078, -0.002, 0, 0, 0]],
    slide: [[0, 0], [0.7, 0], [0.78, 0.036], [0.8, 0.036], [0.825, 0], [1, 0]],
    holds: [[0.27, 0.55]], drop: 0.09, gone: [0.24, 0.3], sounds: [[0.07, 'reload0'], [0.53, 'reload1'], [0.81, 'reload2']],
  },
  smg: {
    rest: [-0.005, -0.064, -0.236], grab: [-0.006, -0.105, -0.128], rack: [-0.066, 0.03, -0.15],
    fingers: [[0, 'hold'], [0.05, 'open'], [0.12, 'mag'], [0.56, 'mag'], [0.62, 'open'], [0.69, 'rack'], [0.8, 'rack'], [0.87, 'open'], [1, 'hold']],
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.05, 0.045, 0.02, 0.26, 0.26, -0.4], [0.24, -0.05, 0.02, 0.02, 0.2, 0.28, -0.46], [0.46, -0.05, 0.05, 0.02, 0.3, 0.3, -0.46], [0.56, -0.05, 0.075, 0.015, 0.38, 0.28, -0.42], [0.66, -0.045, 0.02, -0.03, 0.12, 0.2, 0.18], [0.78, -0.04, 0.02, -0.01, 0.1, 0.2, 0.24], [0.84, -0.035, 0.02, -0.05, 0.03, 0.14, 0.16], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, -0.005, -0.064, -0.236, 0, 0, 0], [0.13, -0.006, -0.105, -0.128, 0, 0, 0], [0.17, -0.006, -0.112, -0.126, 0, 0, 0], [0.3, -0.18, -0.44, 0.02, 0.4, 0.2, 0.5], [0.36, -0.18, -0.44, 0.02, 0.4, 0.2, 0.4], [0.48, -0.02, -0.19, -0.1, 0.12, 0, 0.08], [0.56, -0.006, -0.105, -0.128, 0, 0, 0], [0.6, -0.03, -0.11, -0.12, 0, 0.1, 0.2], [0.7, -0.066, 0.03, -0.15, 0, 0, 0], [0.78, -0.066, 0.03, -0.098, 0, 0, 0], [0.84, -0.08, 0.02, -0.1, 0, 0, 0], [1, -0.005, -0.064, -0.236, 0, 0, 0]],
    slide: [[0, 0], [0.7, 0], [0.78, 0.052], [0.8, 0.052], [0.825, 0], [1, 0]],
    holds: [[0.15, 0.56]], gone: [0.3, 0.36], sounds: [[0.14, 'reload0'], [0.54, 'reload1'], [0.81, 'reload2']],
  },
  rifle: {
    rest: [-0.005, -0.064, -0.292], grab: [-0.006, -0.105, -0.106], rack: [-0.069, 0.034, -0.152],
    fingers: [[0, 'hold'], [0.05, 'open'], [0.13, 'mag'], [0.55, 'mag'], [0.61, 'open'], [0.68, 'rack'], [0.79, 'rack'], [0.86, 'open'], [1, 'hold']],
    // Tilted so that the clear side of the magazine faces the player, both when it leaves and when it comes
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.13, -0.055, 0.05, 0.02, 0.22, 0.3, -0.42], [0.18, -0.055, 0.03, 0.02, 0.17, 0.31, -0.45], [0.27, -0.055, 0.045, 0.025, 0.22, 0.32, -0.5], [0.46, -0.055, 0.05, 0.025, 0.27, 0.33, -0.5], [0.53, -0.055, 0.082, 0.015, 0.36, 0.3, -0.44], [0.58, -0.055, 0.06, 0.02, 0.3, 0.28, -0.36], [0.67, -0.05, 0.026, -0.02, 0.1, 0.2, 0.18], [0.77, -0.045, 0.024, 0.012, 0.1, 0.2, 0.25], [0.815, -0.04, 0.026, -0.055, 0.02, 0.15, 0.17], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, -0.005, -0.064, -0.292, 0, 0, 0], [0.13, -0.006, -0.105, -0.106, 0, 0, 0], [0.17, -0.006, -0.112, -0.1, 0.07, 0, 0], [0.29, -0.18, -0.44, 0.04, 0.4, 0.2, 0.5], [0.35, -0.18, -0.44, 0.04, 0.4, 0.2, 0.4], [0.45, -0.022, -0.2, -0.075, 0.16, 0, 0.08], [0.53, -0.006, -0.105, -0.106, 0, 0, 0], [0.555, -0.006, -0.105, -0.106, 0, 0, 0], [0.6, -0.03, -0.11, -0.11, 0, 0.1, 0.2], [0.69, -0.069, 0.034, -0.152, 0, 0, 0], [0.77, -0.069, 0.034, -0.088, 0, 0, 0], [0.83, -0.085, 0.024, -0.09, 0, 0, 0], [1, -0.005, -0.064, -0.292, 0, 0, 0]],
    slide: [[0, 0], [0.69, 0], [0.77, 0.064], [0.785, 0.064], [0.81, 0], [1, 0]],
    holds: [[0.15, 0.555]], gone: [0.29, 0.35], sounds: [[0.14, 'reload0'], [0.52, 'reload1'], [0.795, 'reload2']],
  },
  shotgun: {
    rest: [0, -0.03, -0.36], grab: [-0.004, -0.06, -0.06], rack: [0, -0.03, -0.36],
    fingers: [[0, 'hold'], [0.06, 'open'], [0.16, 'mag'], [0.6, 'mag'], [0.65, 'open'], [0.72, 'hold'], [1, 'hold']],
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.12, -0.05, 0.05, 0.03, 0.34, 0.26, -0.55], [0.28, -0.05, 0.065, 0.025, 0.4, 0.26, -0.58], [0.33, -0.05, 0.05, 0.03, 0.35, 0.26, -0.56], [0.44, -0.05, 0.065, 0.025, 0.4, 0.26, -0.58], [0.49, -0.05, 0.05, 0.03, 0.35, 0.26, -0.56], [0.6, -0.05, 0.065, 0.025, 0.4, 0.26, -0.58], [0.72, -0.03, 0.02, 0.02, 0.1, 0.1, -0.06], [0.8, -0.03, 0.02, 0.05, 0.16, 0.08, 0.02], [0.88, -0.02, 0.012, -0.01, 0.0, 0.05, 0], [1, 0, 0, 0, 0, 0, 0]],
    hand: [[0, 0, -0.03, -0.36, 0, 0, 0], [0.08, -0.05, -0.12, -0.24, 0.1, 0.2, 0.2], [0.18, -0.09, -0.2, -0.02, 0.4, 0.3, 0.5], [0.27, -0.004, -0.06, -0.06, 0, 0, 0], [0.34, -0.09, -0.2, -0.02, 0.4, 0.3, 0.5], [0.43, -0.004, -0.06, -0.06, 0, 0, 0], [0.5, -0.09, -0.2, -0.02, 0.4, 0.3, 0.5], [0.59, -0.004, -0.06, -0.06, 0, 0, 0], [0.72, 0, -0.03, -0.36, 0, 0, 0], [0.8, 0, -0.03, -0.26, 0, 0, 0], [0.87, 0, -0.03, -0.36, 0, 0, 0], [1, 0, -0.03, -0.36, 0, 0, 0]],
    slide: [[0, 0], [0.72, 0], [0.8, 0.1], [0.87, 0], [1, 0]],
    holds: [[0.18, 0.27], [0.34, 0.43], [0.5, 0.59]], gone: [0, 0], sounds: [[0.02, 'reload0'], [0.26, 'reload1'], [0.42, 'reload1'], [0.58, 'reload1'], [0.84, 'reload2']],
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
export const RELOADS: Record<WeaponId, Reload> = { ...LIGHT, mg, launcher };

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
}

/** Everything that moves, at a share `k` of the reload. */
export function reloadPose(id: WeaponId, k: number): ReloadPose {
  const r = RELOADS[id], hand = track(r.hand, k), held = r.holds.some(([a, b]) => k >= a && k <= b);
  let i = 0; while (i < r.fingers.length - 2 && k > r.fingers[i + 1][0]) i++;
  const [a, from] = r.fingers[i], [b, to] = r.fingers[i + 1], t = Math.min(1, Math.max(0, (k - a) / (b - a)));
  const pose: ReloadPose = { fingers: [from, to, t * t * (3 - 2 * t)], gun: track(r.gun, k), hand, slide: track(r.slide, k)[0], mag: [0, 0, 0, 0, 0, 0], held, magShown: id === 'shotgun' ? held : k < r.gone[0] || k > r.gone[1] };
  if (r.drop !== undefined && k > r.drop && k < r.gone[1]) { const t = (k - r.drop) / 0.15; pose.mag = [0, -0.02 * t - 0.36 * t * t, 0.02 * t, 0.35 * t, 0, 0.25 * t]; } // Falls free
  else if (held) pose.mag = hand;
  return pose;
}
