export type WeaponId = 'pistol' | 'smg' | 'shotgun';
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
  volume: number;
  music: number;
  shake: number;
  fov: number;
  quality: Quality;
  invertY: boolean;
  easy: boolean;
}

export interface SaveData {
  version: 1;
  current: Progress | null;
  unlocked: string[];
  completed: string[];
  settings: Settings;
}

export const SAVE_KEY = 'nightline.save';
export const FIRST_MISSION = 'dead-drop';
export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1, volume: 0.8, music: 0.5, shake: 1, fov: 78, quality: 'high', invertY: false, easy: false,
};

type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const WEAPONS: WeaponId[] = ['pistol', 'smg', 'shotgun'];

function readSettings(v: unknown): Settings {
  const o = isObject(v) ? v : {};
  const d = DEFAULT_SETTINGS;
  return {
    sensitivity: num(o.sensitivity, 0.1, 4, d.sensitivity),
    volume: num(o.volume, 0, 1, d.volume),
    music: num(o.music, 0, 1, d.music),
    shake: num(o.shake, 0, 1, d.shake),
    fov: num(o.fov, 60, 105, d.fov),
    quality: o.quality === 'low' || o.quality === 'medium' || o.quality === 'high' ? o.quality : d.quality,
    invertY: typeof o.invertY === 'boolean' ? o.invertY : d.invertY,
    easy: typeof o.easy === 'boolean' ? o.easy : d.easy,
  };
}

function readProgress(v: unknown): Progress | null {
  if (!isObject(v) || typeof v.missionId !== 'string' || typeof v.checkpoint !== 'number') return null;
  const ammo: Progress['ammo'] = {};
  const raw = isObject(v.ammo) ? v.ammo : {};
  for (const id of WEAPONS) {
    const a = raw[id];
    if (isObject(a)) ammo[id] = { mag: num(a.mag, 0, 99, 0), reserve: num(a.reserve, 0, 999, 0) };
  }
  ammo.pistol ??= { mag: 12, reserve: 0 };
  const weapon = WEAPONS.find((w) => w === v.weapon && ammo[w]) ?? 'pistol';
  return {
    missionId: v.missionId,
    checkpoint: Math.floor(num(v.checkpoint, 0, 999, 0)),
    health: num(v.health, 1, 100, 100),
    stims: Math.floor(num(v.stims, 0, 9, 0)),
    weapon, ammo,
  };
}

function parse(raw: string | null): SaveData {
  let o: Loose = {};
  try {
    const v: unknown = JSON.parse(raw ?? '');
    if (isObject(v) && v.version === 1) o = v;
  } catch { /* A damaged save means a fresh start, never a crash. */ }
  return {
    version: 1,
    current: readProgress(o.current),
    unlocked: [...new Set([FIRST_MISSION, ...strings(o.unlocked)])],
    completed: strings(o.completed),
    settings: readSettings(o.settings),
  };
}

export class SaveStore {
  data: SaveData;
  /** False when the browser refuses storage (private mode, blocked cookies). */
  persistent = true;

  constructor(private storage: Store) {
    let raw: string | null = null;
    try { raw = storage.getItem(SAVE_KEY); } catch { this.persistent = false; }
    this.data = parse(raw);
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
