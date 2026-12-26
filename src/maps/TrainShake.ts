import { sectionAt, type Surface } from './trainRoute';

/** What the train does to the player this frame. Angles in radians, distances in metres. */
export interface ShakeFrame {
  roll: number; pitch: number; yaw: number; x: number; y: number;
  /** Sideways shove in m/s. */
  push: number;
  /** Extra weapon spread in radians. Kept even at 0% shake: it is a rule, not a motion. */
  spread: number;
  /** Above 0 only on the frame a jolt lands; the value is its strength. */
  jolt: number;
}

interface Profile { sway: number; rate: number; rattle: number; push: number; spread: number; joltEvery: number }

const PROFILES: Record<Surface, Profile> = {
  snow: { sway: 0.007, rate: 1.1, rattle: 0.0012, push: 0.12, spread: 0.002, joltEvery: 0 },
  bridge: { sway: 0.034, rate: 1.7, rattle: 0.0022, push: 1.15, spread: 0.007, joltEvery: 0 },
  tunnel: { sway: 0.011, rate: 2.4, rattle: 0.005, push: 0.35, spread: 0.013, joltEvery: 2.6 },
};
const BRACE_CUT = 0.68;

export class TrainShake {
  private t = 0;
  private p: Profile = { ...PROFILES.snow };
  private phase = 0;
  private nextJolt = 1.2;
  private kick = 0;
  private kickAge = 9;
  private kickSide = 1;

  constructor(private random: () => number = Math.random) {}

  /** `brace` 0..1 is how far the player has crouched; `amount` 0..1 is the shake setting. */
  update(dt: number, s: number, brace: number, amount: number): ShakeFrame {
    const target = PROFILES[sectionAt(s).surface];
    const ease = 1 - Math.exp(-dt * 2.2);
    for (const k of ['sway', 'rate', 'rattle', 'push', 'spread'] as const) this.p[k] += (target[k] - this.p[k]) * ease;
    const p = this.p;
    this.t += dt;
    this.phase += dt * p.rate;
    this.kickAge += dt;

    let jolt = 0;
    if (target.joltEvery) {
      this.nextJolt -= dt;
      if (this.nextJolt <= 0) {
        this.nextJolt = target.joltEvery * (0.6 + this.random() * 0.9);
        this.kick = 0.7 + this.random() * 0.6;
        this.kickSide = this.random() < 0.5 ? -1 : 1;
        this.kickAge = 0;
        jolt = this.kick;
      }
    }

    const { t, phase } = this;
    const sway = Math.sin(phase) * 0.75 + Math.sin(phase * 0.43 + 1.3) * 0.45;
    const buzz = Math.sin(t * 61) * 0.6 + Math.sin(t * 83.7 + 2) * 0.4;
    // Rail joints: a short double knock, like real bogies.
    const beat = (t * (1.4 + p.rate * 0.2)) % 1;
    const knock = Math.exp(-beat * 26) + (beat > 0.16 ? Math.exp(-(beat - 0.16) * 26) * 0.7 : 0);
    const ring = this.kick * Math.exp(-this.kickAge * 5.5);
    const slam = ring * Math.cos(this.kickAge * 34);

    const k = amount * (1 - brace * BRACE_CUT);
    return {
      roll: (sway * p.sway + slam * 0.034 * this.kickSide + buzz * p.rattle * 0.5) * k,
      pitch: (buzz * p.rattle + knock * p.rattle * 0.8 - slam * 0.026) * k,
      yaw: (Math.sin(phase * 0.7 + 0.8) * p.sway * 0.35 + slam * 0.016 * this.kickSide) * k,
      x: sway * p.sway * 1.6 * k,
      y: (knock * p.rattle * 2.2 + buzz * p.rattle * 0.5 + slam * 0.035) * k,
      push: (Math.sin(phase) * p.push + ring * this.kickSide * 2.6) * k,
      spread: (p.spread * (0.5 + Math.abs(sway) * 0.5) + ring * 0.035) * (1 - brace * BRACE_CUT),
      jolt,
    };
  }
}
