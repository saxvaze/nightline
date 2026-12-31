import type { WeaponId } from '../core/Save';

/** The recordings by file name. Vite gives the address, nothing is loaded here. */
const FILES = import.meta.glob<string>('./ready/*.mp3', { eager: true, query: '?url', import: 'default' });

/**
 * A gun comes out and is made ready: the slide, bolt or pump once back and home, no magazine. Made with ElevenLabs (model
 * eleven_text_to_sound_v3), one for each gun, asked for with its size, its character and how long the movement takes.
 * It starts when the gun comes into the picture. `hit` is when its loudest click is heard, in seconds: the part goes home then
 * (`rack`), just as the gun is up. `gain` is how loud it is in the game, `secs` how long it is.
 */
export const READY: Record<WeaponId, { secs: number; hit: number; gain: number }> = {
  /** Light and crisp. */ pistol: { secs: 0.42, hit: 0.202, gain: 0.34 },
  /** Thin and hurried. */ smg: { secs: 0.415, hit: 0.223, gain: 0.34 },
  /** The pump, thick and hollow. */ shotgun: { secs: 0.538, hit: 0.287, gain: 0.38 },
  /** Firm, well machined. */ rifle: { secs: 0.555, hit: 0.296, gain: 0.38 },
  /** Deep and slow, like the latch of a hatch. */ undertow: { secs: 0.663, hit: 0.257, gain: 0.45 },
  /** The belt rattles, then the heavy bolt. */ monsoon: { secs: 0.56, hit: 0.326, gain: 0.42 },
  /** Long and massive: a vault being shut. */ raijin: { secs: 0.505, hit: 0.342, gain: 0.44 },
  /** Its handle, the barrels ticking round, the motor waking. */ mg: { secs: 0.705, hit: 0.279, gain: 0.3 },
  /** The tube lands on the shoulder, the latch locks. */ launcher: { secs: 0.83, hit: 0.333, gain: 0.5 },
};
/** How far the slide, bolt or pump travels, in metres. The two guns of the range show nothing. */
const FAR: Partial<Record<WeaponId, number>> = { pistol: 0.034, smg: 0.052, rifle: 0.064, shotgun: 0.1, undertow: 0.064, monsoon: 0.065, raijin: 0.09 };
/** How far that part is back, `t` seconds after the gun came out. It is home with the loudest click. */
export function rack(id: WeaponId, t: number) {
  const { hit } = READY[id], back = hit * 0.55, ease = (k: number) => k * k * (3 - 2 * k);
  return t <= 0 || t >= hit ? 0 : (FAR[id] ?? 0) * (t < back ? ease(t / back) : 1 - ((t - back) / (hit - back)) ** 2);
}

export type Ready = `ready-${WeaponId}`;
export const readyOf = (id: WeaponId): Ready => `ready-${id}`;
export const isReady = (name: string): name is Ready => name.startsWith('ready-');
export const readyUrl = (id: Ready) => FILES[`./ready/${id}.mp3`];
