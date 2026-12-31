import type { WeaponId } from '../core/Save';
import { RELOADS } from '../entities/reload';

/** The recordings by file name. Vite gives the address, nothing is loaded here. */
const FILES = import.meta.glob<string>('./*.mp3', { eager: true, query: '?url', import: 'default' });

/**
 * What the hands do to a gun while it is loaded, made with ElevenLabs (model eleven_text_to_sound_v3). Each was asked for with the kind
 * of gun, its character and how long the movement takes in the game: without the time a click came back three seconds long.
 * Then cut, evened out to one loudness, and given a low thump where the gun is heavy.
 * `hit` is when its loudest click is heard, in seconds: the tables in `reload.ts` start it that much before the part goes home.
 * `gain` is how loud it is in the game, `stage` the sound made in code that stands in when a recording did not arrive.
 */
export const CLIPS = {
  // Light, compact 9 mm pistol, one-second reload. Crisp, light, precise
  'pistol-out': { hit: 0.005, gain: 0.45, stage: 0 }, 'pistol-in': { hit: 0.105, gain: 0.38, stage: 1 }, 'pistol-slide': { hit: 0.117, gain: 0.38, stage: 2 },
  // Small, light, rapid-fire submachine gun, hurried. Polymer and sheet metal
  'smg-out': { hit: 0.269, gain: 0.25, stage: 0 }, 'smg-in': { hit: 0.035, gain: 0.53, stage: 1 }, 'smg-bolt': { hit: 0.135, gain: 0.34, stage: 2 },
  // Precise, solid battle rifle, trained hands. Weighty, well machined. The Undertow plays them slower and deeper
  'rifle-out': { hit: 0.052, gain: 0.28, stage: 0 }, 'rifle-in': { hit: 0.082, gain: 0.45, stage: 1 }, 'rifle-bolt': { hit: 0.137, gain: 0.41, stage: 2 },
  // Chunky pump-action shotgun. Thick plastic shells past a spring, then the pump
  'shotgun-gate': { hit: 0.045, gain: 0.28, stage: 0 }, 'shotgun-shell': { hit: 0.1, gain: 0.31, stage: 1 }, 'shotgun-pump': { hit: 0.145, gain: 0.41, stage: 2 },
  // Big belt-fed machine gun, four slow seconds. Loose, heavy, industrial
  'monsoon-open': { hit: 0.05, gain: 0.48, stage: 0 }, 'monsoon-off': { hit: 0.177, gain: 0.29, stage: 0 }, 'monsoon-on': { hit: 0.422, gain: 0.39, stage: 1 },
  'monsoon-belt': { hit: 0.175, gain: 0.25, stage: 1 }, 'monsoon-shut': { hit: 0.057, gain: 0.53, stage: 1 }, 'monsoon-bolt': { hit: 0.242, gain: 0.38, stage: 2 },
  // An enormous sniper rifle: long bolt, a magazine as heavy as a brick
  'raijin-out': { hit: 0.209, gain: 0.42, stage: 0 }, 'raijin-in': { hit: 0.116, gain: 0.5, stage: 1 }, 'raijin-bolt': { hit: 0.205, gain: 0.5, stage: 2 },
} as const satisfies Record<string, { hit: number; gain: number; stage: 0 | 1 | 2 }>;
export type Clip = keyof typeof CLIPS;

export const isClip = (name: string): name is Clip => name in CLIPS;
export const clipUrl = (clip: Clip) => FILES[`./${clip}.mp3`];
/** What a gun needs, each once. */
export const clipsOf = (id: WeaponId): Clip[] => [...new Set(RELOADS[id].sounds.map((s) => s[1]).filter(isClip))];
