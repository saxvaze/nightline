import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { INJECT } from '../src/entities/inject';
import { Player, STILL } from '../src/entities/Player';
import type { WeaponId } from '../src/core/Save';
import { HEAVY_ORDER, SEA_ORDER, WEAPONS, WEAPON_ORDER, WOOD_ORDER } from '../src/entities/weapons';
import { CollisionWorld } from '../src/world/Collision';

// Nothing here depends on what the guns look like
vi.mock('../src/entities/weapons', async (real) => ({ ...(await real<object>()), weaponModel: () => ({ root: new THREE.Group(), mag: new THREE.Group(), slide: new THREE.Group(), hand: new THREE.Group(), muzzle: new THREE.Vector3(), sight: 0.1, counter: { show() {} } }) }));

const settings = { sensitivity: 1, touchSpeed: 1, invertY: false, shake: 1, fov: 78, buttons: 1, showShots: true };
function rig(weapon: WeaponId, dt = 1 / 60) {
  const keys: Record<string, boolean> = {}, fresh = new Set<string>(), shots: number[] = [], input = { lookX: 0, lookY: 0, moveX: 0, moveY: 0, wheel: 0, touch: false, auto: false, is: (a: string) => !!keys[a], hit: (a: string) => fresh.has(a) }, world = new CollisionWorld();
  const me = { t: 0, shots, p: null as unknown as Player, press: (a: string) => { keys[a] = true; fresh.add(a); }, release: (a: string) => { keys[a] = false; }, run(secs: number) { for (const end = me.t + secs - 1e-9; me.t < end;) { me.t += dt; me.p.update(dt, input as never, world, settings as never, STILL); fresh.clear(); } } };
  me.p = new Player({} as never, { fire: () => shots.push(me.t), step() {}, sound() {} }, HEAVY_ORDER);
  me.p.load({ health: 100, stims: 1, weapon, ammo: { mg: { mag: 1, reserve: 0 }, launcher: { mag: 1, reserve: 0 } } }); me.run(1); return me;
}
/** Metres a second after two seconds of running forward with the sprint key down. */
const pace = (w: WeaponId) => { const r = rig(w); r.press('forward'); r.press('sprint'); r.run(2); return r.p.speed; };

describe('the two heavy weapons', () => {
  it('keeps its barrels turning through a med stim, so that costs the time of the stim and no more', () => {
    const r = rig('mg'); r.p.hurt(70); r.press('fire'); r.run(1.5); const n = r.shots.length, at = r.t; expect(n).toBeGreaterThan(0); r.press('stim'); r.run(1); const next = r.shots.find((t) => t > at + 0.05)!; expect(next - at).toBeGreaterThan(INJECT.secs - 0.05); expect(next - at).toBeLessThan(INJECT.secs + 0.05);
  });
  it('are in no bag for now: they are kept for a later mission', () => { for (const order of [WEAPON_ORDER, SEA_ORDER, WOOD_ORDER]) expect(order.some((w) => HEAVY_ORDER.includes(w))).toBe(false); });

  it('the Cicada spins up, then fires twenty a second for as long as the trigger is held', () => {
    const r = rig('mg'), from = r.t; r.press('fire'); r.run(6);
    expect(r.shots[0] - from).toBeGreaterThan(0.2); expect(r.shots[0] - from).toBeLessThan(0.45);
    expect((r.shots.length - 1) / (r.shots.at(-1)! - r.shots[0])).toBeCloseTo(20, 0); expect(r.shots.length).toBeGreaterThan(105);
  });
  it('fires as fast at every frame rate', () => { for (const f of [30, 90, 144]) { const r = rig('mg', 1 / f); r.press('fire'); r.run(4); expect((r.shots.length - 1) / (r.shots.at(-1)! - r.shots[0]), `${f} a second`).toBeCloseTo(20, 0); } });
  it('no other gun does more in a second than the Cicada', () => { const rate = (w: WeaponId) => (WEAPONS[w].damage * WEAPONS[w].pellets) / WEAPONS[w].gap; for (const w of WEAPON_ORDER) expect(rate('mg')).toBeGreaterThan(rate(w) * 1.5); });

  it('the Bonsho fires one, takes over two seconds to load the next, and never runs out', () => {
    const r = rig('launcher'); for (let i = 0; i < 5; i++) { r.press('fire'); r.run(0.1); r.release('fire'); r.run(3.4); } expect(r.shots).toHaveLength(5);
    const q = rig('launcher'); for (let i = 0; i < 20; i++) { q.press('fire'); q.run(0.05); q.release('fire'); q.run(0.05); } expect(q.shots).toHaveLength(1);
  });
  it('it is a burden: nobody sprints with it, and it is slower to carry than the Cicada', () => {
    const slow = pace('launcher'), mid = pace('mg'); expect(slow).toBeLessThan(2.6); expect(mid).toBeGreaterThan(slow * 1.6); expect(mid).toBeLessThan(6.2);
  });
  it('its aim wanders, the Cicada stays where it is pointed', () => {
    const drift = (w: WeaponId) => { const r = rig(w); let far = 0; for (let i = 0; i < 240; i++) { r.run(1 / 60); far = Math.max(far, Math.hypot(r.p.wander.x, r.p.wander.y)); } return far; };
    expect(drift('launcher')).toBeGreaterThan(0.006); expect(drift('mg')).toBe(0);
  });
  it('its kick throws the player back', () => { const r = rig('launcher'), z = r.p.pos.z; r.press('fire'); r.run(0.5); expect(r.p.pos.z - z).toBeGreaterThan(0.15); expect(r.p.pos.z - z).toBeLessThan(0.8); });
});
