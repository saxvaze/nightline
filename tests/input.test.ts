import { describe, expect, it } from 'vitest';
import { actionOf } from '../src/core/Input';
import { SAVE_KEY, SaveStore } from '../src/core/Save';

describe('the space bar', () => {
  it('jumps, unless the player wants it to shoot', () => { expect(actionOf('Space', false)).toBe('jump'); expect(actionOf('Space', true)).toBe('fire'); });
  it('leaves a key to jump with either way', () => { for (const on of [false, true]) expect(actionOf('KeyV', on)).toBe('jump'); });
  it('changes no other key', () => { for (const k of ['KeyW', 'ShiftLeft', 'KeyC', 'KeyR', 'Digit2']) expect(actionOf(k, true)).toBe(actionOf(k, false)); });
  it('is remembered, and off in a save from before', () => {
    const data = new Map<string, string>(), mem = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } }, s = new SaveStore(mem);
    s.saveSettings({ ...s.data.settings, spaceFires: true }); expect(new SaveStore(mem).data.settings.spaceFires).toBe(true);
    const old = JSON.parse(data.get(SAVE_KEY)!); delete old.settings.spaceFires; data.set(SAVE_KEY, JSON.stringify(old)); expect(new SaveStore(mem).data.settings.spaceFires).toBe(false);
  });
});
