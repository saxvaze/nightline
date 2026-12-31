export type WeaponId = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'mg' | 'launcher' | 'undertow' | 'monsoon' | 'raijin';
export interface Ammo { mag: number; reserve: number }

export interface Progress {
  missionId: string;
  checkpoint: number;
  health: number;
  stims: number;
  weapon: WeaponId;
  ammo: Partial<Record<WeaponId, Ammo>>;
}

/** What the player carries from one mission to the next. */
export type Kit = Omit<Progress, 'missionId' | 'checkpoint'>;

export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  sensitivity: number;
  /** Touch screens: how fast a swipe turns, how large the buttons are, help with aiming, and firing without a button. */
  touchSpeed: number;
  buttons: number;
  aimHelp: boolean;
  autoFire: boolean;
  volume: number;
  music: number;
  shake: number;
  fov: number;
  quality: Quality;
  /** The quality follows what the computer can do. Off once the player has chosen one. */
  auto: boolean;
  invertY: boolean;
  /** The space bar shoots, for playing on a trackpad. Jumping is then on V. */
  spaceFires: boolean;
  easy: boolean;
  /** Now and then a great shot is shown from outside, in slow motion. */
  showShots: boolean;
}

export interface SaveData {
  version: 2;
  current: Progress | null;
  unlocked: string[];
  completed: string[];
  settings: Settings;
}

export const SAVE_KEY = 'nightline.save';
export const FIRST_MISSION = 'dead-drop';
export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1, touchSpeed: 1, buttons: 1, aimHelp: true, autoFire: false, volume: 0.8, music: 0.5, shake: 1, fov: 78, quality: 'high', auto: true, invertY: false, spaceFires: false, easy: false, showShots: true,
};

/** On a phone 78 degrees up and down would be a fisheye across, and the picture has to be cheaper. */
export const PHONE_SETTINGS: Settings = { ...DEFAULT_SETTINGS, fov: 64, quality: 'medium' };

type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const WEAPONS: WeaponId[] = ['pistol', 'smg', 'shotgun', 'rifle', 'mg', 'launcher', 'undertow', 'monsoon', 'raijin'];

function readSettings(v: unknown, d: Settings): Settings {
  const o = isObject(v) ? v : {};
  return {
    sensitivity: num(o.sensitivity, 0.1, 4, d.sensitivity),
    touchSpeed: num(o.touchSpeed, 0.2, 3, d.touchSpeed),
    buttons: num(o.buttons, 0.8, 1.3, d.buttons),
    showShots: typeof o.showShots === 'boolean' ? o.showShots : d.showShots,
    aimHelp: typeof o.aimHelp === 'boolean' ? o.aimHelp : d.aimHelp,
    autoFire: typeof o.autoFire === 'boolean' ? o.autoFire : d.autoFire,
    volume: num(o.volume, 0, 1, d.volume),
    music: num(o.music, 0, 1, d.music),
    shake: num(o.shake, 0, 1, d.shake),
    fov: num(o.fov, 50, 105, d.fov),
    quality: o.quality === 'low' || o.quality === 'medium' || o.quality === 'high' ? o.quality : d.quality,
    auto: typeof o.auto === 'boolean' ? o.auto : d.auto && (o.quality === undefined || o.quality === d.quality),
    spaceFires: typeof o.spaceFires === 'boolean' ? o.spaceFires : d.spaceFires,
    invertY: typeof o.invertY === 'boolean' ? o.invertY : d.invertY,
    easy: typeof o.easy === 'boolean' ? o.easy : d.easy,
  };
}

/** Missions that are no longer in the game, and the one that follows. Whoever stopped in one goes on at the start of the next. */
const GONE: Record<string, string> = { 'proving-ground': 'breakwater' };

function readProgress(v: unknown): Progress | null {
  if (!isObject(v) || typeof v.missionId !== 'string' || typeof v.checkpoint !== 'number') return null;
  const instead = GONE[v.missionId];
  const ammo: Progress['ammo'] = {};
  const raw = isObject(v.ammo) ? v.ammo : {};
  for (const id of WEAPONS) {
    const a = raw[id];
    if (isObject(a)) ammo[id] = { mag: num(a.mag, 0, 999, 0), reserve: num(a.reserve, 0, 999, 0) };
  }
  ammo.pistol ??= { mag: 12, reserve: 0 };
  const weapon = WEAPONS.find((w) => w === v.weapon && ammo[w]) ?? 'pistol';
  return {
    missionId: instead ?? v.missionId,
    checkpoint: instead ? 0 : Math.floor(num(v.checkpoint, 0, 999, 0)),
    health: num(v.health, 1, 100, 100),
    stims: Math.floor(num(v.stims, 0, 9, 0)),
    weapon, ammo,
  };
}

/** Version 1 knew only computers. Whoever never touched these two gets what suits the device. */
function fromFirst(v: unknown): unknown {
  if (!isObject(v)) return v;
  const { fov, quality, ...rest } = v;
  return { ...rest, ...(fov === 78 ? {} : { fov }), ...(quality === 'high' ? {} : { quality }) };
}

function parse(raw: string | null, defaults: Settings): SaveData {
  let o: Loose = {};
  try {
    const v: unknown = JSON.parse(raw ?? '');
    if (isObject(v) && v.version === 1) o = { ...v, settings: fromFirst(v.settings) };
    if (isObject(v) && v.version === 2) o = v;
  } catch { /* A damaged save means a fresh start, never a crash. */ }
  return {
    version: 2,
    current: readProgress(o.current),
    unlocked: [...new Set([FIRST_MISSION, ...strings(o.unlocked).map((id) => GONE[id] ?? id)])],
    completed: strings(o.completed).filter((id) => !(id in GONE)),
    settings: readSettings(o.settings, defaults),
  };
}

export class SaveStore {
  data: SaveData;
  /** False when the browser refuses storage (private mode, blocked cookies). */
  persistent = true;

  constructor(private storage: Store, readonly defaults: Settings = DEFAULT_SETTINGS) {
    let raw: string | null = null;
    try { raw = storage.getItem(SAVE_KEY); } catch { this.persistent = false; }
    this.data = parse(raw, defaults);
  }

  saveProgress(p: Progress) {
    this.data.current = structuredClone(p);
    this.write();
  }

  /** With a next mission, Continue will start it carrying `kit`. */
  completeMission(id: string, next?: string, kit?: Kit) {
    const d = this.data;
    d.current = next && kit ? { missionId: next, checkpoint: 0, ...structuredClone(kit) } : null;
    if (!d.completed.includes(id)) d.completed.push(id);
    if (next && !d.unlocked.includes(next)) d.unlocked.push(next);
    this.write();
  }

  saveSettings(s: Settings) {
    this.data.settings = { ...s };
    this.write();
  }

  private write() {
    try { this.storage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { this.persistent = false; }
  }
}
