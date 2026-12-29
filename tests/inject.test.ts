import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { INJECT, injectPose } from '../src/entities/inject';
import { Player, STILL } from '../src/entities/Player';
import { CollisionWorld } from '../src/world/Collision';

vi.mock('../src/entities/weapons', async (real) => ({ ...(await real<object>()), weaponModel: () => ({ root: new THREE.Group(), mag: new THREE.Group(), slide: new THREE.Group(), hand: new THREE.Group(), muzzle: new THREE.Vector3(), sight: 0 }) }));

function rig(health = 30, mag = 32) {
  const keys = new Set<string>(), fresh = new Set<string>(), shots: number[] = [], heard: string[] = [], input = { lookX: 0, lookY: 0, moveX: 0, moveY: 0, wheel: 0, touch: false, auto: false, is: (a: string) => keys.has(a), hit: (a: string) => fresh.has(a) };
  const p = new Player({} as never, { fire: () => shots.push(me.t), step() {}, sound: (n) => heard.push(String(n)) });
  const me = { t: 0, p, shots, heard, press(a: string) { keys.add(a); fresh.add(a); }, release: (a: string) => keys.delete(a), run(secs: number, dt = 1 / 60) { for (const end = me.t + secs; me.t < end - 1e-9;) { p.update(dt, input as never, new CollisionWorld(), { sensitivity: 1, touchSpeed: 1, shake: 1 } as never, STILL); me.t += dt; fresh.clear(); } } };
  p.load({ health, stims: 2, weapon: 'smg', ammo: { smg: { mag, reserve: 200 }, rifle: { mag: 24, reserve: 90 } } }); p.hurt(0); me.run(0.3); return me;
}

describe('a med stim', () => {
  it('takes half a second to seven tenths, and starts and ends with the hand on the grip', () => {
    expect(INJECT.secs).toBeGreaterThanOrEqual(0.5); expect(INJECT.secs).toBeLessThanOrEqual(0.7);
    for (const [k, end] of [[0, 'from'], [1, 'to']] as const) { const q = injectPose(k); expect([q[end], q.t, q.down, q.up, q.held, q.shown]).toEqual(['grip', k, 0, 0, 0, false]); }
  });
  it('moves without a jump, and shows the injector only out of the pocket and in a closed hand', () => {
    let was = injectPose(0);
    for (let k = 0.002; k <= 1; k += 0.002) {
      const q = injectPose(k); expect(Math.abs(q.down - was.down)).toBeLessThan(0.03); expect(Math.abs(q.up - was.up)).toBeLessThan(0.03); expect(Math.abs(q.held - was.held)).toBeLessThan(0.05); expect(Math.abs(q.left - was.left)).toBeLessThan(0.05);
      if (q.from === was.from && q.to === was.to) expect(Math.abs(q.t - was.t)).toBeLessThan(0.14); else expect(was.t).toBeGreaterThan(0.9);
      if (q.shown) expect(q.held).toBeGreaterThan(0.9); if (q.shown !== was.shown && q.shown) expect(q.from).toBe('pocket'); was = q;
    }
  });
  it('puts the gun away before a hand comes up, and brings it back after both have gone', () => {
    const all = Array.from({ length: 501 }, (_, i) => ({ k: i / 500, ...injectPose(i / 500) }));
    for (const q of all) if (q.up > 0.15 || q.shown) expect(q.down).toBeGreaterThan(0.8);
    const hands = all.filter((q) => q.up > 0.98), away = all.filter((q) => q.down > 0.98); expect(hands[0].k).toBeLessThan(INJECT.at); expect(hands.at(-1)!.k).toBeGreaterThan(INJECT.at + 0.07); expect(away.at(-1)!.k - away[0].k).toBeGreaterThan(0.45);
  });
  it('heals when the needle is in, not when the key goes down, and once', () => {
    const r = rig(); r.press('stim'); r.run(INJECT.secs * INJECT.at - 0.04); expect([r.p.health, r.p.stims]).toEqual([30, 1]);
    r.run(0.08); expect(r.p.health).toBe(85); r.run(1); expect([r.p.health, r.p.stims]).toEqual([85, 1]); expect(r.heard.filter((n) => n === 'stim')).toHaveLength(1);
  });
  it('is worth the same at every frame rate', () => { for (const dt of [1 / 30, 1 / 60, 1 / 144, 1 / 240]) { const r = rig(); r.press('stim'); r.run(1, dt); expect(r.p.health).toBe(85); } });
  it('keeps the gun from firing until the hand is back, and no longer', () => {
    const r = rig(), at = r.t; r.press('stim'); r.press('fire'); r.run(1); expect(r.shots[0] - at).toBeGreaterThan(INJECT.secs - 0.02); expect(r.shots[0] - at).toBeLessThan(INJECT.secs + 0.05);
  });
  it('loses nothing to a save halfway', () => { const r = rig(); r.press('stim'); r.run(0.1); expect(r.p.save()).toMatchObject({ health: 85, stims: 1 }); });
  it('goes before a reload, which starts again by itself', () => {
    const r = rig(30, 5); r.press('reload'); r.run(0.4); expect(r.p.reloadLeft).toBeGreaterThan(0); r.press('stim'); r.run(0.1); expect(r.p.reloadLeft).toBe(0); r.run(INJECT.secs); expect(r.p.reloadLeft).toBeGreaterThan(0); r.run(3); expect(r.p.ammo.smg!.mag).toBe(32);
  });
  it('waits for a gun that is being drawn, and holds back a change of guns', () => {
    const r = rig(); r.press('weapon1'); r.run(0.02); r.p.select('rifle'); r.run(0.02); r.press('stim'); r.run(1.2); expect([r.p.health, r.p.weapon]).toEqual([85, 'rifle']);
    const q = rig(); q.press('stim'); q.run(0.1); q.p.select('rifle'); q.run(0.2); expect(q.p.weapon).toBe('smg'); q.run(1); expect(q.p.weapon).toBe('rifle');
  });
  it('uses one stim, however often the key is hit meanwhile', () => { const r = rig(); for (let i = 0; i < 8; i++) { r.press('stim'); r.run(0.05); } r.run(1); expect([r.p.health, r.p.stims]).toEqual([85, 1]); });
  it('is not wasted on somebody who is well, or dead', () => { const r = rig(100); r.press('stim'); r.run(1); expect(r.p.stims).toBe(2); const d = rig(); d.p.hurt(999); d.press('stim'); d.run(1); expect([d.p.stims, d.p.health]).toEqual([2, 0]); const e = rig(); e.press('stim'); e.run(0.1); e.p.hurt(999); e.run(1); expect(e.p.health).toBe(0); });
});
