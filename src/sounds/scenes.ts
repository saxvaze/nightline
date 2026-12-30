/** The recordings by file name. Vite gives the address, nothing is loaded here. */
const FILES = import.meta.glob<string>('./scenes/*.mp3', { eager: true, query: '?url', import: 'default' });

/**
 * What is heard while the player dies and while a great shot is shown, made with ElevenLabs (model eleven_text_to_sound_v3).
 * Every layer was asked for on its own, then laid over the others at the moment it belongs to:
 * the death is a blow to the chest, the world draining away and one last breath. Only air, no voice: nobody ever says who the courier is.
 * The bullet is the rising half of a passing one, slowed down. It is loudest at its end, so it is started to end when the bullet lands.
 * The hit is a crack on a helmet, a deep blow slowed down, and a visor that breaks and shorts out.
 * `secs` is how long it is, `gain` how loud in the game. When one did not arrive, the sound made in code plays.
 */
export const SCENES = {
  death: { secs: 3.1, gain: 0.5 },
  'headshot-flight': { secs: 1.17, gain: 0.5 },
  'headshot-hit': { secs: 1.75, gain: 0.5 },
} as const satisfies Record<string, { secs: number; gain: number }>;
export type Scene = keyof typeof SCENES;
export const SCENE_IDS = Object.keys(SCENES) as Scene[];
export const isScene = (name: string): name is Scene => name in SCENES;
export const sceneUrl = (id: Scene) => FILES[`./scenes/${id}.mp3`];
