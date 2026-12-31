import { READY, isReady, readyOf, readyUrl, type Ready } from '../sounds/ready';
import { CLIPS, clipUrl, type Clip } from '../sounds/reload';
import type { BoostKind } from '../world/boost';
import { SCENES, isScene, sceneUrl, type Scene } from '../sounds/scenes';
import { LOW, PADS, SHOTS, isTake, takeUrl, type Take } from '../sounds/shots';
import { DRONE_CRASHES, DRONE_SHOTS, GUST_AT, SNIPES, THUNDERS, LAP, WORLD, isWorld, worldUrl, type World } from '../sounds/world';
import { SCORE, THING_TAKES, type ThingName } from '../sounds/things';
import type { WeaponId } from './Save';
import type { Matter } from '../entities/wounds';
import type { Passing } from '../world/airborne';
import type { Voice } from '../voice/lines';
import { ENCLOSED, SHADE, SPACES, STEPS, heard, tail, type SpaceId } from './Space';

export interface Ear { x: number; z: number; yaw: number }
const OPEN = 20000;
type At = { x: number; y?: number; z: number } | undefined;
type Floor = 'wet' | 'metal' | 'snow' | 'moss';
/** How near a magazine is to empty: 0 until the counter on the gun turns red, at a quarter, then up with every round to 1 on the last one. `left` is what is still in it after this shot. */
export const runningOut = (left: number, mag: number) => (left > mag * 0.25 ? 0 : 1 - left / (Math.floor(mag * 0.25) + 1));
/** What the last rounds add to a shot: an emptying magazine rings hollow. Its note in Hz climbs by a quarter up to the last round, starts after `at` seconds, where the shot leaves room for it, and must be over before the next one. */
export const LAST: Partial<Record<WeaponId, { note: number; at: number; secs: number; gain: number }>> = {
  pistol: { note: 1320, at: 0.035, secs: 0.08, gain: 0.48 }, smg: { note: 1560, at: 0.028, secs: 0.055, gain: 0.48 }, shotgun: { note: 820, at: 0.5, secs: 0.13, gain: 0.35 },
  raijin: { note: 540, at: 0.36, secs: 0.15, gain: 0.41 }, rifle: { note: 1500, at: 0.04, secs: 0.075, gain: 0.48 }, undertow: { note: 640, at: 0.31, secs: 0.17, gain: 0.41 }, monsoon: { note: 980, at: 0.03, secs: 0.05, gain: 0.54 },
};
/** How loud all of that may be. */
const TRAFFIC = 0.2;
/** How loud somebody speaks. */
const VOICE = 0.85;
/** Engines in the air: two notes close together, the air they push, and how strong the whole is. */
const ENGINES: Record<Passing['kind'], { hum: number; air: number; gain: number }> = {
  taxi: { hum: 104, air: 760, gain: 0.8 }, police: { hum: 118, air: 900, gain: 0.8 }, sedan: { hum: 96, air: 700, gain: 0.75 }, pale: { hum: 110, air: 820, gain: 0.75 },
  racer: { hum: 158, air: 1350, gain: 1 }, bus: { hum: 62, air: 430, gain: 1 }, hauler: { hum: 47, air: 330, gain: 1.15 }, courier: { hum: 236, air: 1900, gain: 0.45 },
};
/** The recording each of them flies with, and the note it was made for. */
const FLIES: Record<Passing['kind'], readonly ['loop-taxi' | 'loop-racer' | 'loop-hauler' | 'loop-courier', number]> = { taxi: ['loop-taxi', 104], police: ['loop-taxi', 104], sedan: ['loop-taxi', 104], pale: ['loop-taxi', 104], racer: ['loop-racer', 158], bus: ['loop-hauler', 54], hauler: ['loop-hauler', 54], courier: ['loop-courier', 236] };
/** The recordings that take the place of the noise under a background: which one, how much further its filter is open, and how loud. The first that this map has is taken. */
const BEDS = { rain: [['loop-rain', 0.2]], rail: [['loop-rail', 8], ['loop-diesel', 14], ['loop-hauler', 6]], wind: [['loop-wind', 6]], hum: [['loop-hum', 9]] } as const;
type Bed = keyof typeof BEDS;
type Loop = 'drone-fly' | 'storm-wind' | 'sea-storm' | 'wood-night' | 'wood-river' | Extract<World, `loop-${string}` | `music-${string}`>;
interface Engine { gain: GainNode; cut: BiquadFilterNode; pan: StereoPannerNode; pitch: (k: number) => void; stop: () => void; wall: number; looked: number }
/** How loud a recording lies under a background, against the noise it took the place of. */
const BED_GAIN = { rain: { 'loop-rain': 8 }, rail: { 'loop-rail': 1, 'loop-diesel': 0.6, 'loop-hauler': 0.9 }, wind: { 'loop-wind': 1.2 }, hum: { 'loop-hum': 0.4 } };
/** How a sound comes into the world. */
interface Way {
  /** How much a wall in between counts, 0 to 1. Warnings get 0: nobody should die because a pillar hid the sound of it. */
  wall?: number;
  /** Loud enough to be heard from far, so it arrives late. Never for what the player must react to. */
  big?: boolean;
  /** Below 1 for what is so big that distance hardly matters: at 0.4, 50 m sound like 20. It still comes as late as it should. */
  reach?: number;
  /** For the player's own sounds: a little to the left or right, and whether the walls answer. */
  side?: number; room?: boolean;
}
/** A drone in the air, as the ears need it. */
export interface Buzzing { pos: { x: number; y: number; z: number }; pace: number; hurt: boolean }
/** So many drones are heard flying at once, from so near. More would be one noise in which nobody finds the nearest. */
export const BUZZ = { most: 3, far: 32 } as const;
interface Playing { gain: GainNode; src: AudioBufferSourceNode }
/** The loudest the speakers can do is 1. Up to here nothing is touched; above it peaks are rounded off, where the browser would cut them flat. */
const CLEAN = 0.96;
/** So many sounds of the world within a fifth of a second are a roar. One more faint one would not be heard, only paid for. */
const ROAR = 26, FAINT = 0.22;
/** Small things that fall over: notes, how long they ring, how loud, then the dull part of the knock. None on 2349 or 3520 Hz, the ping of a head hit. */
const HITS = { metal: 1, paint: 1, wood: 1, cloth: 1, rubber: 1, plastic: 1, snow: 1, ice: 1, wet: 1, field: 1, stone: 1 };
/** How loud the feet of a runner are, against the player's own on the same ground. */
const SCURRY = 0.85;
const LOOSE: Record<string, { ring: readonly (readonly [hz: number, gain: number, secs: number])[]; wave: OscillatorType; tap: number; body: number; again: number }> = {
  tin: { ring: [[790, 0.34, 0.09], [1290, 0.26, 0.07], [1980, 0.16, 0.05]], wave: 'triangle', tap: 3000, body: 0, again: 0.075 },
  glass: { ring: [[1660, 0.3, 0.16], [2760, 0.2, 0.12], [4300, 0.11, 0.07]], wave: 'sine', tap: 5200, body: 0, again: 0.09 },
  steel: { ring: [[236, 0.28, 0.3], [617, 0.25, 0.26], [1130, 0.18, 0.19], [1870, 0.1, 0.12]], wave: 'sine', tap: 2400, body: 0.38, again: 0 },
  card: { ring: [[148, 0.5, 0.06]], wave: 'triangle', tap: 620, body: 0.3, again: 0 },
  plastic: { ring: [[318, 0.4, 0.06], [540, 0.22, 0.045]], wave: 'triangle', tap: 1500, body: 0.25, again: 0.06 },
};

/** Seconds after a shot of the Raijin at which its bolt is worked. The hands do it then too: `CYCLE` in `Player.ts`. */
const BOLT_AT = 0.52;
/** Shots of the Cicada in a second, how many of them its loop holds, seconds it goes on after the last one asked for (longer than a slow frame), and how loud it is. */
const RATE = 20, ROUND = 18, HOLD = 0.085, LOUD = 1.3;
/**
 * The Cicada, `ROUND` shots that run into each other and round to the beginning again. Twenty separate shots a second would
 * sound like a sewing machine, so each one is still falling when the next begins, over a hum and a tear that never stop.
 * Its middle is hollow: that is where enemy guns, feet and doors are heard.
 */
function tearing(rate: number, shots: Float32Array[] = []): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const step = Math.round(rate / RATE), n = step * ROUND, one = new Float32Array(n), ears: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(n), new Float32Array(n)];
  // Six barrels, none quite like the next
  const loud = [1, 0.84, 0.95, 0.8, 0.98, 0.88], tuned = [1, 1.035, 0.975, 1.02, 0.96, 1.01];
  if (shots.length) for (let i = 0; i < ROUND; i++) { const x = shots[(i * 2 + (i % 3 ? 0 : 1)) % shots.length], k = SHOTS.mg.gain * loud[i % 6] * (0.94 + Math.random() * 0.12), v = tuned[i % 6]; for (let p = 0; p * v < x.length - 1; p++) one[(i * step + p) % n] += k * x[Math.floor(p * v)]; }
  else for (let i = 0; i < ROUND; i++) round(one, i * step, rate, loud[i % 6] * (0.94 + Math.random() * 0.12), tuned[i % 6] * (0.985 + Math.random() * 0.03));
  hum(one, rate); hollow(one, rate, 900, 0.75, -9);
  for (const d of ears) { rip(d, rate, step); for (let i = 0; i < n; i++) d[i] += one[i]; }
  return ears;
}
/** One shot: a thump, and a high clean note that falls. */
function round(d: Float32Array, from: number, rate: number, k: number, v: number) {
  const n = d.length, end = Math.round(rate * 0.2); let low = 0, main = 0, mod = 0;
  for (let i = 0; i < end; i++) {
    const t = i / rate, f = v * (300 + 2000 * Math.exp(-t / 0.034)), up = Math.min(1, t / 0.0012);
    low += (54 + 105 * Math.exp(-t / 0.022)) / rate; mod += (f * 2.02) / rate; main += (f + f * 0.85 * Math.sin(6.2832 * mod)) / rate;
    d[(from + i) % n] += k * up * (0.62 * Math.sin(6.2832 * low) * Math.exp(-t / 0.036) + 0.21 * Math.sin(6.2832 * main) * Math.exp(-t / 0.032) + 0.2 * (Math.random() * 2 - 1) * Math.exp(-t / 0.005));
  }
}
/** What the six barrels make together. Whole shares of the loop only, so it closes on itself. */
function hum(d: Float32Array, rate: number) {
  for (const [f, g] of [[60, 0.1], [120, 0.2], [180, 0.09], [240, 0.1], [360, 0.05], [480, 0.022]]) { const w = (6.2832 * f) / rate, a = Math.random() * 6; for (let i = 0; i < d.length; i++) d[i] += g * Math.sin(w * i + a) * (0.82 + 0.18 * Math.cos((6.2832 * RATE * i) / rate)); }
}
/** Cloth tearing, or current: noise in a crowd of tiny snaps. */
function rip(d: Float32Array, rate: number, step: number) {
  const lowA = 1 - Math.exp((-6.2832 * 2300) / rate), highA = 1 - Math.exp((-6.2832 * 7000) / rate), fall = Math.exp(-1 / (rate * 0.0045)); let a = 0, b = 0, e = 0;
  for (let i = -step; i < d.length; i++) { const w = Math.random() * 2 - 1; a += (w - a) * highA; b += (a - b) * lowA; e *= fall; if (Math.random() < 240 / rate) e = Math.min(1.2, e + 0.35 + Math.random() * 0.6); if (i >= 0) d[i] = (a - b) * (0.14 + 0.3 * e) * (0.8 + 0.2 * Math.cos((6.2832 * i) / step)); }
}
/** Takes `db` out round `hz`, twice round the loop so that its seam cannot be heard. */
function hollow(d: Float32Array, rate: number, hz: number, q: number, db: number) {
  const A = Math.pow(10, db / 40), w = (6.2832 * hz) / rate, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al / A, b0 = (1 + al * A) / a0, b1 = (-2 * c) / a0, b2 = (1 - al * A) / a0, a2 = (1 - al / A) / a0, n = d.length, x = d.slice(); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n * 2; i++) { const v = x[i % n], y = b0 * v + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; if (i >= n) d[i - n] = y; }
}

