import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../src/entities/weapons';
import { RELOADS } from '../src/entities/reload';
import { CLIPS, clipsOf, type Clip } from '../src/sounds/reload';

const recorded = ['pistol', 'smg', 'shotgun', 'rifle', 'undertow', 'monsoon', 'raijin'] as const;
/** The moments when a part goes home, as shares of the reload: the magazine, the slide falling shut, each shell, the box. */
const HOME: Record<(typeof recorded)[number], [Clip, number][]> = {
  pistol: [['pistol-in', 0.55], ['pistol-slide', 0.825]],
  smg: [['smg-in', 0.56], ['smg-bolt', 0.825]],
  rifle: [['rifle-in', 0.53], ['rifle-bolt', 0.81]],
  undertow: [['rifle-in', 0.53], ['rifle-bolt', 0.81]],
  raijin: [['raijin-in', 0.53], ['raijin-bolt', 0.81]],
  shotgun: [['shotgun-shell', 0.27], ['shotgun-shell', 0.43], ['shotgun-shell', 0.59], ['shotgun-pump', 0.87]],
  monsoon: [['monsoon-on', 0.548], ['monsoon-shut', 0.745], ['monsoon-bolt', 0.9]],
};

describe('the sound of a reload', () => {
  it('has a recording for every clip, and none that nobody plays', () => {
    expect(Object.keys(import.meta.glob('../src/sounds/*.mp3')).map((f) => f.slice(14, -4)).sort()).toEqual(Object.keys(CLIPS).sort());
    expect(new Set(recorded.flatMap((id) => clipsOf(id)))).toEqual(new Set(Object.keys(CLIPS)));
  });
  it.each(recorded)('%s: every movement is a recording, heard to its end before the gun can fire again', (id) => {
    for (const [at, name] of RELOADS[id].sounds) { const clip = CLIPS[name as Clip]; expect(clip, name).toBeDefined(); expect(at * WEAPONS[id].reload + clip.hit / (WEAPONS[id].slow ?? 1)).toBeLessThan(WEAPONS[id].reload); }
  });
  it.each(recorded)('%s: the loudest click falls when the part goes home', (id) => {
    const { reload, slow = 1 } = WEAPONS[id], heard = RELOADS[id].sounds.map(([at, name]) => [name, at * reload + CLIPS[name as Clip].hit / slow] as const);
    for (const [clip, at] of HOME[id]) expect(Math.min(...heard.filter(([n]) => n === clip).map(([, t]) => Math.abs(t - at * reload))), clip).toBeLessThan(0.04);
  });
  it('leaves the two guns of the range as they were', () => { expect(RELOADS.mg.sounds).toEqual([]); expect(RELOADS.launcher.sounds.map((s) => s[1])).toEqual(['reload0', 'reload1', 'reload2']); });
});
