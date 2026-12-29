import { describe, expect, it } from 'vitest';
import { TIDE, Tide, dry, type TidePlan } from '../src/maps/tide';
import { CollisionWorld } from '../src/world/Collision';

const DT = 1 / 60;
const watch = (secs: number, plan: TidePlan, random = Math.random, dt = DT) => {
  const s = new Tide(random), log: { phase: string; at: number }[] = []; s.set(plan);
  for (let t = 0; t < secs; t += dt) { const said = s.update(dt); if (said) log.push({ phase: said, at: t }); } return { s, log };
};

describe('when the wave comes', () => {
  it('goes round: calm, a siren, a wave, calm', () => { expect(watch(140, 'steady').log.slice(0, 5).map((l) => l.phase)).toEqual(['soon', 'wave', 'calm', 'soon', 'wave']); });
  it('always warns a full four seconds ahead', () => {
    for (const plan of ['steady', 'quick'] as const) { const { log } = watch(600, plan); expect(log.length).toBeGreaterThan(20); log.forEach((l, i) => { if (l.phase === 'wave') { expect(log[i - 1].phase).toBe('soon'); expect(l.at - log[i - 1].at).toBeCloseTo(TIDE.warn, 1); } }); }
  });
  it('never starts a mission or a checkpoint with a wave', () => { for (const plan of ['steady', 'quick'] as const) for (const r of [0, 0.5, 0.999]) expect(watch(80, plan, () => r).log[0].at).toBeGreaterThan(6); });
  it('comes about every thirty seconds, and nearly twice as often on the walkway', () => {
    const every = (plan: TidePlan) => { const at = watch(1200, plan, () => 0.5).log.filter((l) => l.phase === 'soon').map((l) => l.at); return (at.at(-1)! - at[0]) / (at.length - 1); };
    expect(every('steady')).toBeGreaterThan(27); expect(every('steady')).toBeLessThan(33); expect(every('quick')).toBeGreaterThan(15); expect(every('quick')).toBeLessThan(19);
  });
  it('stays away when the gate is shut, but a wave on its way still goes over', () => {
    expect(watch(300, 'off').log).toEqual([]);
    const s = new Tide(() => 0.5); s.set('steady'); while (s.front === null) s.update(DT); s.set('off'); expect(s.front).not.toBeNull(); for (let t = 0; t < 8; t += DT) s.update(DT); expect(s.front).toBeNull(); expect(s.left).toBe(Infinity);
  });
  it('takes back a warning when the gate shuts in time', () => { const s = new Tide(() => 0.5); s.set('steady'); while (s.phase !== 'soon') s.update(DT); s.set('off'); for (let t = 0; t < 10; t += DT) expect(s.update(DT)).not.toBe('wave'); });
  it('can be called, with the same warning', () => { const s = new Tide(() => 0.5); s.set('off'); s.call(); expect(s.phase).toBe('soon'); expect(s.left).toBe(TIDE.warn); let t = 0; while (s.phase !== 'wave') { s.update(DT); t += DT; } expect(t).toBeCloseTo(TIDE.warn, 1); });
  it('does not begin a second wave while one is on its way', () => { const s = new Tide(() => 0.5); s.set('steady'); while (s.front === null) s.update(DT); const at = s.front; s.call(); expect(s.phase).toBe('wave'); expect(s.front).toBe(at); });
});

describe('whom it reaches', () => {
  const meet = (fps: number, walk: number, x0: number) => {
    const s = new Tide(() => 0.5), who = {}; let x = x0, n = 0; s.call();
    for (let t = 0; t < 14; t += 1 / fps) { s.update(1 / fps); x = Math.max(-19.5, Math.min(19.5, x + walk / fps)); if (s.passes(who, x)) n++; } return n;
  };
  it('reaches everybody once, however many frames there are and whichever way they run', () => { for (const fps of [8, 10, 30, 60, 144, 240]) for (const walk of [-7, -2, 0, 2, 7]) for (const x of [-19, -8, 0, 6, 19]) expect(meet(fps, walk, x), `${fps} fps, ${walk} m/s, from ${x}`).toBe(1); });
  it('reaches them again the next time', () => { const s = new Tide(() => 0.5), who = {}; let n = 0; s.set('steady'); for (let t = 0; t < 100; t += DT) { s.update(DT); if (s.passes(who, 0)) n++; } expect(n).toBe(3); });
  it('leaves alone who turns up well behind it', () => { const s = new Tide(() => 0.5); s.call(); while ((s.front ?? -99) < 10) s.update(DT); expect(s.passes({}, -10)).toBe(false); });
  it('comes late to who stands further east', () => { const at = (x: number) => { const s = new Tide(() => 0.5), who = {}; let t = 0; s.call(); while (!s.passes(who, x)) { s.update(DT); t += DT; } return t; }; expect(at(15) - at(-15)).toBeCloseTo(30 / TIDE.speed, 1); });
});

describe('where one is safe', () => {
  const world = () => { const w = new CollisionWorld(); w.add(0, 0, 0, 0.5, 2.2, 3); w.add(0, 0, 20, 0.6, 1, 3); return w; }, at = (x: number, z: number, y = 0) => ({ x, y, z });
  it('behind a wall on the side of the sea, and not in front of it', () => { const w = world(); expect(dry(w, at(1, 0), 0)).toBe(true); expect(dry(w, at(-1, 0), 0)).toBe(false); });
  it('only close to it and not past its end', () => { const w = world(); expect(dry(w, at(1.9, 0), 0)).toBe(true); expect(dry(w, at(5, 0), 0)).toBe(false); expect(dry(w, at(1, 2.2), 0)).toBe(false); });
  it('behind something low only for who ducks', () => { const w = world(); expect(dry(w, at(1, 20), 0)).toBe(false); expect(dry(w, at(1, 20), 1)).toBe(true); });
  it('above the water', () => { const w = world(); expect(dry(w, at(5, 40, TIDE.high + 0.01), 0)).toBe(true); expect(dry(w, at(5, 40, 0.4), 0)).toBe(false); });
  it('not behind something that lets everything through', () => { const w = new CollisionWorld(); w.add(0, 0, 0, 0.5, 9, 60, { bulletproof: false }); expect(dry(w, at(1, 0), 0)).toBe(false); });
});