/** Every sound of the game. They are recordings (`src/sounds`, `src/voice`); what stands in for a missing one is made here from oscillators and noise. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicBus!: GainNode;
  /** Rain, wind, engines and music go through this. It steps back while somebody speaks. */
  private under!: GainNode;
  /** The way to the walls around the player, each 3 dB louder than the one before. What is far away is heard mostly by them. */
  private walls: GainNode[] = [];
  /** The echo of every space this map has. Only the one the player is in gets any sound. */
  private rooms = new Map<SpaceId, { way: GainNode; echo: ConvolverNode }>();
  private room: SpaceId = 'street';
  private spaces: readonly SpaceId[] = [];
  private leaving: { room: SpaceId; at: number } | null = null;
  /** The rifle's own echo in the open. Its sound was chosen by ear together with this one. */
  private range!: ConvolverNode;
  /** Seconds the sound being made is late, because it is far away. Set by `out`, added by everything that plays into it. */
  private late = 0;
  /** How far behind the player it is, 0 to 1, and how many metres away. Set together with `late`. */
  private back = 0;
  private away = 0;
  private foot = 1;
  private lately: number[] = [];
  private knocks: { kind: string; at: number }[] = [];
  /** The Cicada's loop and its own way out, which steps back for a blast. A player of the loop only exists while the gun fires. */
  private gun: { loop: AudioBuffer; bus: GainNode; keep: GainNode; src: AudioBufferSourceNode; until: number } | null = null;
  private whirr: { gain: GainNode; band: BiquadFilterNode; notes: OscillatorNode[]; told: AudioBufferSourceNode | null; stop: () => void; share: number } | null = null;
  private flying: { at: () => { x: number; y: number; z: number } | null; gain: GainNode; cut: BiquadFilterNode; pan: StereoPannerNode; pitch: (k: number) => void; stop: () => void; d: number; t: number }[] = [];
  /** Everything in the world is heard through this. Wide open, except for somebody who is dying. */
  private veil!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private beds: Partial<Record<Bed, { gain: GainNode; filter: BiquadFilterNode; level: number; cutoff: number; noise: AudioNode; told: { id: Loop; open: number; src: AudioBufferSourceNode; gain: GainNode } | null }>> = {};
  private volume = 0.8;
  private music = 0.5;
  private next = 0;
  private beat = 0;
  private heat = 0;
  ear: Ear = { x: 0, z: 0, yaw: 0 };
  /** How much stands between the ears and a place, 0 to 1. Asked once for each sound. */
  blocked: (at: { x: number; y?: number; z: number }) => number = () => 0;
  /** 0 calm, 1 in a fight. */
  tension = 0;
  playing = false;

  /** Browsers only allow sound after a click, so call this from one. */
  unlock() {
    if (this.ctx) { this.wake(); return; }
    const c = (this.ctx = new AudioContext()); void this.fetched(['ui', 'objective']); // Heard before any mission has loaded
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 8;
    // The curve covers -1 to 1, so the sound goes in at a third and nothing up to 3 is cut
    const third = c.createGain(), round = c.createWaveShaper(), curve = new Float32Array(6145); third.gain.value = 1 / 3;
    for (let i = 0; i < curve.length; i++) { const x = (i / 3072 - 1) * 3, a = Math.abs(x); curve[i] = a <= CLEAN ? x : Math.sign(x) * (CLEAN + (0.999 - CLEAN) * Math.tanh((a - CLEAN) / (0.999 - CLEAN))); }
    round.curve = curve;
    this.master = c.createGain(); this.master.connect(limiter).connect(third).connect(round).connect(c.destination);
    this.veil = c.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.Q.value = 0.3; this.veil.frequency.value = OPEN; this.veil.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(this.veil);
    this.under = c.createGain(); this.under.connect(this.veil); this.musicBus = c.createGain(); this.musicBus.connect(this.under);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const open = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const t = open.getChannelData(ch); for (let i = 0; i < t.length; i++) t[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / t.length, 3.2); }
    this.range = c.createConvolver(); this.range.buffer = open;
    const wet = c.createGain(); wet.gain.value = 0.28; this.range.connect(wet).connect(this.veil);
    for (let i = 0; i <= STEPS; i++) { const g = c.createGain(); g.gain.value = Math.pow(10, (i * 3) / 20); this.walls.push(g); }
    this.prepare(this.spaces);
    for (const [k, type, f] of [['rain', 'highpass', 1500], ['rail', 'lowpass', 160], ['wind', 'bandpass', 500], ['hum', 'lowpass', 90]] as const) {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = k === 'rail' ? 0.5 : 1;
      const filter = c.createBiquadFilter(); filter.type = type; filter.frequency.value = f;
      const gain = c.createGain(); gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.under); src.start();
      this.beds[k] = { gain, filter, level: 0, cutoff: f, noise: src, told: null };
    }
    this.levels(this.volume, this.music);
    // A page nobody looks at stops drawing but would go on sounding. Phones also take the sound away for a call and wait for a touch before they give it back
    document.addEventListener('visibilitychange', this.wake);
    for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, this.wake, true);
  }
  private wake = () => {
    const c = this.ctx; if (!c || c.state === 'closed') return;
    if (document.hidden) void c.suspend().catch(() => {}); else if (c.state !== 'running') void c.resume().catch(() => {});
  };

  /** Makes the echo of every space a map has, and forgets the others. A few milliseconds each, so call it while the map loads. */
  prepare(spaces: readonly SpaceId[]) {
    this.spaces = spaces; if (!this.ctx || !spaces.length) return;
    for (const w of this.walls) w.disconnect();
    for (const q of this.rooms.values()) { q.way.disconnect(); q.echo.disconnect(); }
    this.rooms.clear(); this.leaving = null; for (const id of spaces) this.build(id);
    this.enter(spaces.includes(this.room) ? this.room : spaces[0]).gain.value = 1;
    this.gun?.bus.disconnect(); this.gun = spaces.includes('bowl') ? this.belt() : null;
  }
  private build(id: SpaceId) {
    const c = this.ctx!, had = this.rooms.get(id); if (had) return had;
    const ears = tail(SPACES[id], c.sampleRate), b = c.createBuffer(2, ears[0].length, c.sampleRate); ears.forEach((d, i) => b.copyToChannel(d, i));
    const way = c.createGain(), echo = c.createConvolver(); way.gain.value = 0; echo.normalize = false; echo.buffer = b; way.connect(echo).connect(this.veil);
    const q = { way, echo }; this.rooms.set(id, q); return q;
  }
  private enter(id: SpaceId) { this.room = id; const { way } = this.build(id); for (const w of this.walls) w.connect(way); return way; }
  private leave(id: SpaceId) { const q = this.rooms.get(id); if (q) for (const w of this.walls) w.disconnect(q.way); }
  /** Where the player is, every frame. What was heard in the last place dies away there while the new one takes over. */
  place(id: SpaceId) {
    const c = this.ctx; if (!c) { this.room = id; return; }
    // Unplugged once it is silent: an echo that gets no sound costs nothing
    const q = this.leaving; if (q && (c.currentTime > q.at || id !== this.room)) { if (q.room !== id) this.leave(q.room); this.leaving = null; }
    if (id === this.room) return;
    const t = c.currentTime, was = this.rooms.get(this.room); if (was) { was.way.gain.setTargetAtTime(0, t, 0.12); this.leaving = { room: this.room, at: t + 1.2 }; }
    this.enter(id).gain.setTargetAtTime(1, t, 0.12);
  }

  levels(volume: number, music: number) {
    this.volume = volume; this.music = music;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(music * 0.55, this.ctx.currentTime, 0.1);
  }

  /** Background layers, 0..1 each. `rail` brightens as the train enters a tunnel. */
  bed(k: Bed, level: number, cutoff?: number) {
    const b = this.beds[k];
    if (!b || !this.ctx) return;
    // Asked for every frame, told to the sound card only when it changes
    if (Math.abs(level - b.level) > 0.002 || (level !== b.level && !level)) { b.level = level; b.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.25); }
    if (cutoff && Math.abs(cutoff - b.cutoff) > 4) { b.cutoff = cutoff; b.filter.frequency.setTargetAtTime(cutoff * (b.told?.open ?? 1), this.ctx.currentTime, 0.3); }
  }

  /** Puts recordings under the backgrounds, those this map has; noise stays where there is none. A recording already has its own colour, so its filter only takes the edge off. */
  private bedding(has: ReadonlySet<string>) {
    const c = this.ctx; if (!c) return;
    for (const k of Object.keys(BEDS) as Bed[]) {
      const b = this.beds[k], want = BEDS[k].find(([id]) => has.has(id) && this.clips.has(id)); if (!b || b.told?.id === want?.[0]) continue;
      if (b.told) { b.told.src.stop(); b.told.gain.disconnect(); b.told = null; } else b.noise.disconnect();
      if (want) { const src = this.endless(want[0]), gain = c.createGain(); gain.gain.value = BED_GAIN[k][want[0] as keyof (typeof BED_GAIN)[Bed]]; src.connect(gain).connect(b.filter); b.told = { id: want[0], open: want[1], src, gain }; } else b.noise.connect(b.filter);
      b.filter.type = want ? (k === 'rain' ? 'highpass' : 'lowpass') : ({ rain: 'highpass', rail: 'lowpass', wind: 'bandpass', hum: 'lowpass' } as const)[k]; b.filter.frequency.value = b.cutoff * (want?.[1] ?? 1);
    }
  }
  /** Hearing goes dull, or comes back. */
  muffle(on: boolean) { if (this.ctx) this.veil.frequency.setTargetAtTime(on ? 420 : OPEN, this.ctx.currentTime, on ? 0.12 : 0.04); }
  /** For what is heard inside the head and not through the ears. */
  private inside(gain: number): AudioNode | null { const c = this.ctx; this.late = 0; if (!c || c.state !== 'running') return null; const g = c.createGain(); g.gain.value = gain; g.connect(this.master); return g; }
  /** The last hit: one deep blow, and ears that ring. */
  dying() { if (this.recorded('death')) return; const o = this.inside(0.44); this.tone(o, 'sine', 96, 24, 0.95, 1.1); this.hiss(o, 0.4, 0.55, 'lowpass', 1100, 60); this.zap(o, 520, 40, 0.7, 0.2, { ratio: 0.5, bend: 1.1, cut: 1600 }); for (const [f, g] of [[2960, 0.05], [3010, 0.035]]) this.tone(o, 'sine', f, f * 0.985, 2.6, g, 0.06); }
  /** A bullet seen from beside it: the floor drops away, and air swells until it arrives after `secs`. */
  flight(secs: number) {
    if (this.recorded('headshot-flight', secs)) return;
    const o = this.inside(0.34); if (!o || !this.ctx) return;
    this.tone(o, 'sine', 118, 34, secs, 0.75); this.swell(o, secs, 0.5, 240, 2600); this.zap(o, 190, 420, secs, 0.1, { ratio: 1.01, bend: 0.3, cut: 1800 });
  }
  /** It is there. */
  strike() { const o = this.inside(0.42); if (this.thing(o, 'fall')) return; this.tone(o, 'sine', 130, 27, 0.8, 1.05); this.hiss(o, 0.09, 0.7, 'highpass', 2600); this.hiss(o, 0.5, 0.5, 'lowpass', 1500, 70); this.zap(o, 1400, 90, 0.5, 0.26, { ratio: 1.41, bend: 1, cut: 4200 }); }
  /** The bullet of a great shot is there. */
  headshot() { if (!this.recorded('headshot-hit')) this.strike(); }
  private scene: Playing | null = null;
  /** Plays the recording of a scene, one at a time. With `left` it starts late enough to end after so many seconds. False when there is none. */
  private recorded(id: Scene, left = Infinity) {
    const q = this.clips.get(id), c = this.ctx, o = q ? this.inside(SCENES[id].gain) : null; if (!q || !c || !(o instanceof GainNode)) return false;
    this.hush(); const src = c.createBufferSource(); src.buffer = q.b; src.connect(o); src.start(c.currentTime, q.skip + Math.max(0, SCENES[id].secs - left)); this.scene = { gain: o, src }; return true;
  }
  /** Ends it, quickly but without a click. */
  private hush() { const s = this.scene, c = this.ctx; if (!s || !c) return; s.gain.gain.setTargetAtTime(0, c.currentTime, 0.02); s.src.stop(c.currentTime + 0.15); this.scene = null; }
  /** Noise that grows instead of dying away. */
  private swell(to: AudioNode, dur: number, gain: number, freq: number, end: number) {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(end, t + dur); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.96); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  /** Two soft thumps. `k` is how strong the heart still is. */
  heart(k: number) { const o = this.inside(0.32 * k); if (this.thing(o, 'heart')) { this.thing(o, 'heart', 0.88, 0.2, 0.7); return; } this.tone(o, 'sine', 66, 34, 0.17, 1.1); this.tone(o, 'sine', 58, 30, 0.22, 0.8, 0.2); }
  /** Somebody goes down: cloth, then weight. */
  drop(kind: Floor) { this.step(kind, true); const o = this.inside(0.4); if (this.thing(o, 'drop', 0.95 + Math.random() * 0.1)) return; this.tone(o, 'sine', 84, 30, 0.26, 0.9); this.hiss(o, 0.2, 0.4, 'lowpass', 700, 120); }

  quiet() { this.muffle(false); this.hush(); this.ease(this.air); this.ease(this.readied); this.air = this.readied = null; for (const q of [...this.coming, ...this.sighted.values()]) this.ease(q); this.sighted.clear(); this.coming = []; for (const e of [...this.buzz.values(), ...this.skies.values()]) this.ease(e); this.buzz.clear(); this.skies.clear(); for (const k of ['rain', 'rail', 'wind', 'hum'] as const) this.bed(k, 0); this.playing = false; if (this.band) { for (const s of this.band.srcs) s.stop((this.ctx?.currentTime ?? 0) + 0.3); for (const g of [this.band.calm.gain, this.band.fight.gain]) { g.cancelScheduledValues(0); g.setTargetAtTime(0, this.ctx?.currentTime ?? 0, 0.05); } this.band = null; } this.spin(0); for (const q of this.flying) q.stop(); this.flying = []; for (const e of this.engines.values()) e.stop(); this.engines.clear(); }

  private out(at: At, gain: number, o: Way = {}): AudioNode | null {
    const c = this.ctx; this.late = this.back = this.away = 0;
    if (!c || c.state !== 'running') return null;
    const g = c.createGain();
    if (!at) {
      g.gain.value = gain; if (o.room) g.connect(this.walls[0]);
      if (o.side) { g.gain.value *= 1.4; const p = c.createStereoPanner(); p.pan.value = o.side; g.connect(p).connect(this.sfx); } else g.connect(this.sfx);
      return g;
    }
    const { x, z, yaw } = this.ear, dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz), sin = Math.sin(yaw), cos = Math.cos(yaw), wall = o.wall ?? 1;
    const h = heard(d * (o.reach ?? 1), d < 0.5 ? 1 : -(dx * sin + dz * cos) / d, wall && d > 1.5 ? this.blocked(at) * wall : 0, o.big), t = c.currentTime;
    if (wall) { while (this.lately.length && this.lately[0] < t - 0.2) this.lately.shift(); if (this.lately.length >= ROAR && h.gain * gain < FAINT) return null; this.lately.push(t); }
    this.late = o.reach ? heard(d, 1, 0, o.big).late : h.late; this.back = h.behind; this.away = d; g.gain.value = gain * h.gain;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = h.cut;
    const pan = c.createStereoPanner();
    pan.pan.value = d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * cos - dz * sin) / d));
    g.connect(lp); lp.connect(this.walls[h.walls]); pan.connect(this.sfx);
    // The head shades what is behind it. Two speakers cannot say front or back in any other way
    if (h.behind > 0.05) { const s = c.createBiquadFilter(); s.type = 'highshelf'; s.frequency.value = 2000; s.gain.value = h.behind * SHADE * (0.3 + 0.7 * wall); lp.connect(s).connect(pan); } else lp.connect(pan);
    return g;
  }

  private hiss(to: AudioNode | null, dur: number, gain: number, type: BiquadFilterType, freq: number, end = freq, q = 0.8, delay = 0) {
    if (!to || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + this.late + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  private tone(to: AudioNode | null, type: OscillatorType, from: number, end: number, dur: number, gain: number, delay = 0) {
    if (!to || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + this.late + delay;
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
    const c = this.ctx, t = c.currentTime + this.late + (o.delay ?? 0), ratio = o.ratio ?? 1.5, bend = o.bend ?? 1;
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
  shot(kind: WeaponId | 'guard' | 'heavy' | 'drone' | 'marksman', at?: At, low = 0) {
    if (!at) { this.ease(this.readied); this.readied = null; }
    const o = this.out(at, at ? 0.8 : 0.62, { big: true, reach: kind === 'marksman' ? 0.3 : 1 }), v = 0.95 + Math.random() * 0.1; // No two shots quite alike
    if (o && !at) o.connect((kind === 'rifle' || kind === 'undertow' || kind === 'raijin') && !ENCLOSED.has(this.room) ? this.range : this.walls[0]);
    if (!at && kind in SHOTS && this.fired(o, kind as WeaponId, 0.97 + Math.random() * 0.06)) {
      // The echo of the valley and of the sea, and what the hands do after the shot, are not in the recording
      if (kind === 'rifle') this.valley(o, v); else if (kind === 'undertow') { this.swells(o, v); this.play(o, 'rifle-bolt', 0.3, 0.86, 0.11); } else if (kind === 'raijin') this.play(o, 'raijin-bolt', 0.5, 1, BOLT_AT); else if (kind === 'shotgun') this.play(o, 'shotgun-pump', 0.3, 1, 0.42);
    } else if (kind === 'pistol') {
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
      this.valley(o, v);
    } else if (kind === 'shotgun') {
      this.zap(o, 900 * v, 55, 0.36, 0.65, { ratio: 1.41, bend: 1.4, cut: 6500 }); this.zap(o, 2100 * v, 90, 0.2, 0.4, { ratio: 2.76, bend: 1, cut: 11000 }); this.hiss(o, 0.05, 0.8, 'highpass', 2800); this.tone(o, 'sine', 150, 32, 0.3, 1.3); this.hiss(o, 0.26, 0.8, 'lowpass', 4200, 220);
      // Pump: latch, recharge, latch
      this.tone(o, 'square', 420, 260, 0.03, 0.1, 0.42); this.tone(o, 'triangle', 210, 880, 0.2, 0.16, 0.44); this.tone(o, 'square', 320, 480, 0.03, 0.1, 0.62);
    } else if (kind === 'undertow') {
      // The deepest of all: a blow in the chest, a long falling note under it, and then the shot rolling away over the water
      this.hiss(o, 0.022, 0.7, 'highpass', 2600); this.tone(o, 'sine', 128 * v, 27, 0.5, 0.9); this.tone(o, 'sine', 71 * v, 31, 0.85, 0.44, 0.03); this.tone(o, 'triangle', 256 * v, 58, 0.34, 0.24); /* Small speakers have no bass: this one is heard there */ this.zap(o, 540 * v, 42, 0.3, 0.5, { ratio: 0.5, bend: 1.6, cut: 1900 }); this.hiss(o, 0.2, 0.75, 'lowpass', 1500, 130, 0.8, 0.004);
      this.swells(o, v);
      this.tone(o, 'square', 330 * v, 210, 0.03, 0.1, 0.13); this.hiss(o, 0.03, 0.42, 'bandpass', 1900, 1100, 2.4, 0.13); this.tone(o, 'triangle', 205, 120, 0.05, 0.24, 0.27); this.hiss(o, 0.025, 0.4, 'bandpass', 1500, 900, 2.4, 0.27); // The bolt, slow and heavy
    } else if (kind === 'raijin') {
      // The biggest: a whip crack, a wall of air, and a long roll through the hills. Then the bolt, back and home
      this.hiss(o, 0.03, 1, 'highpass', 2200); this.tone(o, 'sine', 104 * v, 24, 0.75, 1.25); this.tone(o, 'triangle', 232 * v, 48, 0.42, 0.4); this.zap(o, 760 * v, 36, 0.4, 0.6, { ratio: 0.5, bend: 1.7, cut: 2600 }); this.hiss(o, 0.5, 1, 'lowpass', 2200, 90);
      this.swells(o, v); this.tone(o, 'square', 290 * v, 190, 0.03, 0.1, BOLT_AT); this.hiss(o, 0.035, 0.45, 'bandpass', 1700, 1000, 2.4, BOLT_AT + 0.2);
    } else if (kind === 'marksman') {
      // Far away and dangerous: a crack that is over at once, and its roll
      if (!this.one(o, 'wood-snipe', SNIPES, v)) { this.zap(o, 640 * v, 60, 0.2, 0.9, { ratio: 0.73, bend: 1.3, cut: 2600, type: 'sawtooth' }); this.tone(o, 'sine', 120, 30, 0.4, 1.1); this.hiss(o, 0.8, 0.5, 'lowpass', 700, 70); }
    } else if (kind === 'monsoon') {
      // Twelve blows a second, so each is short: a hammer on an anvil, the link that falls, never the hum of the Cicada
      this.tone(o, 'sine', 158 * v, 41, 0.085, 1.12); this.zap(o, 720 * v, 96, 0.06, 0.4, { ratio: 1.41, bend: 1.2, cut: 3600 }); this.hiss(o, 0.028, 0.56, 'bandpass', 1900 * v, 800, 0.9); this.tone(o, 'triangle', 505 * v, 470, 0.035, 0.12, 0.008);
      if (Math.random() < 0.4) this.hiss(o, 0.012, 0.16, 'bandpass', 5200 * v, 4600, 6, 0.045);
    } else if (kind === 'drone') {
      if (!this.one(o, 'drone-shot', DRONE_SHOTS, v)) for (const d of [0, 0.045]) this.zap(o, 2100 * v, 520, 0.06, 0.21, { ratio: 3.01, bend: 0.6, delay: d });
    } else if (kind === 'heavy' || kind === 'guard' ? this.thing(o, `foe-${kind}`, v) : false) { // A recording
    } else if (kind === 'heavy') {
      // Bigger than a guard's: a slug that thuds, and the feed clattering after it
      this.zap(o, 235 * v, 46, 0.17, 0.8, { ratio: 0.51, bend: 1.9, cut: 1500, type: 'sawtooth' }); this.tone(o, 'sine', 98, 34, 0.17, 1.1); this.hiss(o, 0.08, 0.5, 'lowpass', 900, 260);
      this.hiss(o, 0.022, 0.5, 'bandpass', 2300 * v, 1900, 5, 0.044); this.tone(o, 'square', 395 * v, 350, 0.028, 0.09, 0.046);
    } else {
      this.zap(o, 760 * v, 110, 0.12, 0.6, { ratio: 0.73, bend: 1.3, cut: 3400, type: 'sawtooth' }); this.tone(o, 'sine', 165, 48, 0.1, 0.8); this.hiss(o, 0.05, 0.4, 'bandpass', 1700, 600);
    }
    if (low > 0) this.lastRound(o, LAST[kind as WeaponId], low);
  }
  /** The valley answers the rifle: a low rush, then two far walls. */
  private valley(o: AudioNode | null, v: number) { this.hiss(o, 0.34, 0.16, 'lowpass', 1500 * v, 140, 0.8, 0.02); this.hiss(o, 0.2, 0.045, 'bandpass', 760 * v, 340, 1.2, 0.19); this.hiss(o, 0.26, 0.03, 'bandpass', 520 * v, 240, 1.2, 0.36); }
  private swells(o: AudioNode | null, v: number) { for (const [d, g, f] of [[0.17, 0.15, 520], [0.42, 0.095, 380], [0.78, 0.055, 290], [1.2, 0.03, 220]]) this.hiss(o, 0.4, g, 'lowpass', f * v, 90, 0.9, d); /* Each swell throws a little of it back, later and duller */ }
  /** Over the shot itself, which stays as it is: a hollow ring, and on the very last round the bolt that stays open. */
  private lastRound(o: AudioNode | null, q: (typeof LAST)[WeaponId], k: number) {
    if (!q) return; const f = q.note * (1 + 0.25 * k), loud = q.gain * (0.4 + 0.6 * k);
    const ring = this.play(o, 'low-ring', loud * LOW.ring.gain, f / LOW.ring.note, q.at);
    if (ring) { const e = this.ctx!.currentTime + q.at + q.secs; ring.gain.gain.setTargetAtTime(0, e - q.secs * 0.45, q.secs * 0.15); ring.src.stop(e + 0.02); }
    else { this.tone(o, 'sine', f, f * 0.985, q.secs, loud, q.at); this.hiss(o, 0.012, loud * 0.9, 'bandpass', 4400, 3800, 3, q.at); }
    if (k < 1) return; const t = q.at + q.secs * 0.7;
    if (this.play(o, 'low-bolt', LOW.bolt.gain, 1, t)) return;
    this.tone(o, 'square', 540, 330, 0.03, 0.16, t); this.hiss(o, 0.022, 0.6, 'bandpass', 2700, 1700, 1.6, t); this.tone(o, 'triangle', 310, 165, 0.07, 0.42, t + 0.05); this.hiss(o, 0.03, 0.4, 'bandpass', 1500, 900, 1.8, t + 0.05);
  }

  /** A runner's knife. Up: steel drawn along steel, a hiss that climbs, so the ear turns round in time. Behind the player it is lower and has a growl under it. Then air, or cloth and armour giving way. */
  knife(what: 'raise' | 'miss' | 'cut', at: At) {
    const o = this.out(at, what === 'cut' ? 0.7 : 0.8, { wall: what === 'raise' ? 0 : 1 }), b = this.back, v = (0.94 + Math.random() * 0.12) * (what === 'raise' ? 1 - 0.1 * b : 1);
    if (this.thing(o, `knife-${what}`, v)) return;
    if (what === 'raise') { this.hiss(o, 0.3, 0.62 * (1 + 0.4 * b), 'bandpass', 2300 * v, 7600, 3.2); this.hiss(o, 0.2, 0.3, 'bandpass', 5200 * v, 8800, 9, 0.05); for (const [f, g] of [[3080, 0.1], [4630, 0.055]]) this.tone(o, 'sine', f * v, f * v * 1.12, 0.34, g, 0.03); this.zap(o, 160, 340, 0.3, 0.1 + 0.2 * b, { ratio: 2.02, bend: 0.5, cut: 1800 }); }
    else if (what === 'miss') { this.hiss(o, 0.17, 0.95, 'bandpass', 2900 * v, 620, 1.6); this.hiss(o, 0.09, 0.32, 'highpass', 5200, 3600, 0.8, 0.02); this.tone(o, 'sine', 240 * v, 95, 0.13, 0.16); }
    else { this.hiss(o, 0.09, 0.9, 'bandpass', 3600 * v, 1500, 1.3); this.hiss(o, 0.2, 0.5, 'bandpass', 1500 * v, 420, 1.1, 0.03); this.tone(o, 'sine', 170, 52, 0.15, 0.9, 0.02); this.zap(o, 1300 * v, 240, 0.16, 0.26, { ratio: 2.76, bend: 0.8, cut: 5200, delay: 0.02 }); this.crackle(o, 4, 0.2, 0.5, 0.04); }
  }
  /** Somebody else's quick, light feet: short and dry, so a runner is found by ear. */
  scurry(kind: Floor, at: At) {
    const o = this.out(at, 0.7, { wall: 0.4 }), v = (0.9 + Math.random() * 0.25) * (1 - 0.12 * this.back);
    if (this.thing(o, `step-${kind}`, v * 1.2, 0, SCURRY)) return; // The player's own steps, lighter and quicker
    if (kind === 'snow' || kind === 'moss') { this.hiss(o, 0.075, 0.8, 'bandpass', 2300 * v, 1000, 1.5); this.hiss(o, 0.05, 0.36, 'bandpass', 4200 * v, 3000, 3, 0.03); } else if (kind === 'wet') this.hiss(o, 0.08, 0.7, 'bandpass', 1500 * v, 2900, 1.3); else { this.tone(o, 'triangle', 260 * v, 110, 0.06, 0.6); this.hiss(o, 0.04, 0.4, 'bandpass', 1700, 800); }
    this.tone(o, 'sine', 120 * v, 60, 0.05, 0.5);
  }

  /** A shot landing on something: what it is made of, then the short sizzle of the hot mark. With a `strength` (0 to 1) nothing was shot: something loose fell or was kicked against it. */
  impact(kind: string, at: At, strength?: number) {
    const k = strength === undefined ? (LOOSE[kind] && kind !== 'plastic' ? 0.6 : null) : Math.max(0.05, Math.min(1, strength)); if (k !== null) { this.knock(kind, at, k); return; }
    const o = this.out(at, 0.34), v = 0.88 + Math.random() * 0.24;
    if (this.thing(o, `hit-${kind in HITS ? (kind as keyof typeof HITS) : 'stone'}`, v)) return;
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
    if (this.away > 18) return; // The sizzle of the mark is a whisper: half the work of an impact, and nobody hears it from there
    this.hiss(o, 0.2, 0.09, 'highpass', 4200, 2600, 0.8, 0.02); this.crackle(o, 2, 0.14, 0.3, 0.03);
  }

  /** Something small falls over, rolls or is kicked: `k` is how hard. A light knock is not only quieter but duller. */
  private knock(kind: string, at: At, k: number) {
    const c = this.ctx; if (!c) return; const t = c.currentTime; this.knocks = this.knocks.filter((q) => t - q.at < 0.12);
    if (this.knocks.length > 5 || this.knocks.some((q) => q.kind === kind && t - q.at < 0.03)) return; // A whole stack coming down is a clatter, not fifty sounds
    this.knocks.push({ kind, at: t });
    const name = (kind in LOOSE ? kind : kind === 'metal' || kind === 'paint' ? 'steel' : 'card') as 'tin' | 'glass' | 'steel' | 'card' | 'plastic', q = LOOSE[name], o = this.out(at, 0.1 + 0.42 * k), v = 0.88 + Math.random() * 0.24, hard = 0.45 + 0.55 * k;
    if (this.thing(this.dull(o, 900 + 11000 * k * k), `knock-${name}`, v)) return;
    q.ring.forEach(([f, g, secs], i) => this.tone(o, q.wave, f * v, f * v * 0.985, secs * (0.7 + 0.3 * k), g * (i ? hard : 1)));
    this.hiss(o, 0.02 + 0.015 * (1 - k), 0.5, 'bandpass', q.tap * v * hard, q.tap * 0.5, 1.2); if (q.body) this.tone(o, 'sine', 128 * v, 62, 0.07, q.body * 1.4);
    // Light things bounce once more
    if (q.again && k > 0.3) { const d = q.again * (0.8 + Math.random() * 0.5), [f, g] = q.ring[1]; this.tone(o, q.wave, f * v * 1.03, f * v, q.ring[1][2] * 0.7, g * 0.7, d); this.hiss(o, 0.014, 0.24, 'bandpass', q.tap * v * hard, q.tap * 0.6, 1.4, d); }
  }

  /** Glass that is hit but holds: a dry tick, and the crack running on. */
  crack(at: At) {
    const o = this.out(at, 0.42), v = 0.9 + Math.random() * 0.2; if (this.thing(o, 'crack', v)) return;
    this.hiss(o, 0.045, 0.75, 'highpass', 4800 * v, 3600); for (const f of [2950, 4700]) this.tone(o, 'sine', f * v, f * v * 0.94, 0.07, 0.14); this.tone(o, 'triangle', 520 * v, 260, 0.04, 0.3); this.crackle(o, 3, 0.12, 0.5, 0.015);
  }

  /** A pane coming down: the burst, then splinters ringing, then all of it landing `drop` metres below. */
  shatter(at: At, size: number, drop = 1) {
    const o = this.out(at, 0.62 * size + 0.12), land = Math.min(1.6, Math.sqrt(Math.max(0, drop) / 4.9)), pitch = (1.18 - 0.16 * size) * (0.95 + Math.random() * 0.1);
    if (this.thing(o, 'shatter', pitch)) { this.thing(o, 'shatter-land', pitch, land, 0.5 + 0.5 * size); return; }
    this.hiss(o, 0.16, 0.95, 'bandpass', 3600, 2300, 0.5); this.hiss(o, 0.5, 0.42, 'highpass', 5400, 4200, 0.7, 0.01); this.tone(o, 'sine', 230, 70, 0.09, 0.6);
    const ring = (n: number, from: number, over: number, gain: number) => { for (let i = 0; i < n; i++) { const f = 2100 + Math.random() ** 1.5 * 5200; this.tone(o, 'sine', f, f * 0.985, 0.05 + Math.random() * 0.12, gain * (0.35 + Math.random() * 0.65), from + Math.random() ** 1.4 * over); } };
    ring(Math.round(7 + 5 * size), 0.02, 0.35, 0.10); ring(Math.round(8 + 7 * size), land, 0.42, 0.12); this.hiss(o, 0.3, 0.34 * size, 'highpass', 4600, 6200, 0.7, land); this.crackle(o, 5, 0.4, 0.4, land);
  }

  /** A lamp dies: glass pops, the current buzzes and lets go. */
  pop(at: At) { const o = this.out(at, 0.5), v = 0.9 + Math.random() * 0.2; if (this.thing(o, 'pop', v)) return; this.hiss(o, 0.035, 0.9, 'highpass', 2600); this.tone(o, 'sine', 950 * v, 130, 0.07, 0.55); this.tone(o, 'sawtooth', 118, 56, 0.32, 0.11, 0.03); this.crackle(o, 5, 0.34, 0.5, 0.03); for (let i = 0; i < 4; i++) this.tone(o, 'sine', 3000 + Math.random() * 3000, 2900, 0.06, 0.07, 0.05 + Math.random() * 0.2); }
  /** Drinks rolling out of a broken machine. */
  cans(at: At) { const o = this.out(at, 0.5); if (this.thing(o, 'cans')) return; for (let i = 0; i < 8; i++) { const d = 0.2 + Math.random() * 1.1, f = 700 + Math.random() * 700; this.tone(o, 'triangle', f, f * 0.8, 0.08, 0.26, d); this.hiss(o, 0.03, 0.3, 'bandpass', 2600, 1800, 2, d); } }
  /** A car complains, once. */
  chirp(at: At) { const o = this.out(at, 0.3); if (this.thing(o, 'chirp')) return; this.tone(o, 'square', 1750, 2150, 0.07, 0.13); }

  /** Your shot landing: a spark on armour. A head hit also rings, so you know without looking. */
  hit(head: boolean, on?: Matter) {
    const o = this.out(undefined, 0.3), v = 0.94 + Math.random() * 0.12, soft = on === 'cloth' && !head;
    if (this.thing(o, `body-${on ?? 'plate'}`, v, 0, head ? 0.5 : 1)) { if (head) { this.thing(o, 'body-head', v); this.thing(o, 'ping', 1, 0.02); } return; }
    this.zap(o, head ? 2200 : soft ? 820 : 1300, head ? 1500 : soft ? 380 : 700, 0.05, soft ? 0.3 : 0.42, { ratio: 1.98, bend: 0.8 }); this.crackle(o, soft ? 1 : 2, 0.04, soft ? 0.25 : 0.45);
    // What it landed on: a plate clacks, cloth takes it with a thud, a visor splinters, a machine rings like an empty can. Half as loud under the ping of a head hit
    const k = head ? 0.5 : 1;
    if (on === 'plate') { this.tone(o, 'triangle', 690 * v, 430, 0.05, 0.42 * k); this.hiss(o, 0.022, 0.5 * k, 'bandpass', 2900 * v, 2100, 1.6); }
    else if (on === 'cloth') { this.tone(o, 'sine', 185 * v, 74, 0.085, 0.46 * k); this.hiss(o, 0.08, 0.5 * k, 'lowpass', 950 * v, 240); }
    else if (on === 'glass') { this.hiss(o, 0.05, 0.4 * k, 'highpass', 5200); for (const [f, d] of [[2790, 0.09], [4310, 0.06]]) this.tone(o, 'sine', f * v, f * v * 0.98, d, 0.12 * k, 0.004); }
    else if (on === 'metal') { for (const [f, g, d] of [[415, 0.26, 0.13], [1090, 0.17, 0.11], [1720, 0.1, 0.08]]) this.tone(o, 'triangle', f * v, f * v * 0.985, d, g * k, 0.002); this.hiss(o, 0.02, 0.35 * k, 'bandpass', 2300, 1700, 2); }
    if (head) for (const [f, g] of [[2349, 0.3], [3520, 0.14]]) this.tone(o, 'sine', f, f * 0.995, 0.2, g, 0.02);
  }
  /** Gear losing power: the note runs down while sparks jump. */
  kill() { const o = this.out(undefined, 0.34); if (this.thing(o, 'kill', 0.95 + Math.random() * 0.1)) return; this.zap(o, 880, 70, 0.42, 0.34, { ratio: 0.5, bend: 0.9, cut: 5200 }); this.tone(o, 'sine', 320, 60, 0.3, 0.25); this.crackle(o, 5, 0.32, 0.5, 0.03); }
  hurt() { const o = this.out(undefined, 0.6); if (this.thing(o, 'hurt', 0.95 + Math.random() * 0.1)) return; this.tone(o, 'sine', 120, 45, 0.2, 1); this.hiss(o, 0.12, 0.5, 'lowpass', 900, 200); }
  /** Two flat beeps: no charge. */
  empty() { const o = this.out(undefined, 0.3); if (this.thing(o, 'empty')) return; for (const d of [0, 0.07]) this.tone(o, 'square', 330, 300, 0.04, 0.12, d); }
  /** A beam going past your head: it drops in pitch as it goes by. */
  whiz(at: At) { const o = this.out(at, 0.68); if (this.thing(o, 'whiz', 0.9 + Math.random() * 0.25)) return; this.zap(o, 1500, 420, 0.16, 0.07, { ratio: 1.02, bend: 0.5, cut: 4600 }); this.hiss(o, 0.12, 0.4, 'bandpass', 4600, 1400, 4); }
  /** Cell out, cell in, charged: made in code, for when a recording is missing. */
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
  /** Left, right, and no two alike: heel, then the rest of the foot. */
  step(kind: Floor, run: boolean) {
    this.foot = -this.foot; const v = 0.9 + Math.random() * 0.2, w = Math.random(), roll = (run ? 0.022 : 0.045) + Math.random() * 0.02, o = this.out(undefined, (run ? 0.2 : 0.12) * (0.85 + Math.random() * 0.3), { side: this.foot * 0.17, room: true });
    if (this.thing(o, `step-${kind}`, v * (run ? 1.05 : 0.96))) return;
    if (kind === 'wet') { this.hiss(o, 0.12, 0.76, 'bandpass', 900 + w * 500, 2400 * v, 1.2); this.tone(o, 'sine', 92 * v, 50, 0.07, 0.85); this.hiss(o, 0.05, 0.16 + w * 0.12, 'bandpass', 3400 * v, 5600, 2.2, roll); }
    // Dry snow squeaks as it packs, in two or three small bites
    else if (kind === 'snow' || kind === 'moss') { this.hiss(o, 0.12, 0.8, 'bandpass', 1600 + w * 400, 700, 1.6); for (let i = 1; i < 3; i++) this.hiss(o, 0.05, 0.42 - i * 0.06, 'bandpass', (3500 - i * 700) * v, 2000, 3.4, i * (0.03 + w * 0.008)); this.tone(o, 'sine', 82 * v, 48, 0.08, 0.6); }
    // A plate gives under the heel and rings a little under the toes
    else { this.tone(o, 'triangle', 170 + w * 40, 70, 0.11, 0.85); this.hiss(o, 0.05, 0.4, 'bandpass', 1100 * v, 500); this.tone(o, 'sine', 410 * v, 396 * v, 0.09, 0.13, roll); this.hiss(o, 0.03, 0.22, 'bandpass', 1900 * v, 1100, 1.6, roll); }
  }
  /** A boost pad lets go: a thump, a note that shoots up, and air rushing past. */
  boost(kind: BoostKind) {
    const leap = kind !== 'dash', r = this.out(undefined, 1, { room: true }), src = this.play(r, `pad-${kind}`, PADS[kind].gain, 0.98 + Math.random() * 0.04);
    if (src) { this.ease(this.air); this.air = src; return; }
    const o = this.out(undefined, 0.42, { room: true });
    this.tone(o, 'sine', 170, 40, 0.24, 1); this.zap(o, 190, leap ? 1500 : 980, leap ? 0.42 : 0.28, 0.3, { ratio: 1.5, bend: 0.7, cut: 6000 });
    this.hiss(o, leap ? 0.7 : 0.4, 0.42, 'bandpass', 2600, 500, 1.1, 0.03); this.crackle(o, 3, 0.12, 0.4);
  }
  /** The air of a jump. It ends when the feet are down again, wherever that is. */
  private air: Playing | null = null;
  /** One recording through `o`, or null when it did not arrive. */
  private play(o: AudioNode | null, id: Take | Clip | World | Ready, loud: number, rate = 1, delay = 0): Playing | null {
    const q = this.clips.get(id), c = this.ctx; if (!q || !c || !o) return null;
    const gain = c.createGain(), src = c.createBufferSource(); gain.gain.value = loud; src.buffer = q.b; src.playbackRate.value = rate; src.connect(gain).connect(o); src.start(c.currentTime + delay, q.skip); return { gain, src };
  }
  /** One of the sounds of the world, as loud as its table says. It comes as late as `out` found it to be far. */
  private world(o: AudioNode | null, id: World, rate = 1, delay = 0) { return this.play(o, id, WORLD[id].gain, rate, this.late + delay); }
  /** One of the sounds of `things.ts`, another take than the last time. `k` makes it quieter than its table says. Null when it did not arrive. */
  private thing(o: AudioNode | null, name: ThingName, rate = 1, delay = 0, k = 1) {
    const takes = THING_TAKES[name], n = takes.length < 2 ? 0 : ((this.lastOf.get(name) ?? 0) + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length; if (!o || !this.clips.has(takes[n])) return null;
    this.lastOf.set(name, n); return this.play(o, takes[n], WORLD[takes[n]].gain * k, rate, this.late + delay);
  }
  /** Takes the brightness out of what goes into `o`. */
  private dull(o: AudioNode | null, hz: number) { if (!o || !this.ctx) return null; const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.connect(o); return f; }
  private lastOf = new Map<string, number>();
  /** One of `takes` recordings of the same thing, never the one before. */
  private one(o: AudioNode | null, name: 'drone-shot' | 'drone-crash' | 'wood-snipe' | 'wood-thunder', takes: number, rate = 1) { const n = ((this.lastOf.get(name) ?? 0) + 1 + Math.floor(Math.random() * (takes - 1))) % takes; this.lastOf.set(name, n); return this.world(o, `${name}-${n + 1}` as World, rate); }
  private ease(s: Playing | null) { const c = this.ctx; if (!s || !c) return; s.gain.gain.setTargetAtTime(0, c.currentTime, 0.03); s.src.stop(c.currentTime + 0.2); }
  private lastTake = 0;
  /** A shot of the player's own gun: another take than the one before. */
  private fired(o: AudioNode | null, id: WeaponId, v: number) { const { takes, gain } = SHOTS[id]; this.lastTake = (this.lastTake + 1 + Math.floor(Math.random() * (takes - 1))) % takes; return this.play(o, `shot-${id}-${this.lastTake + 1}`, gain, v); }
  /** The gunship's gun winding up: a rising whine, so you know to move without looking. */
  charge(at: At) { const o = this.out(at, 1.1, { wall: 0 }); if (this.thing(o, 'charge')) return; this.tone(o, 'sawtooth', 210, 980, 0.62, 0.12); this.zap(o, 420, 1900, 0.62, 0.16, { ratio: 1.02, bend: 0.4, cut: 5200 }); for (const d of [0, 0.22, 0.44]) this.tone(o, 'square', 1240, 1200, 0.06, 0.14, d); }
  /** Coming down hard after a leap. */
  land(kind: Floor) { this.ease(this.air); this.air = null; this.step(kind, true); const o = this.out(undefined, 0.4); if (this.thing(o, 'land', 0.95 + Math.random() * 0.1)) return; this.tone(o, 'sine', 115, 38, 0.16, 0.9); this.hiss(o, 0.16, 0.4, kind === 'wet' ? 'bandpass' : 'lowpass', 1500, 500); }
  /** Rounds rattle into a pocket, a stim clicks and chimes. A new gun has neither, and keeps the sound made in code. */
  pickup(what?: 'ammo' | 'stim') { if (what && this.world(this.out(undefined, 1), `pickup-${what}`)) return; const o = this.out(undefined, 0.26); if (this.thing(o, 'take-gun')) return; this.hiss(o, 0.03, 0.8, 'bandpass', 2100, 1300, 1.8); this.hiss(o, 0.025, 0.55, 'bandpass', 3000, 2200, 2.4, 0.055); this.tone(o, 'sine', 180, 85, 0.07, 0.5); this.tone(o, 'triangle', 520, 780, 0.08, 0.5); this.tone(o, 'triangle', 780, 1180, 0.12, 0.5, 0.07); }
  /** A hand into a pocket: cloth, and the injector clicking out of its clip. */
  pocket() { if (this.world(this.out(undefined, 1), 'stim-pocket')) return; const o = this.out(undefined, 0.2); this.hiss(o, 0.09, 0.5, 'bandpass', 1300, 700, 0.7); this.hiss(o, 0.018, 0.7, 'bandpass', 3400, 2600, 2.4, 0.11); }
  /** The needle: a short knock on the arm, the gas behind it, and the lift that follows. */
  stim() { if (this.world(this.out(undefined, 1), 'stim-needle')) return; const o = this.out(undefined, 0.4); this.tone(o, 'sine', 170, 70, 0.06, 0.45); this.hiss(o, 0.02, 0.5, 'bandpass', 2600, 1900, 2); this.hiss(o, 0.17, 0.5, 'highpass', 3000, 6000, 0.8, 0.012); this.tone(o, 'sine', 300, 620, 0.35, 0.4, 0.1); }
  /** A panel under a finger: short steps that climb with `k`. */
  work(k: number) { const o = this.out(undefined, 0.09); if (this.thing(o, 'work', 0.8 + k * 0.6)) return; this.tone(o, 'sine', 420 + k * 460, 440 + k * 480, 0.05, 0.5); this.tone(o, 'triangle', 1500 + k * 500, 1400 + k * 500, 0.018, 0.22); }
  /** It took: a low knock and two notes, the second a fifth up. */
  accept() { const o = this.out(undefined, 0.17); if (this.thing(o, 'accept')) return; this.tone(o, 'sine', 130, 60, 0.12, 0.7); this.tone(o, 'triangle', 660, 660, 0.09, 0.4, 0.02); this.tone(o, 'triangle', 990, 990, 0.2, 0.42, 0.1); }
  ui(good = true) { const o = this.out(undefined, 0.16); if (this.thing(o, 'ui', good ? 1 : 0.68)) return; this.tone(o, 'square', good ? 660 : 300, good ? 880 : 200, 0.05, 0.4); }
  /** A carriage door: the air lets go, the leaf runs, and it lands in its frame. */
  door() { const o = this.out(undefined, 0.42, { room: true }); if (this.thing(o, 'door', 0.96 + Math.random() * 0.08)) return; this.hiss(o, 0.09, 0.12, 'highpass', 2600, 3800); this.hiss(o, 0.46, 0.5, 'bandpass', 500, 1700, 1.5, 0.03); this.tone(o, 'sawtooth', 70, 110, 0.4, 0.14); this.tone(o, 'sine', 118, 52, 0.11, 0.55, 0.42); this.hiss(o, 0.035, 0.42, 'bandpass', 1300, 700, 1.6, 0.42); }
  objective() { const o = this.out(undefined, 0.24); if (this.thing(o, 'objective')) return; [392, 587, 784].forEach((f, i) => this.tone(o, 'triangle', f, f, 0.24, 0.42, i * 0.09)); }
  jolt(power: number) { const o = this.out(undefined, 0.85 * power); if (this.thing(o, 'jolt', 0.92 + Math.random() * 0.16)) return; this.tone(o, 'sine', 78, 26, 0.5, 1.2); this.hiss(o, 0.35, 0.8, 'lowpass', 700, 90); this.tone(o, 'triangle', 340, 190, 0.3, 0.2, 0.04); this.hiss(o, 0.5, 0.2, 'bandpass', 3200, 2200, 9, 0.05); }
  /** A gust on its way: wind that climbs for `secs`, with a howl in it. */
  gale(secs: number) {
    const far = this.out(undefined, 1), rise = this.world(far, 'storm-rise', GUST_AT / secs);
    // Thunder in the snow, as the gust closes in. Nothing flashes: it is somewhere behind the peaks
    if (rise) { this.coming = [rise, this.world(far, 'storm-thunder', 0.94 + Math.random() * 0.12, secs - 0.5)]; return; }
    const o = this.out(undefined, 0.34), c = this.ctx; if (!o || !c) return;
    const t = c.currentTime;
    for (const [type, from, to, q, gain] of [['bandpass', 220, 900, 1.2, 0.8], ['bandpass', 380, 760, 16, 1.5], ['bandpass', 570, 1010, 22, 0.8]] as const) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + secs); f.frequency.exponentialRampToValueAtTime(from * 1.3, t + secs + 2.5);
      const g = c.createGain(); g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(gain, t + secs); g.gain.exponentialRampToValueAtTime(0.0008, t + secs + 2.5);
      s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + secs + 2.6);
    }
  }
  /** What the weather has sent on its way. It ends with the mission. */
  private coming: (Playing | null)[] = [];
  /** The generator: it coughs twice, then turns over. */
  engine(at: At) { const o = this.out(at, 0.8); if (this.thing(o, 'engine')) return; for (const d of [0, 0.5, 1.1, 1.3, 1.46, 1.6]) { this.hiss(o, 0.16, 0.6, 'lowpass', 900, 120, 0.8, d); this.tone(o, 'sawtooth', 62, 38, 0.15, 0.4, d); } }
  /** A breaker as big as a door, and the hall waking up behind it. */
  breaker(at: At) { const o = this.out(at, 0.9); if (this.thing(o, 'breaker')) return; this.hiss(o, 0.05, 1, 'highpass', 1800); this.tone(o, 'square', 190, 60, 0.12, 0.5); this.tone(o, 'sine', 90, 34, 0.5, 1.1, 0.02); this.crackle(o, 5, 0.4, 0.5, 0.05); for (const [f, g] of [[50, 0.4], [100, 0.3], [150, 0.12]]) this.tone(o, 'sawtooth', f * 0.4, f, 2.4, g * 0.5, 0.15); }
  horn() { const o = this.out(undefined, 0.2); if (this.thing(o, 'horn')) return; for (const f of [233, 294, 370]) { this.tone(o, 'sawtooth', f, f * 0.985, 1.5, 0.2); } }
  /** A shell on its way down. */
  shell(at: At) { const o = this.out(at, 0.5, { wall: 0 }); if (this.thing(o, 'shell')) return; this.tone(o, 'sine', 1900, 520, 0.95, 0.16); this.tone(o, 'triangle', 1912, 528, 0.95, 0.05); this.hiss(o, 0.95, 0.12, 'bandpass', 2600, 900); }
  /** A drone is hit for the last time: the battery goes up and the motors scream on the way down. A small blast lies under it. */
  downed(at: At) { const o = this.out(at, 0.9, { big: true }), v = 0.95 + Math.random() * 0.1; if (!this.world(o, 'drone-down', v)) { this.explode(at); return; } if (this.thing(o, 'explode', v * 1.1, 0, 0.6)) return; this.tone(o, 'sine', 110 * v, 28, 0.42, 1); this.hiss(o, 0.4, 0.5, 'lowpass', 1400 * v, 80); }
  /** The wreck hits the ground. */
  crashed(at: At) { this.one(this.out(at, 0.8), 'drone-crash', DRONE_CRASHES, 0.94 + Math.random() * 0.12); }
  private buzz = new Map<Buzzing, { gain: GainNode; cut: BiquadFilterNode; pan: StereoPannerNode; src: AudioBufferSourceNode; wall: number; looked: number; tune: number }>();
  /** The drones in the air, called every frame with all of them. The nearest are heard: higher the faster they fly, stuttering when one is `hurt`. */
  drones(list: readonly Buzzing[], share = 1) {
    const c = this.ctx, here = this.clips.has('drone-fly'); if (!c || c.state !== 'running' || !here || (!list.length && !this.buzz.size)) return;
    const t = c.currentTime, { x, z, yaw } = this.ear, far = (d: Buzzing) => Math.hypot(d.pos.x - x, d.pos.y - 1.6, d.pos.z - z);
    // One that is heard already counts as a little nearer, or two equally far away would take turns
    const near = list.map((d) => ({ d, m: far(d) })).filter((e) => e.m < BUZZ.far).sort((a, b) => a.m * (this.buzz.has(a.d) ? 0.85 : 1) - b.m * (this.buzz.has(b.d) ? 0.85 : 1)).slice(0, BUZZ.most);
    for (const [d, e] of this.buzz) if (!near.some((n) => n.d === d)) { e.gain.gain.cancelScheduledValues(t); e.gain.gain.setTargetAtTime(0, t, 0.04); e.src.stop(t + 0.3); this.buzz.delete(d); }
    for (const { d, m } of near) {
      let e = this.buzz.get(d);
      if (!e) {
        const src = this.endless('drone-fly'), gain = c.createGain(), cut = c.createBiquadFilter(), pan = c.createStereoPanner(); gain.gain.value = 0; cut.type = 'lowpass'; cut.frequency.value = 9000;
        src.connect(gain).connect(cut).connect(pan).connect(this.sfx); e = { gain, cut, pan, src, wall: 0, looked: -1, tune: 0.93 + Math.random() * 0.14 }; this.buzz.set(d, e);
      }
      if (t - e.looked > 0.3) { e.looked = t; e.wall = this.blocked(d.pos); }
      const dx = d.pos.x - x, dz = d.pos.z - z, flat = Math.hypot(dx, dz), h = heard(m, flat < 0.5 ? 1 : -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / flat, e.wall);
      const limp = d.hurt ? Math.sin(t * 31) * Math.sin(t * 7.3) : 0, edge = Math.min(1, (BUZZ.far - m) / 8);
      e.gain.gain.cancelScheduledValues(t); e.gain.gain.setTargetAtTime(WORLD['drone-fly'].gain * share * edge * h.gain * (1 + limp * 0.35), t, 0.03); e.gain.gain.setTargetAtTime(0, t + 0.4, 0.15); // As with the traffic: nobody calls, and it fades
      e.src.playbackRate.setTargetAtTime(e.tune * (0.94 + Math.min(0.2, d.pace * 0.035)) * (d.hurt ? 0.9 + limp * 0.1 : 1), t, 0.05);
      e.cut.frequency.setTargetAtTime(h.cut * (1 - 0.6 * h.behind), t, 0.08); e.pan.pan.setTargetAtTime(flat < 0.5 ? 0 : 0.85 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / m, t, 0.05);
    }
  }
  /** A recording that goes round for ever, begun anywhere in it. The seam lies inside the half second that is there twice. */
  private endless(id: Loop) { const s = this.ctx!.createBufferSource(), from = LAP / 2, to = from + WORLD[id].secs - LAP; s.buffer = this.clips.get(id)!.b; s.loop = true; s.loopStart = from; s.loopEnd = to; s.start(this.ctx!.currentTime, from + Math.random() * (to - from)); return s; }
  private skies = new Map<World, { gain: GainNode; cut: BiquadFilterNode; src: AudioBufferSourceNode; level: number; open: number }>();
  /** A recorded background, 0 to 1, called every frame like `bed`. False when there is no recording: then the noise has to do it alone. */
  sky(id: 'storm-wind' | 'sea-storm' | 'wood-night' | 'wood-river', level: number, cut = 18000) {
    const c = this.ctx; if (!c || !this.clips.has(id)) return false;
    let e = this.skies.get(id);
    if (!e) { if (level < 0.004) return true; const src = this.endless(id), gain = c.createGain(), low = c.createBiquadFilter(); gain.gain.value = 0; low.type = 'lowpass'; low.Q.value = 0.3; low.frequency.value = cut; src.connect(low).connect(gain).connect(this.under); e = { gain, cut: low, src, level: 0, open: cut }; this.skies.set(id, e); }
    if (Math.abs(level - e.level) > 0.002) { e.level = level; e.gain.gain.setTargetAtTime(level * WORLD[id].gain, c.currentTime, 0.25); }
    if (Math.abs(cut - e.open) > 20) { e.open = cut; e.cut.frequency.setTargetAtTime(cut, c.currentTime, 0.2); }
    return true;
  }
  /** A crack, the blow, a long low roll, and then what it threw up comes down again. */
  explode(at: At) {
    const o = this.out(at, 0.9, { big: true }), v = 0.9 + Math.random() * 0.2; if (this.thing(o, 'explode', v)) return;
    this.hiss(o, 0.03, 0.4, 'highpass', 1900); this.hiss(o, 0.6, 1.15, 'lowpass', 3000 * v, 80); this.tone(o, 'sine', 110 * v, 26, 0.5, 1.2); this.zap(o, 1700 * v, 45, 0.5, 0.5, { ratio: 1.41, bend: 1.2 }); this.crackle(o, 6, 0.55, 0.6, 0.05);
    this.hiss(o, 1.5, 0.65, 'lowpass', 260, 48, 0.7, 0.14); for (let i = 0; i < 6; i++) this.hiss(o, 0.03 + Math.random() * 0.05, 0.1 + Math.random() * 0.2, 'bandpass', 800 + Math.random() * 2200, 500, 1.8, 0.4 + Math.random() ** 1.3 * 0.9);
  }

  // ---- The proving ground ----------------------------------------------------
  /** The recorded shots of the Cicada, without the silence in front. */
  private rounds() { return Array.from({ length: SHOTS.mg.takes }, (_, i) => this.clips.get(`shot-mg-${i + 1}`)).flatMap((q) => (q ? [q.b.getChannelData(0).subarray(Math.round(q.skip * q.b.sampleRate))] : [])); }
  private belt() {
    const c = this.ctx!, ears = tearing(c.sampleRate, this.rounds()), loop = c.createBuffer(2, ears[0].length, c.sampleRate), bus = c.createGain(), echo = c.createGain(); ears.forEach((d, i) => loop.copyToChannel(d, i));
    bus.gain.value = LOUD; bus.connect(this.sfx); echo.gain.value = 0.5; bus.connect(echo).connect(this.walls[0]); return { loop, bus, keep: echo, src: null!, until: 0 };
  }
  /** The magnification of the scope clicks round. */
  dial() { const o = this.out(undefined, 0.16); if (this.thing(o, 'dial', 0.95 + Math.random() * 0.1)) return; this.hiss(o, 0.012, 0.7, 'bandpass', 3100, 2600, 4); this.tone(o, 'square', 940, 880, 0.012, 0.1); }

  // ---- The cedar wood --------------------------------------------------------
  /** The roll of thunder that hides a shot. */
  thunder() {
    const o = this.out(undefined, 1); if (this.one(o, 'wood-thunder', THUNDERS, 0.94 + Math.random() * 0.1)) return;
    this.hiss(o, 0.25, 0.5, 'lowpass', 900, 200); for (const d of [0.1, 0.9, 1.7, 2.8]) this.hiss(o, 1.8, 0.7 / (1 + d), 'lowpass', 320, 45, 0.8, d); this.tone(o, 'sine', 62, 26, 2.4, 0.5, 0.1);
  }
  private sighted = new Map<object, Playing>();
  /** A marksman takes aim: louder until the shot. Ask again with `at` undefined when it is over. Nothing hides it, for the player has to duck. */
  aimed(who: object, at?: { x: number; y: number; z: number }) {
    const was = this.sighted.get(who); if (was) { this.ease(was); this.sighted.delete(who); } if (!at) return;
    const o = this.out(at, 0.9, { wall: 0, reach: 0.12 }), p = this.world(o, 'wood-aim'); if (p) this.sighted.set(who, p); else this.tone(o, 'sine', 620, 1240, 1.7, 0.1);
  }
  /** One of the glass insulators goes. */
  burst(at: At) { const o = this.out(at, 1.1, { big: true, reach: 0.4 }); if (!this.world(o, 'wood-burst')) { this.zap(o, 2400, 60, 0.5, 0.8, { ratio: 2.4, bend: 1.2 }); this.hiss(o, 0.7, 0.8, 'highpass', 2600); this.tone(o, 'sine', 90, 30, 0.5, 1); } }

  /** One shot of the Cicada, twenty times a second. A shot is not a sound of its own: each keeps the loop alive a little longer, so nothing is made while it fires. */
  cicada(i: number) {
    const c = this.ctx; if (!c || c.state !== 'running') return; this.ease(this.readied); this.readied = null;
    const q = (this.gun ??= this.belt()), t = c.currentTime;
    if (t >= q.until) {
      q.keep = c.createGain(); q.keep.gain.value = 0; q.src = c.createBufferSource(); q.src.buffer = q.loop; q.src.loop = true; q.src.connect(q.keep).connect(q.bus); q.src.start(t, (Math.floor(Math.random() * ROUND)) / RATE);
      this.late = 0; this.tone(q.bus, 'sine', 190, 44, 0.13, 0.5); // The first one kicks
    }
    // It digs in over the first few shots, and never holds one note for long
    q.src.playbackRate.setTargetAtTime(1 - 0.09 * Math.exp(-i / 4) + 0.013 * Math.sin(i * 0.31), t, 0.03);
    const { gain } = q.keep; gain.cancelScheduledValues(t); gain.setTargetAtTime(1, t, 0.003); gain.setTargetAtTime(0, t + HOLD, 0.03); q.src.stop(t + HOLD + 0.3); q.until = t + HOLD + 0.25;
  }
  /** The Cicada makes room: down to `to`, from `delay` on and for `secs`. */
  private duck(to: number, delay: number, secs: number) { const c = this.ctx, g = this.gun?.bus.gain; if (!c || !g) return; const t = c.currentTime + delay; g.setTargetAtTime(LOUD * to, t, 0.006); g.setTargetAtTime(LOUD, t + secs, 0.16); }

  /** The barrels turning, 0 still to 1 full speed. */
  spin(share: number) {
    const c = this.ctx, k = Math.max(0, Math.min(1, share)); let q = this.whirr;
    if (!c || k < 0.004) { q?.stop(); this.whirr = null; return; }
    if (c.state !== 'running' || (q && Math.abs(q.share - k) < 0.004 && k < 1)) return;
    const t = c.currentTime;
    if (!q) {
      const gain = c.createGain(), band = c.createBiquadFilter(), air = c.createBufferSource(), mix = c.createGain(); gain.gain.value = 0; band.type = 'bandpass'; band.Q.value = 1.3; band.frequency.value = 300; const told = this.clips.has('loop-spin') ? this.endless('loop-spin') : null; air.buffer = this.noise; air.loop = true; mix.gain.value = 0.3;
      const notes = (told ? [] : ([['triangle', 90], ['sine', 228]] as const)).map(([type, f]) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(mix); o.start(t); return o; });
      if (told) { const loud = c.createGain(); loud.gain.value = WORLD['loop-spin'].gain; told.connect(loud).connect(gain); } else air.connect(band).connect(gain); mix.connect(gain).connect(this.sfx); air.start(t, Math.random());
      q = this.whirr = { gain, band, notes, told, share: 0, stop: () => { const e = c.currentTime; gain.gain.setTargetAtTime(0, e, 0.03); for (const n of [air, ...notes, ...(told ? [told] : [])]) n.stop(e + 0.2); } };
    }
    q.share = k; q.gain.gain.setTargetAtTime(0.06 * k * (0.4 + 0.6 * k), t, 0.03); q.band.frequency.setTargetAtTime(300 + 1500 * k, t, 0.03); q.told?.playbackRate.setTargetAtTime(0.35 + 0.65 * k, t, 0.03);
    q.notes.forEach((o, i) => o.frequency.setTargetAtTime([90, 228][i] * (0.35 + 0.65 * k) * 1.9, t, 0.03));
  }

  /** The Bonsho: a temple bell struck inside a cannon. The deepest sound there is, with enough an octave up for speakers that cannot reach down there. The bell beats against itself, slowly. */
  launch() {
    const o = this.out(undefined, 0.66, { room: true }), v = 0.985 + Math.random() * 0.03;
    this.duck(0.5, 0, 0.35);
    if (!this.fired(o, 'launcher', v)) {
      this.hiss(o, 0.025, 0.4, 'bandpass', 1300, 600, 0.7); this.tone(o, 'sine', 62, 33, 1.2, 1.2); this.tone(o, 'triangle', 150, 62, 0.4, 0.55); this.hiss(o, 0.4, 0.9, 'lowpass', 560, 50);
      // The air goes out of the back
      this.hiss(o, 0.6, 0.55, 'bandpass', 1050, 150, 0.7, 0.03);
    }
    // The bell, over the recording as well: it gave the gun its name
    if (this.thing(o, 'bell', v)) return;
    for (const [f, g, d] of [[92, 0.4, 2.1], [94.4, 0.36, 2.1], [184, 0.3, 1.9], [187.2, 0.26, 1.9], [271, 0.17, 1.4], [402, 0.11, 1], [566, 0.06, 0.6], [818, 0.03, 0.35]]) this.tone(o, 'sine', f * v, f * v * 0.997, d, g, 0.006);
  }
  /** The round on its way: a low roar that follows it, falling as it goes. Ends when there is nothing left to follow. */
  rocket(at: () => { x: number; y: number; z: number } | null) {
    const c = this.ctx, p = at(); if (!c || c.state !== 'running' || !p) return;
    const t = c.currentTime, gain = c.createGain(), air = c.createBufferSource(), band = c.createBiquadFilter(), low = c.createOscillator(), depth = c.createGain(), cut = c.createBiquadFilter(), pan = c.createStereoPanner();
    const told = this.clips.has('loop-rocket') ? this.endless('loop-rocket') : null; air.buffer = this.noise; air.loop = true; band.type = 'bandpass'; band.frequency.value = 330; band.Q.value = 0.6; low.type = 'sawtooth'; low.frequency.value = 62; depth.gain.value = 0.32; cut.type = 'lowpass'; cut.frequency.value = 9000; gain.gain.value = 0;
    if (told) { const loud = c.createGain(); loud.gain.value = WORLD['loop-rocket'].gain; told.connect(loud).connect(gain); } else { air.connect(band).connect(gain); low.connect(depth).connect(gain); } gain.connect(cut).connect(pan).connect(this.sfx); cut.connect(this.walls[1]); air.start(t, Math.random()); low.start(t);
    this.flying.push({ at, gain, cut, pan, d: Math.hypot(p.x - this.ear.x, p.z - this.ear.z), t, pitch: (k) => { air.playbackRate.setTargetAtTime(k, c.currentTime, 0.03); told?.playbackRate.setTargetAtTime(k, c.currentTime, 0.03); low.frequency.setTargetAtTime(62 * k, c.currentTime, 0.03); }, stop: () => { const e = c.currentTime; gain.gain.setTargetAtTime(0, e, 0.015); air.stop(e + 0.12); low.stop(e + 0.12); told?.stop(e + 0.12); } });
  }
  private follow(c: AudioContext) {
    const { x, z, yaw } = this.ear, t = c.currentTime;
    this.flying = this.flying.filter((q) => {
      const p = q.at(); if (!p) { q.stop(); return false; }
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), h = heard(d * 0.5, 1), away = t > q.t ? (d - q.d) / (t - q.t) : 0;
      q.gain.gain.setTargetAtTime(0.75 * h.gain, t, 0.03); q.cut.frequency.setTargetAtTime(h.cut, t, 0.03); q.pan.pan.setTargetAtTime(d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d)), t, 0.03);
      if (t > q.t) q.pitch(Math.max(0.6, Math.min(1.7, 343 / (343 + Math.max(-140, Math.min(200, away)))))); // It drops as it flies off, like anything that fast
      q.d = d; q.t = t; return true;
    });
  }
  private voices = new Map<string, AudioBuffer>();
  private clips = new Map<Clip | Scene | Take | World | Ready, { b: AudioBuffer; skip: number }>();
  /** Gets the recordings of the guns ready while a mission loads. They are small and kept from then on. */
  async handle(list: readonly (Clip | Scene | Take | World | Ready)[]) {
    await this.fetched(list);
    this.bedding(new Set(list)); if (this.gun && list.some((id) => id.startsWith('shot-mg'))) { this.gun.bus.disconnect(); this.gun = this.belt(); } // Its loop is made of them
  }
  private async fetched(list: readonly (Clip | Scene | Take | World | Ready)[]) {
    const c = this.ctx;
    if (c) await Promise.all([...new Set(list)].filter((id) => !this.clips.has(id)).map(async (id) => {
      try {
        const r = await fetch(isScene(id) ? sceneUrl(id) : isTake(id) ? takeUrl(id) : isWorld(id) ? worldUrl(id) : isReady(id) ? readyUrl(id) : clipUrl(id)); if (!r.ok) return; const b = await c.decodeAudioData(await r.arrayBuffer()), x = b.getChannelData(0);
        // Some browsers put a little silence in front of an MP3: the click would come after the hand
        let i = 0; const most = isWorld(id) ? b.sampleRate * 0.06 : x.length; while (i < most && Math.abs(x[i]) < 0.004) i++; // What swells out of nothing begins with silence of its own
        this.clips.set(id, { b, skip: i < x.length ? i / b.sampleRate : 0 });
      } catch { /* The sound made in code takes its place */ }
    }));
  }
  private readied: Playing | null = null;
  /** A gun comes out and is made ready, each with its own sound. The next gun or the first shot ends it. */
  ready(id: WeaponId) {
    this.ease(this.readied); const v = 0.98 + Math.random() * 0.04;
    this.readied = this.play(this.out(undefined, 0.94 + Math.random() * 0.12, { room: true }), readyOf(id), READY[id].gain, v); if (!this.readied) this.reload(2, id !== 'pistol' && id !== 'smg');
  }
  /** The hands at work on the gun. No two reloads sound quite alike; `slow` below 1 makes the same parts bigger. */
  hands(id: Clip, long = false, slow = 1) {
    const q = this.clips.get(id), { gain, stage } = CLIPS[id]; if (!q) { this.reload(stage, long); return; }
    const o = this.out(undefined, gain * (0.92 + Math.random() * 0.16), { room: true }), c = this.ctx; if (!o || !c) return;
    const s = c.createBufferSource(); s.buffer = q.b; s.playbackRate.value = slow * (0.98 + Math.random() * 0.04); s.connect(o); s.start(c.currentTime, q.skip);
  }
  private speaking: { id: string; called: number; t: number; gain: GainNode; pan: StereoPannerNode; far: boolean; stop: () => void } | null = null;
  /** Gets the recordings of a mission ready while it loads, and forgets the others. Without them a line is only read. */
  async learn(list: readonly Voice[]) {
    const c = this.ctx; for (const id of this.voices.keys()) if (!list.some((v) => v.id === id)) this.voices.delete(id);
    if (c) await Promise.all(list.filter((v) => !this.voices.has(v.id)).map(async (v) => { try { const r = await fetch(v.url); if (r.ok) this.voices.set(v.id, await c.decodeAudioData(await r.arrayBuffer())); } catch { /* The subtitle is still there */ } }));
  }
  /** Somebody speaks: called every frame with how many seconds of the line are over. `at` is the mouth, or null for the radio in the ear. */
  speak(id: string, t: number, at: { x: number; z: number } | null) {
    const c = this.ctx, b = this.voices.get(id); if (!c || c.state !== 'running' || !b || t >= b.duration) return;
    const now = c.currentTime; let s = this.speaking;
    // After a pause nobody has called for a while: it goes on from the word where it stopped
    if (!s || s.id !== id || s.far !== !at || now - s.called > 0.3 || t < s.t - 0.5) {
      s?.stop(); const src = c.createBufferSource(), gain = c.createGain(), pan = c.createStereoPanner(); src.buffer = b; gain.gain.value = 0;
      if (at) { const room = c.createGain(); room.gain.value = 0.12; src.connect(gain); gain.connect(room).connect(this.walls[0]); }
      else {
        // A small speaker: no bass, no air, and slightly too loud for itself
        const low = c.createBiquadFilter(), high = c.createBiquadFilter(), drive = c.createWaveShaper(), curve = new Float32Array(1025); for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * 2.6) / 1.6;
        low.type = 'highpass'; low.frequency.value = 420; high.type = 'lowpass'; high.frequency.value = 3100; drive.curve = curve; src.connect(low).connect(high).connect(drive).connect(gain);
        if (t < 0.1) { const o = this.out(undefined, 0.05); if (!this.thing(o, 'radio')) this.hiss(o, 0.05, 1, 'bandpass', 2400); }
      }
      gain.connect(pan).connect(this.sfx); src.start(now, t);
      s = this.speaking = { id, called: now, t, gain, pan, far: !at, stop: () => { const n = c.currentTime; gain.gain.cancelScheduledValues(n); gain.gain.setTargetAtTime(0, n, 0.02); src.stop(n + 0.15); } };
    }
    const dx = at ? at.x - this.ear.x : 0, dz = at ? at.z - this.ear.z : 0, d = Math.hypot(dx, dz), { yaw } = this.ear; s.called = now; s.t = t;
    s.pan.pan.setTargetAtTime(d < 0.5 ? 0 : (0.6 * (dx * Math.cos(yaw) - dz * Math.sin(yaw))) / d, now, 0.05);
    s.gain.gain.cancelScheduledValues(now); s.gain.gain.setTargetAtTime(VOICE * (at ? 1 / (1 + Math.max(0, d - 2) * 0.12) : 1.15), now, 0.012); s.gain.gain.setTargetAtTime(0, now + 0.25, 0.03);
    const u = this.under.gain; u.cancelScheduledValues(now); u.setTargetAtTime(0.5, now, 0.08); u.setTargetAtTime(1, now + 0.5, 0.35);
  }
  private engines = new Map<number, Engine>();
  /** The traffic overhead, called every frame with whatever is near enough. It stays under everything that matters in a fight. */
  traffic(list: readonly Passing[], share = 1) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime, { x, z, yaw } = this.ear;
    for (const [id, e] of this.engines) if (!list.some((q) => q.id === id)) { e.stop(); this.engines.delete(id); }
    for (const q of list) {
      const { hum, air, gain } = ENGINES[q.kind]; let e = this.engines.get(q.id);
      if (!e) {
        const g = c.createGain(), wind = c.createBufferSource(), band = c.createBiquadFilter(), low = c.createBiquadFilter(), part = c.createGain(), cut = c.createBiquadFilter(), pan = c.createStereoPanner(), told = this.clips.has(FLIES[q.kind][0]) ? this.endless(FLIES[q.kind][0]) : null, base = hum / FLIES[q.kind][1], notes = (told ? [] : [1, 1.013]).map((k) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hum * k; o.connect(low); o.start(t); return o; });
        wind.buffer = this.noise; wind.loop = true; band.type = 'bandpass'; band.frequency.value = air; band.Q.value = 0.7; low.type = 'lowpass'; low.frequency.value = hum * 5; part.gain.value = 0.3; cut.type = 'lowpass'; cut.frequency.value = 9000; g.gain.value = 0;
        if (told) { const loud = c.createGain(); loud.gain.value = WORLD[FLIES[q.kind][0]].gain; told.playbackRate.value = base; told.connect(loud).connect(g); } else wind.connect(band).connect(g); low.connect(part).connect(g); g.connect(cut).connect(pan).connect(this.sfx); wind.start(t, Math.random());
        e = { gain: g, cut, pan, wall: 0, looked: -1, pitch: (k) => { const now = c.currentTime; wind.playbackRate.setTargetAtTime(k, now, 0.08); told?.playbackRate.setTargetAtTime(base * k, now, 0.08); notes.forEach((o, i) => o.frequency.setTargetAtTime(hum * [1, 1.013][i] * k, now, 0.08)); },
          stop: () => { const now = c.currentTime; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, 0.12); for (const n of [wind, ...notes, ...(told ? [told] : [])]) n.stop(now + 0.9); } };
        this.engines.set(q.id, e);
      }
      if (t - e.looked > 0.3) { e.looked = t; e.wall = this.blocked(q); }
      const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz), over = Math.min(1, d / q.far); // Straight overhead it comes from both sides
      const h = heard(q.far, d < 0.5 ? 1 : 1 - (1 + (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d) * over, e.wall);
      // If nobody calls again (a pause, a menu), it fades by itself
      e.gain.gain.cancelScheduledValues(t); e.gain.gain.setTargetAtTime(TRAFFIC * share * gain * q.loud * (1 - 0.5 * e.wall), t, 0.09); e.gain.gain.setTargetAtTime(0, t + 0.4, 0.15);
      e.cut.frequency.setTargetAtTime(h.cut, t, 0.12); e.pan.pan.setTargetAtTime(d < 0.5 ? 0 : 0.8 * over * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, t, 0.09); e.pitch(q.pitch);
    }
  }
  /** A shot landing on a car in the air: the whole shell rings, duller and later the higher it flies. */
  clang(at: { x: number; y: number; z: number }, far: number) {
    const o = this.out(at, 0.6, { reach: far / Math.max(0.6, Math.hypot(at.x - this.ear.x, at.z - this.ear.z)) }), v = 0.9 + Math.random() * 0.2; if (this.thing(o, 'clang', v)) return;
    this.tone(o, 'triangle', 262 * v, 214 * v, 0.24, 0.5); this.tone(o, 'triangle', 705 * v, 690 * v, 0.16, 0.24); this.tone(o, 'sine', 1480 * v, 1460 * v, 0.1, 0.1); this.hiss(o, 0.035, 0.6, 'bandpass', 2300, 1300);
  }
  /** Where it lands. A crack, a body three times as long as any other blast, and then the bowl throws it round. Bigger by being longer and lower: the speakers cannot give more than they do for `explode`. */
  bigBlast(at: { x: number; y?: number; z: number }) {
    const o = this.out(at, 1, { big: true, reach: 0.4, wall: 0.5 }), v = 0.93 + Math.random() * 0.14, late = this.late;
    this.duck(0.42, late, 0.6); const told = this.thing(o, 'big-blast', v);
    if (!told) { this.hiss(o, 0.035, 0.6, 'highpass', 1500); this.zap(o, 1300 * v, 38, 0.6, 0.42, { ratio: 1.41, bend: 1.3 }); this.tone(o, 'sine', 92 * v, 24, 1.1, 1.15); this.tone(o, 'triangle', 150 * v, 48, 0.5, 0.5); this.hiss(o, 1.25, 1.15, 'lowpass', 2600 * v, 60); this.crackle(o, 6, 0.7, 0.6, 0.06);
    this.hiss(o, 2.6, 0.7, 'lowpass', 240, 45, 0.7, 0.2); for (let i = 0; i < 8; i++) this.hiss(o, 0.03 + Math.random() * 0.06, 0.12 + Math.random() * 0.22, 'bandpass', 700 + Math.random() * 2000, 420, 1.8, 0.5 + Math.random() ** 1.2 * 1.3); }
    // Round the walls, a third of the way each time
    const { x, z } = this.ear, from = Math.atan2(at.z - z, at.x - x); [0.3, 0.56, 0.86].forEach((d, i) => { const a = from + (i + 1) * 2.1, q = this.out({ x: x + Math.cos(a) * 14, z: z + Math.sin(a) * 14 }, 0.62 - i * 0.14, { wall: 0 }); this.late = late; if (!this.thing(this.dull(q, 1400 - i * 300), 'big-blast', v * 1.15, d, 0.7)) this.hiss(q, 0.55, 0.95, 'lowpass', 760 - i * 150, 70, 0.8, d); });
  }

  /** A steel shutter of five metres by four: the motor takes it, the slats run over their drum, and it hits the stop. It rattles and rings where the Cicada is hollow. Opening ends up in its box, closing on the concrete. */
  slam(at: { x: number; y?: number; z: number }, open: boolean) {
    const o = this.out(at, 0.85, { wall: 0.4, reach: 0.45 }), c = this.ctx; if (!o || !c) return;
    // A dozen may go at the same moment: a few hundredths apart they are many doors and not one
    const d = Math.random() * 0.07, v = 0.92 + Math.random() * 0.16, secs = open ? 1 : 0.86, t = c.currentTime + d;
    if (this.thing(o, open ? 'slam-open' : 'slam-shut', 0.97 + Math.random() * 0.06, d)) return;
    this.hiss(o, 0.03, 0.7, 'bandpass', 1500 * v, 800, 1.6, d); this.tone(o, 'sawtooth', (open ? 52 : 78) * v, (open ? 84 : 56) * v, secs, 0.2, d); this.hiss(o, secs, 0.32, 'bandpass', 240, open ? 420 : 300, 0.9, d);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), slats = c.createOscillator(), deep = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.value = 960 * v; slats.type = 'sawtooth'; slats.frequency.setValueAtTime((open ? 13 : 11) * v, t); slats.frequency.linearRampToValueAtTime((open ? 17 : 24) * v, t + secs); deep.gain.value = -0.3;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.08); g.gain.setValueAtTime(0.3, t + secs - 0.01); g.gain.linearRampToValueAtTime(0, t + secs + 0.02); slats.connect(deep).connect(g.gain); s.connect(f).connect(g).connect(o); for (const n of [s, slats]) { n.start(t); n.stop(t + secs + 0.03); }
    const e = d + secs; this.tone(o, 'sine', (open ? 130 : 96) * v, open ? 58 : 31, open ? 0.16 : 0.34, open ? 0.8 : 1.25, e); this.hiss(o, open ? 0.09 : 0.2, open ? 0.7 : 0.95, 'lowpass', open ? 2600 : 1700, 160, 0.8, e);
    for (const [hz, k, len] of open ? [[412, 0.26, 0.26], [905, 0.24, 0.2]] : [[173, 0.26, 0.5], [447, 0.2, 0.36], [980, 0.14, 0.24]]) this.tone(o, 'sine', hz * v, hz * v * 0.99, len, k, e);
  }
  /** The lamp over a door: two short low notes. Six may call at once, so each is small and none is quite in tune with the next. */
  siren(at: { x: number; y?: number; z: number }) {
    const o = this.out(at, 0.19, { wall: 0, reach: 0.35 }), c = this.ctx; if (!o || !c || this.thing(o, 'lamp-call', 0.98 + Math.random() * 0.04, Math.random() * 0.05)) return;
    const t = c.currentTime + Math.random() * 0.05, v = 0.99 + Math.random() * 0.02, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.value = 860; f.Q.value = 9; g.gain.setValueAtTime(0, t);
    for (const [i, hz] of [146.8, 110].entries()) { const a = t + i * 0.3; g.gain.setTargetAtTime(0.5, a, 0.012); g.gain.setTargetAtTime(0, a + 0.19, 0.022); for (const k of [1, 1.006]) { const n = c.createOscillator(); n.type = 'sawtooth'; n.frequency.value = hz * v * k; n.connect(f); n.start(a); n.stop(a + 0.29); } }
    f.connect(g).connect(o);
  }
  /** The siren of the barrier: an old motor siren that winds up, holds, and runs down while the wave comes. */
  wail(at: { x: number; y?: number; z: number }, secs: number) {
    const o = this.out(at, 0.32, { wall: 0, reach: 0.3 }), c = this.ctx; if (!o || !c || this.thing(o, 'wail', WORLD.wail.secs / (secs + 0.6))) return;
    const t = c.currentTime, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.value = 1150; f.Q.value = 2.4; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.5); g.gain.setValueAtTime(0.5, t + secs * 0.7); g.gain.exponentialRampToValueAtTime(0.0008, t + secs + 0.6);
    for (const [k, v] of [[1, 1], [1.2, 0.6], [0.5, 0.5]]) { const n = c.createOscillator(), a = c.createGain(); a.gain.value = v; n.type = 'sawtooth'; n.frequency.setValueAtTime(96 * k, t); n.frequency.exponentialRampToValueAtTime(415 * k, t + 1.3); n.frequency.setValueAtTime(415 * k, t + secs * 0.62); n.frequency.exponentialRampToValueAtTime(150 * k, t + secs + 0.6); n.connect(a).connect(f); n.start(t); n.stop(t + secs + 0.65); }
    f.connect(g).connect(o);
  }
  /** The wave: a roar that comes nearer for `secs`, the blow against the wall, and the water that runs off again. `k` is how high it stands. */
  wave(secs: number, k = 1) {
    const w = this.out(undefined, Math.min(1.3, k)), rise = this.world(w, 'wave-rise', WORLD['wave-rise'].secs / secs);
    if (rise) { this.coming = [rise, this.world(w, 'wave-crash', 0.95 + Math.random() * 0.1, secs)]; return; }
    const o = this.out(undefined, 0.3 * Math.min(1.35, k)), c = this.ctx; if (!o || !c) return; const t = c.currentTime;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(110, t); f.frequency.exponentialRampToValueAtTime(620, t + secs); f.frequency.exponentialRampToValueAtTime(180, t + secs + 3.4);
    g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(0.85, t + secs); g.gain.exponentialRampToValueAtTime(0.0008, t + secs + 3.6); s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + secs + 3.7);
    this.tone(o, 'sine', 74, 25, 0.9, 1.1, secs); this.hiss(o, 0.9, 0.85, 'lowpass', 2600, 240, 0.7, secs); this.hiss(o, 2.7, 0.3, 'highpass', 2100, 3600, 0.7, secs + 0.18); this.hiss(o, 1.5, 0.3, 'bandpass', 900, 420, 0.8, secs + 0.5);
  }
  /** It goes over the player: everything dull for a moment. */
  soaked() { if (this.world(this.out(undefined, 1), 'wave-over', 0.95 + Math.random() * 0.1)) return; const o = this.out(undefined, 0.8); this.hiss(o, 0.7, 1.1, 'lowpass', 1500, 130); this.tone(o, 'sine', 90, 30, 0.35, 1); this.hiss(o, 1.1, 0.25, 'highpass', 3000, 1600, 0.7, 0.35); }
  /** A round begins, or is won. It waits for the next step of the music, and stays in its key: D. */
  gong(kind: 'start' | 'end') {
    const o = this.out(undefined, 0.44, { room: true }), wait = this.ctx && this.playing ? Math.max(0, Math.min(0.2, this.next - this.ctx.currentTime)) : 0;
    if (this.thing(o, `gong-${kind}`, 1, wait)) return;
    if (kind === 'start') { // A skin, and dark metal that has not settled
      this.tone(o, 'sine', 112, 55, 0.5, 0.85, wait); this.hiss(o, 0.12, 0.4, 'lowpass', 520, 120, 0.8, wait);
      for (const [f, g, d] of [[73.4, 0.3, 1.5], [110, 0.24, 1.3], [155.6, 0.2, 1.2], [157.4, 0.16, 1.2], [233.1, 0.1, 0.8], [331, 0.06, 0.6]]) this.tone(o, 'sine', f, f * 0.996, d, g, wait);
    } else { // The same metal, come to rest
      this.tone(o, 'sine', 82, 55, 0.35, 0.5, wait);
      [[73.4, 0.3, 2.4], [110, 0.24, 2.2], [146.8, 0.22, 2.1], [220, 0.14, 1.7], [293.7, 0.09, 1.4], [349.2, 0.055, 1.1]].forEach(([f, g, d], i) => this.tone(o, 'sine', f, f, d, g, wait + i * 0.045));
    }
  }
  /** The launcher goes up onto the shoulder: straps and cloth, then its weight. */
  heave() {
    const o = this.out(undefined, 0.36, { room: true }); if (this.thing(o, 'heave')) return;
    this.hiss(o, 0.24, 0.5, 'bandpass', 900, 1900, 1.1); this.hiss(o, 0.03, 0.42, 'bandpass', 3100, 2300, 3, 0.09); this.tone(o, 'triangle', 340, 290, 0.05, 0.16, 0.1);
    this.tone(o, 'sine', 104, 46, 0.18, 1, 0.3); this.hiss(o, 0.12, 0.6, 'lowpass', 1100, 170, 0.8, 0.3); this.tone(o, 'sine', 212, 198, 0.24, 0.2, 0.305); this.hiss(o, 0.04, 0.3, 'bandpass', 1700, 900, 2, 0.4);
  }
  /** Loading it: the tube opens, a round as heavy as a dog slides in, the latch shuts. */
  loadShell(step: 0 | 1 | 2) {
    const o = this.out(undefined, 0.4, { room: true }); if (this.thing(o, (['load-open', 'load-slide', 'load-shut'] as const)[step])) return;
    if (step === 0) { this.hiss(o, 0.025, 0.8, 'bandpass', 1900, 1100, 2.2); this.tone(o, 'square', 300, 190, 0.04, 0.18); this.hiss(o, 0.26, 0.9, 'bandpass', 210, 165, 7, 0.05); this.tone(o, 'sine', 176, 150, 0.22, 0.34, 0.05); this.hiss(o, 0.3, 0.2, 'highpass', 2600, 4000, 0.7, 0.06); }
    else if (step === 1) { this.hiss(o, 0.36, 0.55, 'bandpass', 420, 1250, 1.6); this.tone(o, 'triangle', 96, 150, 0.36, 0.22); this.tone(o, 'sine', 98, 44, 0.2, 1.05, 0.36); this.hiss(o, 0.05, 0.6, 'bandpass', 900, 420, 1.2, 0.36); this.tone(o, 'sine', 187, 184, 0.3, 0.16, 0.365); }
    else { this.hiss(o, 0.03, 0.9, 'bandpass', 1300, 800, 1.8); this.tone(o, 'square', 210, 120, 0.05, 0.26); this.tone(o, 'sine', 126, 52, 0.16, 1); this.hiss(o, 0.025, 0.6, 'bandpass', 2300, 1500, 2.4, 0.085); this.tone(o, 'sine', 368, 361, 0.2, 0.14, 0.09); this.tone(o, 'triangle', 92, 184, 0.3, 0.2, 0.12); }
  }

  /** Dark, slow synth line. Drums arrive when the shooting does. */
  update(dt: number) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.flying.length) this.follow(c);
    this.late = 0; this.heat += (this.tension - this.heat) * Math.min(1, dt * 0.9);
    if (!this.playing) { this.next = c.currentTime + 0.1; return; }
    if (this.scored(c)) return;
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

  private band: { calm: GainNode; fight: GainNode; from: number; srcs: AudioBufferSourceNode[] } | null = null;
  /** The recorded music: two loops of the same bars that run together, and the fight comes in over the calm. Called every frame; when nobody calls (a pause, a menu) it fades by itself and goes on in step. */
  private scored(c: AudioContext) {
    if (!this.clips.has('music-calm') || !this.clips.has('music-fight')) return false;
    const t = c.currentTime;
    if (!this.band) {
      const from = t + 0.05, srcs: AudioBufferSourceNode[] = [], part = (id: 'music-calm' | 'music-fight') => { const q = this.clips.get(id)!, s = c.createBufferSource(), g = c.createGain(); s.buffer = q.b; s.loop = true; s.loopStart = LAP / 2; s.loopEnd = LAP / 2 + SCORE; g.gain.value = 0; s.connect(g).connect(this.musicBus); s.start(from); srcs.push(s); return g; };
      this.band = { calm: part('music-calm'), fight: part('music-fight'), from, srcs };
    }
    const hot = Math.max(0, Math.min(1, (this.heat - 0.2) / 0.45)), b = this.band, step = 60 / 104 / 4;
    for (const [g, k] of [[b.calm.gain, Math.cos(hot * Math.PI / 2) * WORLD['music-calm'].gain], [b.fight.gain, Math.sin(hot * Math.PI / 2) * WORLD['music-fight'].gain]] as const) { g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.12); g.setTargetAtTime(0, t + 0.4, 0.15); }
    this.next = b.from + Math.ceil((t - b.from) / step) * step; return true; // A gong waits for this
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
