import type { WeaponId } from '../core/Save';
import type { BoostKind } from '../world/boost';

/** The recordings by file name. Vite gives the address, nothing is loaded here. */
const FILES = import.meta.glob<string>('./shots/*.mp3', { eager: true, query: '?url', import: 'default' });

/**
 * The player's own guns, made with ElevenLabs (model eleven_text_to_sound_v3). Each was asked for with the kind and size of the gun, its
 * bullet, the feeling of the game and how soon the next shot follows. The takes came back loud for far too long, so each is cut to its
 * gun: full while the shot lands, then dying away before the next one. All are dry, because the game adds the echo of the place.
 * `takes` is how many there are to choose from, `secs` how long each is, `gain` how loud in the game.
 */
export const SHOTS: Record<WeaponId, { takes: number; secs: number; gain: number }> = {
  pistol: { takes: 3, secs: 0.36, gain: 1.35 }, smg: { takes: 3, secs: 0.16, gain: 0.83 }, shotgun: { takes: 3, secs: 0.7, gain: 2.3 }, rifle: { takes: 3, secs: 0.34, gain: 1.22 },
  mg: { takes: 3, secs: 0.12, gain: 1.35 }, launcher: { takes: 2, secs: 2, gain: 2 }, undertow: { takes: 3, secs: 1.4, gain: 1.95 }, monsoon: { takes: 3, secs: 0.19, gain: 1.05 },
  /** The biggest of all. It rolls away between the hills by itself. */ raijin: { takes: 3, secs: 2.87, gain: 1.5 },
};
/** The jumps: a magnetic push, then the air rushing past for as long as the flight lasts. */
export const PADS: Record<BoostKind, { secs: number; gain: number }> = { leap: { secs: 1.3, gain: 0.4 }, dash: { secs: 0.7, gain: 0.4 }, vault: { secs: 1.75, gain: 0.34 } };
/** The last rounds: a struck steel tube, tuned to each gun from its own `note` in Hz, and the bolt that stays open. */
export const LOW = { ring: { secs: 0.42, gain: 1.65, note: 3155 }, bolt: { secs: 0.2, gain: 0.56 } };

export type Take = `shot-${WeaponId}-${number}` | `pad-${BoostKind}` | `low-${keyof typeof LOW}`;
const shotsOf = (id: WeaponId) => Array.from({ length: SHOTS[id].takes }, (_, i): Take => `shot-${id}-${i + 1}`);
const always: Take[] = ['pad-leap', 'pad-dash', 'pad-vault', 'low-ring', 'low-bolt'];
export const SHOT_IDS: Take[] = [...(Object.keys(SHOTS) as WeaponId[]).flatMap(shotsOf), ...always];
/** What a mission needs whose player carries these guns. */
export const takesFor = (guns: readonly WeaponId[]): Take[] => [...guns.flatMap(shotsOf), ...always];
export const isTake = (name: string): name is Take => /^(shot|pad|low)-/.test(name);
export const takeUrl = (id: Take) => FILES[`./shots/${id}.mp3`];
