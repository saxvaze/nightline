import type { WeaponId } from './Save';

export interface Ear { x: number; z: number; yaw: number }
const OPEN = 20000;
type At = { x: number; z: number } | undefined;

/** Every sound is made here from oscillators and noise. There are no audio files. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicBus!: GainNode;
  private space!: ConvolverNode;
  /** Everything in the world is heard through this. Wide open, except for somebody who is dying. */
  private veil!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private beds: Partial<Record<'rain' | 'rail' | 'wind' | 'hum', { gain: GainNode; filter: BiquadFilterNode }>> = {};
  private volume = 0.8;
  private music = 0.5;
  private next = 0;
  private beat = 0;
  private heat = 0;
  ear: Ear = { x: 0, z: 0, yaw: 0 };
  /** 0 calm, 1 in a fight. */
  tension = 0;
  playing = false;

  /** Browsers only allow sound after a click, so call this from one. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 8;
    this.master = c.createGain(); this.master.connect(limiter).connect(c.destination);
    this.veil = c.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.Q.value = 0.3; this.veil.frequency.value = OPEN; this.veil.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(this.veil);
    this.musicBus = c.createGain(); this.musicBus.connect(this.veil);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const tail = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const t = tail.getChannelData(ch); for (let i = 0; i < t.length; i++) t[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / t.length, 3.2); }
    this.space = c.createConvolver(); this.space.buffer = tail;
    const wet = c.createGain(); wet.gain.value = 0.28; this.space.connect(wet).connect(this.veil);
    for (const [k, type, f] of [['rain', 'highpass', 1500], ['rail', 'lowpass', 160], ['wind', 'bandpass', 500], ['hum', 'lowpass', 90]] as const) {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = k === 'rail' ? 0.5 : 1;
      const filter = c.createBiquadFilter(); filter.type = type; filter.frequency.value = f;
      const gain = c.createGain(); gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfx); src.start();
      this.beds[k] = { gain, filter };
    }
    this.levels(this.volume, this.music);
  }

  levels(volume: number, music: number) {
    this.volume = volume; this.music = music;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(music * 0.55, this.ctx.currentTime, 0.1);
  }

  /** Background layers, 0..1 each. `rail` brightens as the train enters a tunnel. */
  bed(k: 'rain' | 'rail' | 'wind' | 'hum', level: number, cutoff?: number) {
    const b = this.beds[k];
    if (!b || !this.ctx) return;
    b.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.25);
    if (cutoff) b.filter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.3);
  }

  /** Hearing goes dull, or comes back. */
  muffle(on: boolean) { if (this.ctx) this.veil.frequency.setTargetAtTime(on ? 420 : OPEN, this.ctx.currentTime, on ? 0.12 : 0.04); }
  /** For what is heard inside the head and not through the ears. */
  private inside(gain: number): AudioNode | null { const c = this.ctx; if (!c || c.state !== 'running') return null; const g = c.createGain(); g.gain.value = gain; g.connect(this.master); return g; }
  /** The last hit: one deep blow, and ears that ring. */
  dying() { const o = this.inside(0.44); this.tone(o, 'sine', 96, 24, 0.95, 1.1); this.hiss(o, 0.4, 0.55, 'lowpass', 1100, 60); this.zap(o, 520, 40, 0.7, 0.2, { ratio: 0.5, bend: 1.1, cut: 1600 }); for (const [f, g] of [[2960, 0.05], [3010, 0.035]]) this.tone(o, 'sine', f, f * 0.985, 2.6, g, 0.06); }
  /** A bullet seen from beside it: the floor drops away, and air swells until it arrives after `secs`. */
  flight(secs: number) {
    const o = this.inside(0.34); if (!o || !this.ctx) return;
    this.tone(o, 'sine', 118, 34, secs, 0.75); this.swell(o, secs, 0.5, 240, 2600); this.zap(o, 190, 420, secs, 0.1, { ratio: 1.01, bend: 0.3, cut: 1800 });
  }
  /** It is there. */
  strike() { const o = this.inside(0.42); this.tone(o, 'sine', 130, 27, 0.8, 1.05); this.hiss(o, 0.09, 0.7, 'highpass', 2600); this.hiss(o, 0.5, 0.5, 'lowpass', 1500, 70); this.zap(o, 1400, 90, 0.5, 0.26, { ratio: 1.41, bend: 1, cut: 4200 }); }
  /** Noise that grows instead of dying away. */
  private swell(to: AudioNode, dur: number, gain: number, freq: number, end: number) {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(end, t + dur); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.96); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  /** Two soft thumps. `k` is how strong the heart still is. */
  heart(k: number) { const o = this.inside(0.32 * k); this.tone(o, 'sine', 66, 34, 0.17, 1.1); this.tone(o, 'sine', 58, 30, 0.22, 0.8, 0.2); }
  /** Somebody goes down: cloth, then weight. */
  drop(kind: 'wet' | 'metal' | 'snow') { this.step(kind, true); const o = this.inside(0.4); this.tone(o, 'sine', 84, 30, 0.26, 0.9); this.hiss(o, 0.2, 0.4, 'lowpass', 700, 120); }

  quiet() { this.muffle(false); for (const k of ['rain', 'rail', 'wind', 'hum'] as const) this.bed(k, 0); this.playing = false; }

  private out(at: At, gain: number): AudioNode | null {
    const c = this.ctx;
    if (!c || c.state !== 'running') return null;
    const g = c.createGain();
    if (!at) { g.gain.value = gain; g.connect(this.sfx); return g; }
    const dx = at.x - this.ear.x, dz = at.z - this.ear.z, d = Math.hypot(dx, dz);
    g.gain.value = gain / (1 + d * 0.09);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(900, 16000 - d * 380);
    const pan = c.createStereoPanner();
    pan.pan.value = d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d));
    g.connect(lp).connect(pan); pan.connect(this.sfx); pan.connect(this.space);
    return g;
  }

  private hiss(to: AudioNode | null, dur: number, gain: number, type: BiquadFilterType, freq: number, end = freq, q = 0.8, delay = 0) {
    if (!to || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  private tone(to: AudioNode | null, type: OscillatorType, from: number, end: number, dur: number, gain: number, delay = 0) {
    if (!to || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.02);
  }

  /**
   * An energy shot: a falling note made rough and metallic by a second one that bends it.
   * `ratio` sets the colour (whole numbers are clean, others clang), `bend` how rough it is.
   */
  private zap(to: AudioNode | null, from: number, end: number, dur: number, gain: number, o: { ratio?: number; bend?: number; cut?: number; type?: OscillatorType; delay?: number } = {}) {
    if (!to || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + (o.delay ?? 0), ratio = o.ratio ?? 1.5, bend = o.bend ?? 1;
    const slide = (p: AudioParam, a: number, b: number) => { p.setValueAtTime(a, t); p.exponentialRampToValueAtTime(Math.max(0.01, b), t + dur); };
    const main = c.createOscillator(), mod = c.createOscillator(), depth = c.createGain(), soft = c.createBiquadFilter(), g = c.createGain();
    main.type = o.type ?? 'sine'; soft.type = 'lowpass';
    slide(main.frequency, from, end); slide(mod.frequency, from * ratio, end * ratio); slide(depth.gain, from * bend, end * bend * 0.3);
    slide(soft.frequency, o.cut ?? 7000, Math.max(400, (o.cut ?? 7000) * 0.25));
    // A 2 ms rise, or every shot would start with a click.
    g.gain.setValueAtTime(0.0008, t); g.gain.linearRampToValueAtTime(gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    mod.connect(depth).connect(main.frequency); main.connect(soft).connect(g).connect(to);
    for (const n of [main, mod]) { n.start(t); n.stop(t + dur + 0.02); }
  }

  /** Sparks: a handful of tiny snaps at uneven moments. */
  private crackle(to: AudioNode | null, count: number, over: number, gain: number, delay = 0) {
    for (let i = 0; i < count; i++) this.hiss(to, 0.012 + Math.random() * 0.018, gain * (0.4 + Math.random() * 0.6), 'bandpass', 2600 + Math.random() * 3600, 1800, 2.5, delay + Math.random() * over);
  }

  /** Your guns fall from a high, clean note, and the rifle rings on a level one. Enemy guns are lower and rougher, so you can hear who is firing. */
  shot(kind: WeaponId | 'guard' | 'heavy' | 'drone', at?: At) {
    const o = this.out(at, at ? 0.8 : 0.62), v = 0.95 + Math.random() * 0.1; // No two shots quite alike
    if (o && !at) o.connect(this.space);
    if (kind === 'pistol') {
      this.zap(o, 2200 * v, 150, 0.15, 0.62, { ratio: 1.5, bend: 1, cut: 10000 }); this.tone(o, 'sine', 185, 46, 0.14, 1.05); this.hiss(o, 0.03, 0.65, 'highpass', 3800);
      this.tone(o, 'sine', 620 * v, 1250 * v, 0.16, 0.05, 0.07);
    } else if (kind === 'smg') {
      this.zap(o, 2300 * v, 340, 0.07, 0.5, { ratio: 2.02, bend: 0.9, cut: 10000 }); this.tone(o, 'sine', 205, 58, 0.08, 0.8); this.hiss(o, 0.022, 0.5, 'highpass', 4200);
    } else if (kind === 'rifle') {
      // A rail gun: a dry crack and a blow, then struck steel. Its notes stay level where every other gun's fall, and keep off the ping of a head hit (2349 and 3520 Hz)
      this.hiss(o, 0.018, 0.75, 'highpass', 3400); this.hiss(o, 0.035, 0.55, 'bandpass', 2600 * v, 1600, 1); this.tone(o, 'sine', 240, 38, 0.14, 1.05);
      for (const [f, g, d] of [[1240, 0.36, 0.18], [1790, 0.25, 0.14], [2860, 0.12, 0.07]]) this.tone(o, 'sine', f * v, f * v * 0.99, d, g, 0.002);
      // The bolt: back, and home
      this.hiss(o, 0.02, 0.85, 'bandpass', 3600, 2300, 2.4, 0.052); this.tone(o, 'square', 760 * v, 520, 0.02, 0.13, 0.052); this.hiss(o, 0.014, 0.45, 'bandpass', 5200, 4200, 3, 0.082);
      // The valley: a low rush, then two far walls answering
      this.hiss(o, 0.34, 0.16, 'lowpass', 1500 * v, 140, 0.8, 0.02); this.hiss(o, 0.2, 0.045, 'bandpass', 760 * v, 340, 1.2, 0.19); this.hiss(o, 0.26, 0.03, 'bandpass', 520 * v, 240, 1.2, 0.36);
    } else if (kind === 'shotgun') {
      this.zap(o, 900 * v, 55, 0.36, 0.65, { ratio: 1.41, bend: 1.4, cut: 6500 }); this.zap(o, 2100 * v, 90, 0.2, 0.4, { ratio: 2.76, bend: 1, cut: 11000 }); this.hiss(o, 0.05, 0.8, 'highpass', 2800); this.tone(o, 'sine', 150, 32, 0.3, 1.3); this.hiss(o, 0.26, 0.8, 'lowpass', 4200, 220);
      // Pump: latch, recharge, latch
      this.tone(o, 'square', 420, 260, 0.03, 0.1, 0.42); this.tone(o, 'triangle', 210, 880, 0.2, 0.16, 0.44); this.tone(o, 'square', 320, 480, 0.03, 0.1, 0.62);
    } else if (kind === 'drone') {
      for (const d of [0, 0.045]) this.zap(o, 2100 * v, 520, 0.06, 0.18, { ratio: 3.01, bend: 0.6, delay: d });
    } else if (kind === 'heavy') {
      this.zap(o, 420 * v, 60, 0.13, 0.75, { ratio: 0.51, bend: 1.6, cut: 2600, type: 'sawtooth' }); this.tone(o, 'sine', 125, 42, 0.12, 0.9); this.hiss(o, 0.06, 0.4, 'bandpass', 1000, 420);
    } else {
      this.zap(o, 760 * v, 110, 0.12, 0.6, { ratio: 0.73, bend: 1.3, cut: 3400, type: 'sawtooth' }); this.tone(o, 'sine', 165, 48, 0.1, 0.8); this.hiss(o, 0.05, 0.4, 'bandpass', 1700, 600);
    }
  }

  /** A runner's knife. Up: steel drawn along steel, a hiss that climbs, so the ear turns round in time. Then air, or cloth and armour giving way. */
  knife(what: 'raise' | 'miss' | 'cut', at: At) {
    const o = this.out(at, what === 'cut' ? 0.7 : 0.8), v = 0.94 + Math.random() * 0.12;
    if (what === 'raise') { this.hiss(o, 0.3, 0.62, 'bandpass', 2300 * v, 7600, 3.2); this.hiss(o, 0.2, 0.3, 'bandpass', 5200 * v, 8800, 9, 0.05); for (const [f, g] of [[3080, 0.1], [4630, 0.055]]) this.tone(o, 'sine', f * v, f * v * 1.12, 0.34, g, 0.03); this.zap(o, 160, 340, 0.3, 0.1, { ratio: 2.02, bend: 0.5, cut: 1800 }); }
    else if (what === 'miss') { this.hiss(o, 0.17, 0.95, 'bandpass', 2900 * v, 620, 1.6); this.hiss(o, 0.09, 0.32, 'highpass', 5200, 3600, 0.8, 0.02); this.tone(o, 'sine', 240 * v, 95, 0.13, 0.16); }
    else { this.hiss(o, 0.09, 0.9, 'bandpass', 3600 * v, 1500, 1.3); this.hiss(o, 0.2, 0.5, 'bandpass', 1500 * v, 420, 1.1, 0.03); this.tone(o, 'sine', 170, 52, 0.15, 0.9, 0.02); this.zap(o, 1300 * v, 240, 0.16, 0.26, { ratio: 2.76, bend: 0.8, cut: 5200, delay: 0.02 }); this.crackle(o, 4, 0.2, 0.5, 0.04); }
  }
  /** Somebody else's quick, light feet: short and dry, so a runner is found by ear. */
  scurry(kind: 'wet' | 'metal' | 'snow', at: At) {
    const o = this.out(at, 0.62), v = 0.9 + Math.random() * 0.25;
    if (kind === 'snow') { this.hiss(o, 0.075, 0.8, 'bandpass', 2300 * v, 1000, 1.5); this.hiss(o, 0.05, 0.36, 'bandpass', 4200 * v, 3000, 3, 0.03); } else if (kind === 'wet') this.hiss(o, 0.08, 0.7, 'bandpass', 1500 * v, 2900, 1.3); else { this.tone(o, 'triangle', 260 * v, 110, 0.06, 0.6); this.hiss(o, 0.04, 0.4, 'bandpass', 1700, 800); }
    this.tone(o, 'sine', 120 * v, 60, 0.05, 0.5);
  }

  /** A shot landing on something: what it is made of, then the short sizzle of the hot mark. */
  impact(kind: string, at: At) {
    const o = this.out(at, 0.34), v = 0.88 + Math.random() * 0.24;
    if (kind === 'metal') { this.zap(o, 2300 * v, 1100, 0.17, 0.34, { ratio: 2.76, bend: 0.5 }); this.tone(o, 'sine', 3150 * v, 3050 * v, 0.24, 0.09); this.hiss(o, 0.025, 0.5, 'highpass', 3400); }
    else if (kind === 'paint') { this.tone(o, 'triangle', 330 * v, 170, 0.13, 0.6); this.zap(o, 1500 * v, 700, 0.11, 0.24, { ratio: 2.76, bend: 0.6 }); this.hiss(o, 0.04, 0.5, 'bandpass', 2400, 1200); }
    else if (kind === 'wood') { this.tone(o, 'triangle', 440 * v, 150, 0.065, 0.85); this.hiss(o, 0.05, 0.7, 'bandpass', 1100, 600, 1.4); this.crackle(o, 3, 0.1, 0.42, 0.01); }
    else if (kind === 'cloth') this.hiss(o, 0.1, 1, 'lowpass', 900 * v, 180);
    else if (kind === 'rubber') { this.tone(o, 'sine', 170 * v, 70, 0.08, 0.8); this.hiss(o, 0.55, 0.26, 'bandpass', 3600 * v, 1700, 1.6, 0.02); }
    else if (kind === 'plastic') { this.tone(o, 'square', 620 * v, 280, 0.035, 0.18); this.hiss(o, 0.06, 0.6, 'bandpass', 1900, 900, 1.2); }
    else if (kind === 'snow') this.hiss(o, 0.16, 0.8, 'lowpass', 1700 * v, 380);
    else if (kind === 'ice') { this.hiss(o, 0.05, 0.6, 'highpass', 4600); for (const f of [2650, 4180]) this.tone(o, 'sine', f * v, f * v * 0.97, 0.12, 0.13); this.tone(o, 'sine', 190, 80, 0.06, 0.6); }
    else if (kind === 'wet') { this.hiss(o, 0.14, 0.75, 'bandpass', 1000 * v, 2700, 1.1); this.tone(o, 'sine', 270 * v, 90, 0.06, 0.6); }
    else if (kind === 'field') { this.zap(o, 480 * v, 1500, 0.2, 0.26, { ratio: 1.02, bend: 0.8, cut: 5000 }); return; }
    else { this.hiss(o, 0.08, 0.7, 'bandpass', 1300 * v, 400); this.tone(o, 'sine', 210 * v, 70, 0.05, 0.5); if (kind === 'stone') this.hiss(o, 0.22, 0.13, 'highpass', 2600, 4200, 0.7, 0.05); }
    this.hiss(o, 0.2, 0.09, 'highpass', 4200, 2600, 0.8, 0.02); this.crackle(o, 2, 0.14, 0.3, 0.03);
  }

  /** Glass that is hit but holds: a dry tick, and the crack running on. */
  crack(at: At) {
    const o = this.out(at, 0.42), v = 0.9 + Math.random() * 0.2;
    this.hiss(o, 0.045, 0.75, 'highpass', 4800 * v, 3600); for (const f of [2950, 4700]) this.tone(o, 'sine', f * v, f * v * 0.94, 0.07, 0.14); this.tone(o, 'triangle', 520 * v, 260, 0.04, 0.3); this.crackle(o, 3, 0.12, 0.5, 0.015);
  }

  /** A pane coming down: the burst, then splinters ringing, then all of it landing `drop` metres below. */
  shatter(at: At, size: number, drop = 1) {
    const o = this.out(at, 0.62 * size + 0.12), land = Math.min(1.6, Math.sqrt(Math.max(0, drop) / 4.9));
    this.hiss(o, 0.16, 0.95, 'bandpass', 3600, 2300, 0.5); this.hiss(o, 0.5, 0.42, 'highpass', 5400, 4200, 0.7, 0.01); this.tone(o, 'sine', 230, 70, 0.09, 0.6);
    const ring = (n: number, from: number, over: number, gain: number) => { for (let i = 0; i < n; i++) { const f = 2100 + Math.random() ** 1.5 * 5200; this.tone(o, 'sine', f, f * 0.985, 0.05 + Math.random() * 0.12, gain * (0.35 + Math.random() * 0.65), from + Math.random() ** 1.4 * over); } };
    ring(Math.round(7 + 5 * size), 0.02, 0.35, 0.10); ring(Math.round(8 + 7 * size), land, 0.42, 0.12); this.hiss(o, 0.3, 0.34 * size, 'highpass', 4600, 6200, 0.7, land); this.crackle(o, 5, 0.4, 0.4, land);
  }

  /** A lamp dies: glass pops, the current buzzes and lets go. */
  pop(at: At) { const o = this.out(at, 0.5), v = 0.9 + Math.random() * 0.2; this.hiss(o, 0.035, 0.9, 'highpass', 2600); this.tone(o, 'sine', 950 * v, 130, 0.07, 0.55); this.tone(o, 'sawtooth', 118, 56, 0.32, 0.11, 0.03); this.crackle(o, 5, 0.34, 0.5, 0.03); for (let i = 0; i < 4; i++) this.tone(o, 'sine', 3000 + Math.random() * 3000, 2900, 0.06, 0.07, 0.05 + Math.random() * 0.2); }
  /** Drinks rolling out of a broken machine. */
  cans(at: At) { const o = this.out(at, 0.5); for (let i = 0; i < 8; i++) { const d = 0.2 + Math.random() * 1.1, f = 700 + Math.random() * 700; this.tone(o, 'triangle', f, f * 0.8, 0.08, 0.26, d); this.hiss(o, 0.03, 0.3, 'bandpass', 2600, 1800, 2, d); } }
  /** A car complains, once. */
  chirp(at: At) { const o = this.out(at, 0.3); this.tone(o, 'square', 1750, 2150, 0.07, 0.13); }

  /** Your shot landing: a spark on armour. A head hit also rings, so you know without looking. */
  hit(head: boolean) {
    const o = this.out(undefined, 0.3);
    this.zap(o, head ? 2200 : 1300, head ? 1500 : 700, 0.05, 0.42, { ratio: 1.98, bend: 0.8 }); this.crackle(o, 2, 0.04, 0.45);
    if (head) for (const [f, g] of [[2349, 0.3], [3520, 0.14]]) this.tone(o, 'sine', f, f * 0.995, 0.2, g, 0.02);
  }
  /** Gear losing power: the note runs down while sparks jump. */
  kill() { const o = this.out(undefined, 0.34); this.zap(o, 880, 70, 0.42, 0.34, { ratio: 0.5, bend: 0.9, cut: 5200 }); this.tone(o, 'sine', 320, 60, 0.3, 0.25); this.crackle(o, 5, 0.32, 0.5, 0.03); }
  hurt() { const o = this.out(undefined, 0.6); this.tone(o, 'sine', 120, 45, 0.2, 1); this.hiss(o, 0.12, 0.5, 'lowpass', 900, 200); }
  /** Two flat beeps: no charge. */
  empty() { const o = this.out(undefined, 0.3); for (const d of [0, 0.07]) this.tone(o, 'square', 330, 300, 0.04, 0.12, d); }
  /** A beam going past your head: it drops in pitch as it goes by. */
  whiz(at: At) { const o = this.out(at, 0.5); this.zap(o, 1500, 420, 0.16, 0.07, { ratio: 1.02, bend: 0.5, cut: 4600 }); this.hiss(o, 0.12, 0.4, 'bandpass', 4600, 1400, 4); }
  /** Cell out, cell in, charged. */
  reload(stage: 0 | 1 | 2, long = false) {
    const o = this.out(undefined, 0.34);
    this.hiss(o, 0.05, 0.6, 'bandpass', [1500, 900, 2200][stage], 600, 2); this.tone(o, 'square', [420, 240, 640][stage], 140, 0.05, 0.24);
    if (long) { // The rifle: a longer bolt that travels both ways, and a magazine that seats with weight
      this.tone(o, 'sine', [150, 120, 135][stage], 52, 0.09, 0.42); if (stage === 2) { this.hiss(o, 0.09, 0.4, 'bandpass', 1300, 2600, 2.2); this.tone(o, 'triangle', 1900, 900, 0.03, 0.2, 0.05); }
    }
    if (stage === 0) this.tone(o, 'triangle', 700, 170, 0.24, 0.13, 0.02);
    if (stage === 1) this.tone(o, 'sine', 110, 150, 0.16, 0.2, 0.02);
    if (stage === 2) { this.tone(o, 'triangle', 280, 1120, 0.16, 0.14); this.tone(o, 'sine', 1480, 1480, 0.09, 0.09, 0.16); }
  }
  step(kind: 'wet' | 'metal' | 'snow', run: boolean) {
    const o = this.out(undefined, run ? 0.2 : 0.12);
    if (kind === 'wet') { this.hiss(o, 0.12, 0.8, 'bandpass', 900 + Math.random() * 500, 2400, 1.2); this.tone(o, 'sine', 90, 50, 0.07, 0.8); }
    // Dry snow squeaks as it packs
    else if (kind === 'snow') { this.hiss(o, 0.13, 0.75, 'bandpass', 1500 + Math.random() * 400, 700, 1.4); this.hiss(o, 0.07, 0.4, 'bandpass', 3100, 2200, 3, 0.05); this.tone(o, 'sine', 82, 48, 0.08, 0.6); }
    else { this.tone(o, 'triangle', 170 + Math.random() * 40, 70, 0.11, 0.9); this.hiss(o, 0.05, 0.4, 'bandpass', 1100, 500); }
  }
  /** A boost pad lets go: a thump, a note that shoots up, and air rushing past. */
  boost(leap: boolean) {
    const o = this.out(undefined, 0.42); if (o) o.connect(this.space);
    this.tone(o, 'sine', 170, 40, 0.24, 1); this.zap(o, 190, leap ? 1500 : 980, leap ? 0.42 : 0.28, 0.3, { ratio: 1.5, bend: 0.7, cut: 6000 });
    this.hiss(o, leap ? 0.7 : 0.4, 0.42, 'bandpass', 2600, 500, 1.1, 0.03); this.crackle(o, 3, 0.12, 0.4);
  }
  /** The gunship's gun winding up: a rising whine, so you know to move without looking. */
  charge(at: At) { const o = this.out(at, 1.1); this.tone(o, 'sawtooth', 210, 980, 0.62, 0.12); this.zap(o, 420, 1900, 0.62, 0.16, { ratio: 1.02, bend: 0.4, cut: 5200 }); for (const d of [0, 0.22, 0.44]) this.tone(o, 'square', 1240, 1200, 0.06, 0.14, d); }
  /** Coming down hard after a leap. */
  land(kind: 'wet' | 'metal' | 'snow') { this.step(kind, true); const o = this.out(undefined, 0.4); this.tone(o, 'sine', 115, 38, 0.16, 0.9); this.hiss(o, 0.16, 0.4, kind === 'wet' ? 'bandpass' : 'lowpass', 1500, 500); }
  pickup() { const o = this.out(undefined, 0.26); this.tone(o, 'triangle', 520, 780, 0.08, 0.5); this.tone(o, 'triangle', 780, 1180, 0.12, 0.5, 0.07); }
  stim() { const o = this.out(undefined, 0.4); this.hiss(o, 0.22, 0.5, 'highpass', 3000, 6000); this.tone(o, 'sine', 300, 620, 0.35, 0.4, 0.1); }
  ui(good = true) { const o = this.out(undefined, 0.16); this.tone(o, 'square', good ? 660 : 300, good ? 880 : 200, 0.05, 0.4); }
  door() { const o = this.out(undefined, 0.4); this.hiss(o, 0.55, 0.5, 'bandpass', 500, 1700, 1.5); this.tone(o, 'sawtooth', 70, 110, 0.4, 0.14); }
  objective() { const o = this.out(undefined, 0.24); [392, 587, 784].forEach((f, i) => this.tone(o, 'triangle', f, f, 0.24, 0.42, i * 0.09)); }
  jolt(power: number) { const o = this.out(undefined, 0.85 * power); this.tone(o, 'sine', 78, 26, 0.5, 1.2); this.hiss(o, 0.35, 0.8, 'lowpass', 700, 90); this.tone(o, 'triangle', 340, 190, 0.3, 0.2, 0.04); this.hiss(o, 0.5, 0.2, 'bandpass', 3200, 2200, 9, 0.05); }
  /** A gust on its way: wind that climbs for `secs`, with a howl in it. */
  gale(secs: number) {
    const o = this.out(undefined, 0.34), c = this.ctx; if (!o || !c) return;
    const t = c.currentTime;
    for (const [type, from, to, q, gain] of [['bandpass', 220, 900, 1.2, 0.8], ['bandpass', 380, 760, 16, 1.5], ['bandpass', 570, 1010, 22, 0.8]] as const) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + secs); f.frequency.exponentialRampToValueAtTime(from * 1.3, t + secs + 2.5);
      const g = c.createGain(); g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(gain, t + secs); g.gain.exponentialRampToValueAtTime(0.0008, t + secs + 2.5);
      s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + secs + 2.6);
    }
  }
  /** The generator: it coughs twice, then turns over. */
  engine(at: At) { const o = this.out(at, 0.8); for (const d of [0, 0.5, 1.1, 1.3, 1.46, 1.6]) { this.hiss(o, 0.16, 0.6, 'lowpass', 900, 120, 0.8, d); this.tone(o, 'sawtooth', 62, 38, 0.15, 0.4, d); } }
  /** A breaker as big as a door, and the hall waking up behind it. */
  breaker(at: At) { const o = this.out(at, 0.9); this.hiss(o, 0.05, 1, 'highpass', 1800); this.tone(o, 'square', 190, 60, 0.12, 0.5); this.tone(o, 'sine', 90, 34, 0.5, 1.1, 0.02); this.crackle(o, 5, 0.4, 0.5, 0.05); for (const [f, g] of [[50, 0.4], [100, 0.3], [150, 0.12]]) this.tone(o, 'sawtooth', f * 0.4, f, 2.4, g * 0.5, 0.15); }
  horn() { const o = this.out(undefined, 0.2); for (const f of [233, 294, 370]) { this.tone(o, 'sawtooth', f, f * 0.985, 1.5, 0.2); } }
  /** A shell on its way down. */
  shell(at: At) { const o = this.out(at, 0.5); this.tone(o, 'sine', 1900, 520, 0.95, 0.16); this.tone(o, 'triangle', 1912, 528, 0.95, 0.05); this.hiss(o, 0.95, 0.12, 'bandpass', 2600, 900); }
  explode(at: At) { const o = this.out(at, 0.9); this.hiss(o, 0.6, 1.2, 'lowpass', 3000, 80); this.tone(o, 'sine', 110, 26, 0.5, 1.2); this.zap(o, 1700, 45, 0.5, 0.5, { ratio: 1.41, bend: 1.2 }); this.crackle(o, 6, 0.55, 0.6, 0.05); }

  /** Dark, slow synth line. Drums arrive when the shooting does. */
  update(dt: number) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    this.heat += (this.tension - this.heat) * Math.min(1, dt * 0.9);
    if (!this.playing) { this.next = c.currentTime + 0.1; return; }
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const stepLen = 60 / 104 / 4;
    while (this.next < c.currentTime + 0.18) {
      const delay = this.next - c.currentTime, i = this.beat++, bar = Math.floor(i / 16) % 8, s = i % 16, hot = this.heat;
      const root = [36.71, 36.71, 43.65, 43.65, 32.7, 32.7, 48.99, 41.2][bar];
      const pattern = [1, 0, 1, 2, 0, 1, 0, 3, 1, 0, 2, 1, 0, 4, 0, 2][s];
      if (pattern && (hot > 0.25 || s % 4 === 0)) this.synth(root * [1, 1, 2, 3, 2.378][pattern], stepLen * 1.5, 0.15 + hot * 0.14, 240 + hot * 900, delay);
      if (s === 0 && bar % 2 === 0) for (const k of [4, 4.757, 5.993]) this.synth(root * k, stepLen * 30, 0.028, 620, delay, 0.8);
      if (hot > 0.35) {
        if (s % 4 === 0) this.tone(this.musicBus, 'sine', 135, 38, 0.17, 0.62 * hot, delay);
        if (s % 8 === 4) this.hiss(this.musicBus, 0.13, 0.3 * hot, 'bandpass', 1900, 900, 0.7, delay);
        if (s % 2) this.hiss(this.musicBus, 0.035, 0.12 * hot, 'highpass', 7500, 7500, 0.7, delay);
      }
      this.next += stepLen;
    }
  }

  private synth(freq: number, dur: number, gain: number, cut: number, delay: number, attack = 0.008) {
    const c = this.ctx!, t = c.currentTime + delay;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(cut * 2.2, t); f.frequency.exponentialRampToValueAtTime(cut, t + dur * 0.7);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    for (const d of [-5, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.02); }
    f.connect(g).connect(this.musicBus);
  }
}
