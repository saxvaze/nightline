import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CHASE, Chase, type Hunt } from '../src/entities/chase';
import { Player, STILL } from '../src/entities/Player';
import { BOOST, type BoostKind } from '../src/world/boost';
import { CollisionWorld } from '../src/world/Collision';
import { FRAME, glide, nextBeat, rise, settled } from '../src/world/motion';
import { damp } from '../src/world/random';

// The guns are drawn on canvases, which are not here. Nothing about how the player moves depends on what they look like.
vi.mock('../src/entities/weapons', async (real) => ({ ...(await real<object>()), weaponModel: () => ({ root: new THREE.Group(), mag: new THREE.Group(), slide: new THREE.Group(), hand: new THREE.Group(), muzzle: new THREE.Vector3(), sight: 0 }) }));

type Keys = Record<string, boolean>;
/** A player on an empty field, or in `world`, driven by keys at whatever rate `next` gives. */
function rig(next: () => number, world = new CollisionWorld()) {
  const keys: Keys = {}, fresh = new Set<string>(), shots: number[] = [], input = { lookX: 0, lookY: 0, moveX: 0, moveY: 0, wheel: 0, touch: false, auto: false, is: (a: string) => !!keys[a], hit: (a: string) => fresh.has(a) };
  const me = { t: 0, shots, p: null as unknown as Player, press: (a: string) => { keys[a] = true; fresh.add(a); }, release: (a: string) => { keys[a] = false; }, step(dt = next()) { me.t += dt; me.p.update(dt, input as never, world, { sensitivity: 1, touchSpeed: 1, shake: 1 } as never, STILL); fresh.clear(); }, run(secs: number) { const end = me.t + secs; while (me.t < end - 1e-9) me.step(Math.min(next(), end - me.t)); } };
  me.p = new Player({} as never, { fire: () => shots.push(me.t), step() {}, sound() {} });
  me.p.load({ health: 100, stims: 1, weapon: 'smg', ammo: { smg: { mag: 32, reserve: 200 }, rifle: { mag: 24, reserve: 90 } } }); me.run(0.1); return me;
}

/** Everything about moving and shooting that a player gets used to. */
function feel(next: () => number) {
  const out: Record<string, number> = {};
  { const r = rig(next); let top = 0; r.press('jump'); while (r.t < 0.7) { r.step(Math.min(next(), 0.004)); r.release('jump'); top = Math.max(top, r.p.pos.y); } out.peakSeenOften = top; }
  { const r = rig(next); r.press('jump'); r.run(0.3); out.jump = r.p.pos.y; }
  { const r = rig(next); r.press('forward'); r.press('sprint'); r.run(0.2); out.pickUp = r.p.speed; out.pickUpWay = -r.p.pos.z; r.run(1.8); out.top = r.p.speed; const z = r.p.pos.z; r.release('forward'); r.release('sprint'); r.run(2); out.stop = z - r.p.pos.z; }
  { const r = rig(next); r.press('crouch'); r.run(0.15); out.duck = r.p.crouch; r.release('crouch'); r.run(0.15); out.stand = r.p.crouch; }
  { const r = rig(next); r.press('fire'); r.step(); r.release('fire'); r.run(0.08 - (r.t - r.shots[0])); const p = r.p as unknown as { recoil: number; kickBack: number }; out.recoil = p.recoil; out.kick = p.kickBack; }
  for (const gun of ['smg', 'rifle'] as const) { const r = rig(next); r.p.weapon = gun; r.press('fire'); while (r.shots.length < 23) r.step(); out[gun] = 22 / (r.shots[22] - r.shots[0]); }
  for (const kind of ['leap', 'dash', 'vault'] as BoostKind[]) {
    const r = rig(next); r.press('forward'); r.p.vel.set(0, 0, -7); r.p.launch({ x: 0, y: 0, z: 0, kind, ...(kind === 'vault' ? { to: { x: 0, y: 0, z: -20 } } : {}) }); r.run(BOOST[kind].up / 15.5); out[`${kind}High`] = r.p.pos.y; out[`${kind}Way`] = -r.p.pos.z; r.run(2); out[`${kind}End`] = -r.p.pos.z;
  }
  return out;
}

/** Frames of any length between a sixth and three times the usual one, always the same ones. */
const uneven = () => { let s = 7; return () => { s = (s * 16807) % 2147483647; const u = s / 2147483647; return u < 0.12 ? 0.045 : 0.003 + u * 0.02; }; };

