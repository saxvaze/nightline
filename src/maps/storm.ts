import { lerp, smooth } from '../world/random';
import type { ShakeFrame } from './TrainShake';

export type StormPhase = 'clear' | 'soon' | 'gust';
/** `steady` for the climb, `peak` for the last stand, `over` when the sky opens for good. */
export type StormPlan = 'steady' | 'peak' | 'over';

/** Seconds and metres. Everything a player could learn by heart is in this table. */
export const STORM = {
  /** The board and the rising wind come this long before a gust. */
  warn: 4,
  steady: { clear: [15, 20], gust: 8 },
  peak: { clear: [9, 12], gust: 10 },
  /** How long a gust takes to close in, and to blow itself out. */
  build: 1.1, fade: 1.8,
  /** How far a guard sees in clear air, in a gust, and in a gust when you crouch. */
  view: 46, blind: 8, low: 4.8,
  /** How thick the air is: share of light left after d metres is exp(-(thickness * d)^2). */
  air: 0.0052, white: 0.128,
  /** Sideways push in m/s, and how much more of it there is out on the ice. */
  push: 2, ice: 1.4,
} as const;

/** The timetable of the wind: clear air, a warning, a gust, and round again. */
export class Storm {
  phase: StormPhase = 'clear';
  /** Seconds until the next phase. */
  left = 0;
  plan: StormPlan = 'steady';
  /** Development only: freezes the strength, for looking at a gust with a still camera. */
  hold: number | null = null;
  private k = 0;

  constructor(private random: () => number = Math.random) { this.set('steady'); }

  /** 0 in clear air, 1 in the thick of it. */
  get strength() { return this.hold ?? smooth(0, 1, this.k); }
  /** True while nobody can see far enough to fight across the open. */
  get blind() { return this.strength > 0.5; }

  /** Changes the weather. It always starts with clear air; a gust that is already blowing dies down first. */
  set(plan: StormPlan) { this.plan = plan; this.calm(); }

  private calm() {
    this.phase = 'clear';
    if (this.plan === 'over') { this.left = Infinity; return; }
    const [lo, hi] = STORM[this.plan].clear;
    this.left = lerp(lo, hi, this.random()) - STORM.warn;
  }

  /** Returns the new phase on the frame it begins. */
  update(dt: number): StormPhase | null {
    this.k = Math.min(1, Math.max(0, this.k + (this.phase === 'gust' ? dt / STORM.build : -dt / STORM.fade)));
    this.left -= dt;
    if (this.left > 0 || this.plan === 'over') return null;
    if (this.phase === 'clear') { this.phase = 'soon'; this.left = STORM.warn; }
    else if (this.phase === 'soon') { this.phase = 'gust'; this.left = STORM[this.plan].gust; }
    else this.calm();
    return this.phase;
  }
}

/** How far an enemy sees. `low` is how far the player has crouched, 0 to 1. */
export const guardView = (strength: number, low: number) => lerp(STORM.view, lerp(STORM.blind, STORM.low, low), smooth(0, 0.6, strength));

/** How thick the air is. Grows by equal steps to the eye, so the far end of the map goes first. */
export const haze = (strength: number) => STORM.air * (STORM.white / STORM.air) ** strength;

/** Share of light that gets through `metres` of that air. */
export const seesThrough = (thickness: number, metres: number) => Math.exp(-((thickness * metres) ** 2));

export interface Wind {
  strength: number;
  /** 0 standing still with your feet dug in, 1 at a run. */
  moving: number;
  /** 0..1, how far the player has crouched. */
  brace: number;
  /** Something solid stands between the player and the wind. */
  sheltered: boolean;
  /** 1 on the snow, STORM.ice on the ice. */
  exposure: number;
  /** The shake setting, 0..1. */
  amount: number;
}
const BRACE_CUT = 0.68, COVER_CUT = 0.75;
/** Share of the push that still moves somebody standing still. More, and waiting out a gust would slide you out of cover. */
const STAND = 0.2;

/** What the wind does to the player, in the same terms as the train. */
export class StormShake {
  private t = 0;

  update(dt: number, w: Wind): ShakeFrame {
    this.t += dt;
    const { t } = this, hold = (1 - w.brace * BRACE_CUT) * (w.sheltered ? 1 - COVER_CUT : 1), force = w.strength * w.exposure * hold, k = force * w.amount;
    // It leans on you, lets go a little, and leans again. It always comes from the valley.
    const surge = 0.74 + Math.sin(t * 1.9) * 0.17 + Math.sin(t * 4.3 + 1) * 0.09, buffet = Math.sin(t * 13.1) * 0.6 + Math.sin(t * 21.7 + 2) * 0.4;
    return {
      roll: (-0.016 * surge + buffet * 0.0016) * k, pitch: buffet * 0.0018 * k, yaw: Math.sin(t * 2.3) * 0.004 * k,
      x: buffet * 0.004 * k, y: buffet * 0.003 * k,
      push: STORM.push * surge * k * lerp(STAND, 1, w.moving),
      spread: 0.007 * surge * force,
      jolt: 0,
    };
  }
}
