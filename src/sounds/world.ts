import type { WeaponId } from '../core/Save';
import { THINGS, type Thing } from './things';

/** The recordings by file name. Vite gives the address, nothing is loaded here. */
const FILES = import.meta.glob<string>(['./world/*.mp3', './things/*.mp3'], { eager: true, query: '?url', import: 'default' });

/**
 * What the world does, made with ElevenLabs (model eleven_text_to_sound_v3): drones, what is picked up, the med stim, the blizzard and
 * the sea. Each was asked for with its size, its character and the time it has in the game, then cut to exactly that time.
 * `secs` is how long it is, `gain` how loud in the game. When one did not arrive, the sound made in code plays.
 */
const OWN = {
  /** One drone in the air, a loop. */ 'drone-fly': { secs: 5, gain: 0.85 },
  /** One round of its burst. */ 'drone-shot-1': { secs: 0.19, gain: 0.8 }, 'drone-shot-2': { secs: 0.19, gain: 0.8 }, 'drone-shot-3': { secs: 0.19, gain: 0.8 },
  /** Shot down: the battery goes up, and the motors scream while it falls. */ 'drone-down': { secs: 1.28, gain: 1.4 },
  /** The wreck on the ground. */ 'drone-crash-1': { secs: 0.99, gain: 0.9 }, 'drone-crash-2': { secs: 0.97, gain: 0.9 },
  'pickup-ammo': { secs: 0.44, gain: 0.4 }, 'pickup-stim': { secs: 0.5, gain: 0.4 },
  /** Out of the pocket, cap off. */ 'stim-pocket': { secs: 0.28, gain: 0.3 },
  /** The needle, the gas, the lift. */ 'stim-needle': { secs: 0.88, gain: 0.42 },
  /** The thick of a gust, a loop. */ 'storm-wind': { secs: 13, gain: 0.75 },
  /** A gust coming closer. */ 'storm-rise': { secs: 8.6, gain: 0.36 },
  'storm-thunder': { secs: 5.72, gain: 0.4 },
  /** The sea under the wall, a loop. */ 'sea-storm': { secs: 14.5, gain: 0.3 },
  /** The wave coming closer. It is loudest at its end. */ 'wave-rise': { secs: 2.8, gain: 0.45 },
  /** It breaks, and runs off again. */ 'wave-crash': { secs: 5.48, gain: 0.5 },
  /** It goes over the player's head. */ 'wave-over': { secs: 2, gain: 0.8 },
  /** The cedar wood at night, a loop: crickets, wind in the crowns, an owl far off. */ 'wood-night': { secs: 15, gain: 0.3 },
  /** The river and its fall, a loop. */ 'wood-river': { secs: 11.3, gain: 0.55 },
  /** The roll that hides a shot. */ 'wood-thunder-1': { secs: 6.4, gain: 0.6 }, 'wood-thunder-2': { secs: 6.4, gain: 0.6 }, 'wood-thunder-3': { secs: 6.4, gain: 0.6 },
  /** A marksman far away takes aim, louder and louder, and shoots. */ 'wood-aim': { secs: 1.7, gain: 0.5 }, 'wood-snipe-1': { secs: 2.16, gain: 1.1 }, 'wood-snipe-2': { secs: 2.2, gain: 1.1 },
  /** A glass insulator as tall as a person bursts. */ 'wood-burst': { secs: 1.65, gain: 1.1 },
} as const satisfies Record<string, { secs: number; gain: number }>;
/** Those above and everything in `things.ts`, all played the same way. */
export const WORLD = { ...OWN, ...THINGS };
export type World = keyof typeof WORLD;
export const WORLD_IDS = Object.keys(WORLD) as World[];

/** The first half second of a loop comes once more at its end. So the seam can lie anywhere in there, and what an MP3 adds in front does no harm. */
export const LAP = 0.5;
/** Seconds into `storm-rise` at which the gust is there. */
export const GUST_AT = 4;
export const DRONE_SHOTS = 3, DRONE_CRASHES = 2, THUNDERS = 3, SNIPES = 2;

const wanted = (id: Thing, place: string, guns: readonly WeaponId[]) => { const { on, gun } = THINGS[id] as { on?: string; gun?: WeaponId }; return gun ? guns.includes(gun) : !on || on.split(' ').includes(place); };
/** What a map needs: drones, finds and stims are everywhere, the weather only where it blows. The valley has a stream too. `guns` are those the player can have there. */
export const worldFor = (place: string, guns: readonly WeaponId[] = []): World[] => WORLD_IDS.filter((id) => (id in THINGS ? wanted(id as Thing, place, guns) : id === 'wood-river' && place === 'valley' ? true : id.startsWith('storm-') ? place === 'mountain' : /^(sea|wave)-/.test(id) ? place === 'breakwater' : id.startsWith('wood-') ? place === 'cedar' : true));
export const isWorld = (name: string): name is World => name in WORLD;
export const worldUrl = (id: World) => FILES[`./${id in THINGS ? 'things' : 'world'}/${id}.mp3`];