describe('the same game at every frame rate', () => {
  const want = feel(() => FRAME), rates: [string, () => () => number][] = [...[30, 90, 120, 144, 240].map((f) => [`${f} a second`, () => () => 1 / f] as [string, () => () => number]), ['uneven frames', uneven]];
  for (const [name, next] of rates) it(`moves, jumps, flies and fires at ${name} as it does at 60`, () => {
    const got = feel(next()), off = Object.keys(want).filter((k) => Math.abs(got[k] / want[k] - 1) > (k === 'smg' || k === 'rifle' ? 0.02 : 0.01)).map((k) => `${k}: ${got[k].toFixed(3)} instead of ${want[k].toFixed(3)}`);
    expect(off).toEqual([]);
  });

  it('has not changed at 60: these are the numbers it was tuned with', () => {
    let v = 0, x = 0, y = 0, vy = 5.3; for (let i = 0; i < 20; i++) { v = damp(v, 7.1, 12, FRAME); x += v * FRAME; vy -= 15.5 * FRAME; y += vy * FRAME; }
    expect(glide(0, 7.1, 12, 20 * FRAME)).toBeCloseTo(x, 9); expect(rise(5.3, 15.5, 20 * FRAME)).toBeCloseTo(y, 9);
    expect(settled(15, FRAME)).toBe(1); expect(glide(3, 9, 0, 0.5)).toBe(1.5); expect(want.top).toBeCloseTo(7.1, 3); expect(want.smg).toBeCloseTo(12, 3); expect(want.rifle).toBeCloseTo(60 / 7, 3);
  });

  it('a head against a ceiling comes down at once, and does not hang there', () => {
    const under = (dt: number) => { const w = new CollisionWorld(); w.add(0, 2.1, 0, 6, 0.3, 6); const r = rig(() => dt, w); r.press('jump'); r.step(); r.release('jump'); let top = 0, t = 0; while (!r.p.grounded && t < 2) { r.step(); t += dt; top = Math.max(top, r.p.pos.y); } return { top, t }; };
    // Up 0.32 m takes 0.07 s, and down again 0.2 s
    for (const f of [30, 60, 144, 240]) { const { top, t } = under(1 / f); expect(top).toBeCloseTo(0.32, 2); expect(t, `${f} a second`).toBeLessThan(0.27 + 2 / f); }
  });

  it('carries what is left of a frame over to the next beat, but not a long wait', () => { expect(nextBeat(-0.004, 0.1, 0.016)).toBeCloseTo(0.096); expect(nextBeat(-3, 0.1, 0.016)).toBe(0.1); });

  it('a runner jumps as far and strikes as often', () => {
    // Seen from the runner: how far it comes in one lunge, at somebody who walks away from it
    const map = { nav: { isFree: () => true, find: (_x: number, _z: number, x: number, z: number) => [{ x, z }] }, collision: { clear: () => true, onGround: () => true } } as unknown as Hunt['map'];
    const lunge = (dt: number) => {
      const c = new Chase(), pos = { x: 0, y: 0, z: -2.6 }, at = { x: 0, y: 0, z: 0 }, vel = { x: 0, z: 0 }; let from: number | null = null, clock = 0, up = 0; (c as unknown as { left: number }).left = 0;
      for (let i = 0; i < 3 / dt; i++) {
        const o = c.update(dt, { map, easy: false, pos, yaw: Math.PI, sees: true, target: { pos: at, eye: { x: 0, y: 1.6, z: at.z }, yaw: 0 }, mayStrike: () => true }); if (o.said === 'raise') up = clock; clock += dt;
        if (c.phase === 'lunge' && from === null) from = pos.z; const way = glide(vel.z, o.z, o.grip, dt); vel.z = damp(vel.z, o.z, o.grip, dt); pos.z += way;
        if (o.said === 'cut' || o.said === 'miss') return { way: pos.z - from!, after: clock - up };
      }
      return { way: NaN, after: NaN };
    };
    const base = lunge(FRAME); for (const f of [30, 90, 144, 240]) { const l = lunge(1 / f); expect(Math.abs(l.way - base.way), `${f}: ${l.way} instead of ${base.way}`).toBeLessThan(0.12); expect(Math.abs(l.after - base.after)).toBeLessThan(0.055); }
    expect(base.after).toBeGreaterThan(CHASE.raise);
  });
});
