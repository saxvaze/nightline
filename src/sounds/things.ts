import type { WeaponId } from '../core/Save';
/**
 * Everything else that is heard, made with ElevenLabs (eleven_text_to_sound_v3, the music with eleven_music_v2_5): enemies, hits, glass,
 * feet, doors, machines, traffic and music. Each was asked for with the situation, what it does and the time it has, then cut to that time.
 * `secs` is how long it is, `gain` how loud: set by measuring it against the sound made in code that it replaced. Names that end in a
 * number are takes of one sound. `on` names the maps that have it; without it every map does.
 */
export const THINGS = {
  // Enemies. Low and rough, so that nobody takes them for the player's own guns.
  'foe-guard-1': { secs: 0.27, gain: 0.84 }, 'foe-guard-2': { secs: 0.27, gain: 0.84 }, 'foe-guard-3': { secs: 0.25, gain: 0.84 }, 'foe-heavy-1': { secs: 0.38, gain: 1 }, 'foe-heavy-2': { secs: 0.38, gain: 1 },
  'knife-raise-1': { secs: 0.42, gain: 0.27 }, 'knife-raise-2': { secs: 0.34, gain: 0.27 }, 'knife-miss-1': { secs: 0.34, gain: 0.38 }, 'knife-miss-2': { secs: 0.32, gain: 0.38 }, 'knife-cut-1': { secs: 0.3, gain: 0.74 },
  'knife-cut-2': { secs: 0.32, gain: 0.74 },
  // A shot landing, by what it lands on.
  'hit-metal-1': { secs: 0.34, gain: 0.5 }, 'hit-metal-2': { secs: 0.3, gain: 0.5 }, 'hit-paint-1': { secs: 0.32, gain: 0.64 }, 'hit-paint-2': { secs: 0.32, gain: 0.64 }, 'hit-wood-1': { secs: 0.34, gain: 0.49 },
  'hit-wood-2': { secs: 0.3, gain: 0.49 }, 'hit-cloth-1': { secs: 0.28, gain: 0.41 }, 'hit-cloth-2': { secs: 0.28, gain: 0.41 }, 'hit-rubber-1': { secs: 0.34, gain: 1.2 }, 'hit-rubber-2': { secs: 0.26, gain: 1.2 },
  'hit-plastic-1': { secs: 0.26, gain: 0.21 }, 'hit-plastic-2': { secs: 0.26, gain: 0.21 }, 'hit-snow-1': { secs: 0.22, gain: 0.4 }, 'hit-snow-2': { secs: 0.28, gain: 0.4 },
  'hit-ice-1': { secs: 0.28, gain: 1.6, on: 'mountain valley' }, 'hit-ice-2': { secs: 0.32, gain: 1.6, on: 'mountain valley' }, 'hit-wet-1': { secs: 0.38, gain: 0.63 }, 'hit-wet-2': { secs: 0.34, gain: 0.63 },
  'hit-field-1': { secs: 0.3, gain: 0.28 }, 'hit-field-2': { secs: 0.34, gain: 0.28 }, 'hit-stone-1': { secs: 0.32, gain: 0.55 }, 'hit-stone-2': { secs: 0.3, gain: 0.55 },
  // Loose things that fall over or are kicked.
  'knock-tin-1': { secs: 0.42, gain: 0.37 }, 'knock-tin-2': { secs: 0.44, gain: 0.37 }, 'knock-glass-1': { secs: 0.26, gain: 0.44 }, 'knock-glass-2': { secs: 0.26, gain: 0.44 }, 'knock-steel-1': { secs: 0.55, gain: 0.66 },
  'knock-steel-2': { secs: 0.55, gain: 0.66 }, 'knock-card-1': { secs: 0.2, gain: 0.62 }, 'knock-card-2': { secs: 0.16, gain: 0.62 }, 'knock-plastic-1': { secs: 0.2, gain: 0.46 }, 'knock-plastic-2': { secs: 0.24, gain: 0.46 },
  // What breaks. The splinters land on their own, as late as the pane was high.
  'crack-1': { secs: 0.24, gain: 0.82 }, 'crack-2': { secs: 0.34, gain: 0.82 }, 'shatter': { secs: 0.95, gain: 0.84 }, 'shatter-land': { secs: 0.9, gain: 0.76 }, 'pop-1': { secs: 0.5, gain: 0.62 },
  'pop-2': { secs: 0.55, gain: 0.62 }, 'cans': { secs: 1.4, gain: 0.35, on: 'city' }, 'chirp': { secs: 0.17, gain: 0.14 },
  // The player's shot landing on somebody. `ping` is the head: a bell tuned to 2349 Hz, and nothing else may ring there.
  'body-plate-1': { secs: 0.2, gain: 0.44 }, 'body-plate-2': { secs: 0.22, gain: 0.44 }, 'body-cloth-1': { secs: 0.2, gain: 0.52 }, 'body-cloth-2': { secs: 0.24, gain: 0.52 }, 'body-glass-1': { secs: 0.22, gain: 0.46 },
  'body-glass-2': { secs: 0.24, gain: 0.46 }, 'body-metal-1': { secs: 0.24, gain: 0.4 }, 'body-metal-2': { secs: 0.28, gain: 0.4 }, 'body-head-1': { secs: 0.24, gain: 0.25 }, 'body-head-2': { secs: 0.24, gain: 0.25 },
  'ping': { secs: 0.3, gain: 0.4 }, 'kill-1': { secs: 0.56, gain: 0.69 }, 'kill-2': { secs: 0.6, gain: 0.69 },
  // The player.
  'hurt-1': { secs: 0.34, gain: 1.4 }, 'hurt-2': { secs: 0.36, gain: 1.4 }, 'heart': { secs: 0.24, gain: 1.6 }, 'whiz-1': { secs: 0.34, gain: 0.15 }, 'whiz-2': { secs: 0.34, gain: 0.15 }, 'drop-1': { secs: 0.32, gain: 1.1 },
  'drop-2': { secs: 0.3, gain: 1.1 }, 'land': { secs: 0.32, gain: 0.85 }, 'fall': { secs: 1.1, gain: 2.2, on: 'mountain valley' }, 'empty': { secs: 0.09, gain: 0.15 }, 'take-gun': { secs: 0.74, gain: 0.6 },
  // Feet, one step each.
  'step-wet-1': { secs: 0.3, gain: 0.36 }, 'step-wet-2': { secs: 0.3, gain: 0.36 }, 'step-wet-3': { secs: 0.3, gain: 0.36 }, 'step-metal-1': { secs: 0.28, gain: 1 }, 'step-metal-2': { secs: 0.28, gain: 1 },
  'step-metal-3': { secs: 0.28, gain: 1 }, 'step-metal-4': { secs: 0.28, gain: 1 }, 'step-metal-5': { secs: 0.28, gain: 1 }, 'step-metal-6': { secs: 0.28, gain: 1 },
  'step-snow-1': { secs: 0.26, gain: 0.37, on: 'mountain valley' }, 'step-snow-2': { secs: 0.26, gain: 0.37, on: 'mountain valley' }, 'step-snow-3': { secs: 0.26, gain: 0.37, on: 'mountain valley' },
  'step-snow-4': { secs: 0.26, gain: 0.37, on: 'mountain valley' }, 'step-snow-5': { secs: 0.26, gain: 0.37, on: 'mountain valley' }, 'step-snow-6': { secs: 0.26, gain: 0.37, on: 'mountain valley' },
  'step-moss-1': { secs: 0.3, gain: 0.79, on: 'cedar' }, 'step-moss-2': { secs: 0.3, gain: 0.79, on: 'cedar' }, 'step-moss-3': { secs: 0.3, gain: 0.79, on: 'cedar' }, 'step-moss-4': { secs: 0.3, gain: 0.79, on: 'cedar' },
  'step-moss-5': { secs: 0.3, gain: 0.79, on: 'cedar' },
  // Panels, menus and news.
  'ui': { secs: 0.12, gain: 0.37 }, 'work': { secs: 0.09, gain: 0.39 }, 'accept': { secs: 0.42, gain: 0.79 }, 'radio': { secs: 0.12, gain: 0.26 },
  // Blasts.
  'explode': { secs: 1.9, gain: 3.2 }, 'big-blast': { secs: 2.9, gain: 3, gun: 'launcher' },
  // Heard in some places only.
  'clang-1': { secs: 0.36, gain: 0.49, on: 'city skyline' }, 'clang-2': { secs: 0.4, gain: 0.49, on: 'city skyline' }, 'charge': { secs: 0.64, gain: 0.19, on: 'skyline' }, 'shell': { secs: 0.95, gain: 0.37, on: 'mountain' },
  'door-1': { secs: 0.6, gain: 0.65, on: 'train' }, 'door-2': { secs: 0.62, gain: 0.65, on: 'train' }, 'jolt': { secs: 1.3, gain: 1.4, on: 'train' }, 'horn': { secs: 2.5, gain: 0.52, on: 'train skyline valley cedar breakwater' },
  'engine': { secs: 2.95, gain: 0.29, on: 'mountain' }, 'breaker': { secs: 2.8, gain: 1.4, on: 'valley breakwater' }, 'dial': { secs: 0.07, gain: 0.11, on: 'cedar' }, 'wail': { secs: 4.2, gain: 1, on: 'breakwater' },
  // The rolling doors of the barrier, and the launcher. `gun` loads a sound with the weapon it belongs to, on any map. A shutter hits its stop after 1.0 s going up and 0.86 s coming down.
  'slam-open': { secs: 1.5, gain: 0.85, on: 'breakwater' }, 'slam-shut': { secs: 1.6, gain: 1.6, on: 'breakwater' }, 'lamp-call': { secs: 0.58, gain: 1.2, on: 'breakwater' },
  'load-open': { secs: 0.5, gain: 0.64, gun: 'launcher' }, 'load-slide': { secs: 0.4, gain: 0.95, gun: 'launcher' },
  'load-shut': { secs: 0.5, gain: 0.93, gun: 'launcher' }, 'heave': { secs: 0.72, gain: 1.5, gun: 'launcher' }, 'bell': { secs: 2.4, gain: 1.3, gun: 'launcher' },
  // Loops: weather and machines, then what flies and turns.
  'loop-rain': { secs: 6.5, gain: 0.5, on: 'city skyline breakwater' }, 'loop-rail': { secs: 6.5, gain: 0.5, on: 'train valley' }, 'loop-wind': { secs: 6.5, gain: 0.5 }, 'loop-hum': { secs: 6.5, gain: 0.5 },
  'loop-diesel': { secs: 2.9, gain: 0.5, on: 'mountain' }, 'loop-taxi': { secs: 6.5, gain: 2.8, on: 'city skyline' }, 'loop-racer': { secs: 6.5, gain: 2.9, on: 'city skyline' },
  'loop-hauler': { secs: 6.5, gain: 2.4, on: 'city skyline' }, 'loop-courier': { secs: 6.5, gain: 3.5, on: 'city skyline' }, 'loop-spin': { secs: 6.5, gain: 3.2, gun: 'mg' }, 'loop-rocket': { secs: 6.5, gain: 2.1, gun: 'launcher' },
  // The music, two loops of the same 16 bars, one over the other: 104 beats a minute, D minor.
  'music-calm': { secs: 37.42, gain: 0.32 }, 'music-fight': { secs: 37.42, gain: 0.77 },
} as const satisfies Record<string, { secs: number; gain: number; on?: string; gun?: WeaponId }>;
export type Thing = keyof typeof THINGS;
/** The name without the number of the take. */
type Bare<T extends string> = T extends `${infer N}-${1 | 2 | 3 | 4 | 5 | 6}` ? N : T;
export type ThingName = Bare<Thing>;
/** The takes of each sound. */
export const THING_TAKES = Object.keys(THINGS).reduce((all, id) => { const name = id.replace(/-\d$/, ''); (all[name] ??= []).push(id as Thing); return all; }, {} as Record<string, Thing[]>);
/** Seconds of music before it comes round again: 16 bars. */
export const SCORE = 16 * 4 * 60 / 104;
