/** The recordings by file name. Vite gives the address, nothing is loaded here. */
const FILES = import.meta.glob<string>('./world/*.mp3', { eager: true, query: '?url', import: 'default' });

/**
 * What the world does, made with ElevenLabs (model eleven_text_to_sound_v3): drones, what is picked up, the med stim, the blizzard and
 * the sea. Each was asked for with its size, its character and the time it has in the game, then cut to exactly that time.
 * `secs` is how long it is, `gain` how loud in the game. When one did not arrive, the sound made in code plays.
 */
export const WORLD = {
  /** One drone in the air, a loop. */ 'drone-fly': { secs: 5, gain: 0.5 },
  /** One round of its burst. */ 'drone-shot-1': { secs: 0.19, gain: 0.8 }, 'drone-shot-2': { secs: 0.19, gain: 0.8 }, 'drone-shot-3': { secs: 0.19, gain: 0.8 },
  /** Shot down: the battery goes up, and the motors scream while it falls. */ 'drone-down': { secs: 1.28, gain: 1.2 },
  /** The wreck on the ground. */ 'drone-crash-1': { secs: 0.99, gain: 0.9 }, 'drone-crash-2': { secs: 0.97, gain: 0.9 },
  'pickup-ammo': { secs: 0.44, gain: 0.5 }, 'pickup-stim': { secs: 0.5, gain: 0.5 },
  /** Out of the pocket, cap off. */ 'stim-pocket': { secs: 0.28, gain: 0.35 },
  /** The needle, the gas, the lift. */ 'stim-needle': { secs: 0.88, gain: 0.5 },
  /** The thick of a gust, a loop. */ 'storm-wind': { secs: 13, gain: 0.5 },
  /** A gust coming closer. */ 'storm-rise': { secs: 8.6, gain: 0.5 },
  'storm-thunder': { secs: 5.72, gain: 0.5 },
  /** The sea under the wall, a loop. */ 'sea-storm': { secs: 14.5, gain: 0.3 },
  /** The wave coming closer. It is loudest at its end. */ 'wave-rise': { secs: 2.8, gain: 0.5 },
  /** It breaks, and runs off again. */ 'wave-crash': { secs: 5.48, gain: 0.6 },
  /** It goes over the player's head. */ 'wave-over': { secs: 2, gain: 0.6 },
} as const satisfies Record<string, { secs: number; gain: number }>;
export type World = keyof typeof WORLD;
export const WORLD_IDS = Object.keys(WORLD) as World[];

/** The first half second of a loop comes once more at its end. So the seam can lie anywhere in there, and what an MP3 adds in front does no harm. */
export const LAP = 0.5;
/** Seconds into `storm-rise` at which the gust is there. */
export const GUST_AT = 4;
export const DRONE_SHOTS = 3, DRONE_CRASHES = 2;

/** What a mission needs: drones, finds and stims are everywhere, the weather only where it blows. */
export const worldFor = (place: string): World[] => WORLD_IDS.filter((id) => (id.startsWith('storm-') ? place === 'mountain' : /^(sea|wave)-/.test(id) ? place === 'breakwater' : true));
export const isWorld = (name: string): name is World => name in WORLD;
export const worldUrl = (id: World) => FILES[`./world/${id}.mp3`];
