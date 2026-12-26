import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SAVE_KEY, SaveStore, type Progress } from '../src/core/Save';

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
});
