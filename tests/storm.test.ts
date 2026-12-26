import { describe, expect, it } from 'vitest';
import { STORM, Storm, StormShake, guardView, haze, seesThrough, type StormPlan } from '../src/maps/storm';

const DT = 1 / 60;
/** Runs a storm and writes down when each phase began. */
const watch = (secs: number, plan: StormPlan = 'steady', random = Math.random) => {
  const s = new Storm(random), log: { phase: string; at: number; strength: number }[] = [];
  s.set(plan);
  for (let t = 0; t < secs; t += DT) { const change = s.update(DT); if (change) log.push({ phase: change, at: t, strength: s.strength }); }
  return { s, log };
};
const blow = (o: Partial<{ strength: number; moving: number; brace: number; sheltered: boolean; exposure: number; amount: number }>) => {
  const w = new StormShake(); let push = 0, cam = 0, spread = 0;
  for (let t = 0; t < 8; t += DT) {
    const f = w.update(DT, { strength: 1, moving: 1, brace: 0, sheltered: false, exposure: 1, amount: 1, ...o });
    push = Math.max(push, Math.abs(f.push)); cam = Math.max(cam, Math.abs(f.roll) + Math.abs(f.pitch) + Math.abs(f.yaw) + Math.abs(f.x) + Math.abs(f.y)); spread = Math.max(spread, f.spread);
  }
  return { push, cam, spread };
};

describe('storm timing', () => {
  it('goes round: clear, warning, gust, clear', () => {
    const { log } = watch(120);
    expect(log.slice(0, 4).map((l) => l.phase)).toEqual(['soon', 'gust', 'clear', 'soon']);
  });
  it('always warns a full four seconds ahead', () => {
    const { log } = watch(600);
    log.forEach((l, i) => { if (l.phase === 'gust') expect(l.at - log[i - 1].at).toBeCloseTo(STORM.warn, 1); });
  });
  it('never starts a mission or a checkpoint inside a gust', () => {
    for (const plan of ['steady', 'peak'] as const) for (const r of [0, 0.5, 0.999]) expect(watch(60, plan, () => r).log[0].at).toBeGreaterThan(4);
  });
  it('is calm air until the gust itself, and calm again soon after it', () => {
    const s = new Storm(() => 0.5); s.set('steady');
    let after = 9;
    for (let t = 0; t < 200; t += DT) {
      const change = s.update(DT); after = change === 'clear' ? 0 : after + DT;
      if (s.phase === 'soon') expect(s.strength).toBeLessThan(0.05);
      if (s.phase === 'clear' && after > STORM.fade) expect(s.strength).toBeLessThan(0.05);
    }
  });
  it('gives more storm than calm at its peak, and none when it is over', () => {
    const share = (plan: StormPlan) => { const s = new Storm(() => 0.5); s.set(plan); let n = 0; for (let t = 0; t < 300; t += DT) { s.update(DT); n += Number(s.strength > 0.5); } return n / (300 / DT); };
    expect(share('peak')).toBeGreaterThan(share('steady') * 1.3);
    expect(share('steady')).toBeGreaterThan(0.2);
    expect(share('over')).toBe(0);
  });
  it('lets a gust that is blowing die down when the storm ends', () => {
    const s = new Storm(() => 0); s.set('peak');
    while (s.strength < 0.9) s.update(DT);
    s.set('over');
    expect(s.strength).toBeGreaterThan(0.8);
    for (let t = 0; t < STORM.fade + 0.1; t += DT) s.update(DT);
    expect(s.strength).toBe(0);
  });
});

describe('sight in a gust', () => {
  it('guards see across the map in clear air and only a few metres in a gust', () => {
    expect(guardView(0, 0)).toBeGreaterThan(40);
    expect(guardView(1, 0)).toBeLessThan(9);
  });
  it('crouching makes you harder to find, but only in a gust', () => {
    expect(guardView(1, 1)).toBeLessThan(guardView(1, 0) * 0.7);
    expect(guardView(0, 1)).toBe(guardView(0, 0));
  });
  it('a visor shows from further away than its owner can see you', () => {
    const air = haze(1);
    expect(seesThrough(air, guardView(1, 0) + 3) * 2.6).toBeGreaterThan(0.25); // a visor glows 2.6 times brighter than white
    expect(seesThrough(air, guardView(1, 0) + 3)).toBeLessThan(0.2); // its owner's body does not show
  });
  it('clear air reaches the far end of every fight', () => { expect(seesThrough(haze(0), 60)).toBeGreaterThan(0.85); });
});

describe('wind', () => {
  it('pushes only while it blows', () => { expect(blow({ strength: 0 }).push).toBeLessThan(0.2); expect(blow({}).push).toBeGreaterThan(1.2); });
  it('hardly moves somebody who has dug their feet in', () => { expect(blow({ moving: 0 }).push).toBeLessThan(0.6); expect(blow({ moving: 0, exposure: STORM.ice }).push).toBeLessThan(0.8); });
  it('is never stronger than a walk, even on the open ice', () => { expect(blow({ exposure: STORM.ice }).push).toBeLessThan(3.4); });
  it('crouching cuts it by more than half, and so does cover', () => {
    expect(blow({ brace: 1 }).push).toBeLessThan(blow({}).push / 2);
    expect(blow({ sheltered: true }).push).toBeLessThan(blow({}).push / 2);
    expect(blow({ brace: 1 }).cam).toBeLessThan(blow({}).cam / 2);
  });
  it('0% shake removes all motion, but the wind still costs accuracy', () => {
    const w = blow({ amount: 0 });
    expect(w.cam).toBe(0); expect(w.push).toBe(0); expect(w.spread).toBeGreaterThan(0);
  });
});
