import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, PHONE_SETTINGS, SAVE_KEY, SaveStore, type Progress } from '../src/core/Save';

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

const progress: Progress = {
  missionId: 'northbound', checkpoint: 3, health: 62, weapon: 'smg', stims: 1,
  ammo: { pistol: { mag: 7, reserve: 0 }, smg: { mag: 11, reserve: 90 } },
};

describe('SaveStore', () => {
  it('starts fresh with the first mission unlocked', () => {
    const s = new SaveStore(new MemoryStorage());
    expect(s.data.current).toBeNull();
    expect(s.data.unlocked).toEqual(['dead-drop']);
    expect(s.data.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('restores a checkpoint exactly after a restart', () => {
    const mem = new MemoryStorage();
    new SaveStore(mem).saveProgress(progress);
    expect(new SaveStore(mem).data.current).toEqual(progress);
  });

  it('finishing the last mission leaves nothing to continue', () => {
    const s = new SaveStore(new MemoryStorage());
    s.saveProgress(progress);
    s.completeMission('northbound');
    expect(s.data.current).toBeNull();
  });

  it('completing a mission unlocks the next, and Continue starts it with the same weapons', () => {
    const mem = new MemoryStorage();
    const s = new SaveStore(mem);
    s.saveProgress({ ...progress, missionId: 'dead-drop' });
    const { missionId: _m, checkpoint: _c, ...kit } = progress;
    s.completeMission('dead-drop', 'northbound', kit);
    const again = new SaveStore(mem).data;
    expect(again.current).toEqual({ ...progress, missionId: 'northbound', checkpoint: 0 });
    expect(again.completed).toEqual(['dead-drop']);
    expect(again.unlocked).toEqual(['dead-drop', 'northbound']);
  });

  it.each(['', 'not json', 'null', '[]', '{"version":99}', '{"version":1,"current":{"missionId":5}}'])(
    'ignores a damaged save: %s', (raw) => {
      const mem = new MemoryStorage();
      mem.data.set(SAVE_KEY, raw);
      const s = new SaveStore(mem);
      expect(s.data.current).toBeNull();
      expect(s.data.unlocked).toContain('dead-drop');
    });

  it('keeps good settings and clamps silly ones', () => {
    const mem = new MemoryStorage();
    mem.data.set(SAVE_KEY, JSON.stringify({ version: 1, settings: { shake: 900, volume: 0.3, quality: 'banana' } }));
    const { settings } = new SaveStore(mem).data;
    expect(settings.shake).toBe(1);
    expect(settings.volume).toBe(0.3);
    expect(settings.quality).toBe(DEFAULT_SETTINGS.quality);
  });

  it('still runs when storage is blocked', () => {
    const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    const s = new SaveStore(blocked);
    expect(() => s.saveProgress(progress)).not.toThrow();
    expect(s.data.current).toEqual(progress);
    expect(s.persistent).toBe(false);
  });

  it('takes over a save from before there were phones', () => {
    const mem = new MemoryStorage(); mem.data.set(SAVE_KEY, JSON.stringify({ version: 1, current: progress, unlocked: ['dead-drop', 'skyline'], completed: ['dead-drop'], settings: { ...DEFAULT_SETTINGS, shake: 0.4, fov: 90 } }));
    const s = new SaveStore(mem); expect(s.data.version).toBe(2); expect(s.data.current).toEqual(progress); expect(s.data.completed).toEqual(['dead-drop']); expect(s.data.settings).toEqual({ ...DEFAULT_SETTINGS, shake: 0.4, fov: 90 });
  });

  it('loads a save from before there was a rifle, and keeps the rifle once it is found', () => {
    const mem = new MemoryStorage(); mem.data.set(SAVE_KEY, JSON.stringify({ version: 2, current: progress, unlocked: ['dead-drop'], completed: [], settings: DEFAULT_SETTINGS }));
    const s = new SaveStore(mem); expect(s.data.current).toEqual(progress); expect(s.data.current!.ammo.rifle).toBeUndefined();
    const found: Progress = { ...progress, weapon: 'rifle', ammo: { ...progress.ammo, rifle: { mag: 9, reserve: 72 } } }; s.saveProgress(found); expect(new SaveStore(mem).data.current).toEqual(found);
    mem.data.set(SAVE_KEY, JSON.stringify({ version: 2, current: { ...progress, weapon: 'rifle' } })); expect(new SaveStore(mem).data.current!.weapon).toBe('pistol'); // In hand, but never found
  });

  it('keeps the two heavy weapons, for the day a mission has them again', () => {
    const mem = new MemoryStorage(), s = new SaveStore(mem), at: Progress = { missionId: 'breakwater', checkpoint: 4, health: 71, stims: 2, weapon: 'launcher', ammo: { mg: { mag: 1, reserve: 0 }, launcher: { mag: 0, reserve: 0 } } }; s.saveProgress(at);
    const got = new SaveStore(mem).data.current!; expect(got).toMatchObject({ checkpoint: 4, health: 71, weapon: 'launcher' }); expect(got.ammo).toMatchObject(at.ammo);
  });
  it('takes whoever stopped on the proving ground to the start of the mission after it', () => {
    const mem = new MemoryStorage(), s = new SaveStore(mem); s.saveProgress({ ...progress, missionId: 'proving-ground', checkpoint: 7 }); s.data.completed = ['longshot', 'proving-ground']; s.data.unlocked = ['dead-drop', 'proving-ground']; s.saveSettings(s.data.settings);
    const { current, completed, unlocked } = new SaveStore(mem).data; expect(current).toMatchObject({ missionId: 'breakwater', checkpoint: 0, health: 62, stims: 1 });
    expect(completed).toEqual(['longshot']); expect(unlocked).toEqual(['dead-drop', 'breakwater']);
  });

  it('gives a phone its own picture unless somebody chose one', () => {
    const old = (settings: object) => { const mem = new MemoryStorage(); mem.data.set(SAVE_KEY, JSON.stringify({ version: 1, settings })); return new SaveStore(mem, PHONE_SETTINGS).data.settings; };
    expect(new SaveStore(new MemoryStorage(), PHONE_SETTINGS).data.settings).toEqual(PHONE_SETTINGS);
    expect(old({ fov: 78, quality: 'high' })).toMatchObject({ fov: PHONE_SETTINGS.fov, quality: PHONE_SETTINGS.quality });
    expect(old({ fov: 85, quality: 'low' })).toMatchObject({ fov: 85, quality: 'low' });
  });

  it('keeps what was chosen for the thumbs', () => {
    const mem = new MemoryStorage(), s = new SaveStore(mem, PHONE_SETTINGS); s.saveSettings({ ...s.data.settings, touchSpeed: 1.6, buttons: 1.2, aimHelp: false, autoFire: true, quality: 'high', fov: 78 });
    expect(new SaveStore(mem, PHONE_SETTINGS).data.settings).toMatchObject({ touchSpeed: 1.6, buttons: 1.2, aimHelp: false, autoFire: true, quality: 'high', fov: 78 });
  });
});
