import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { WeaponId } from '../src/core/Save';
import { SaveStore } from '../src/core/Save';
import { Player, STILL } from '../src/entities/Player';
import { RELOADS, reloadPose } from '../src/entities/reload';
import { HEAVY_ORDER, SEA_ORDER, WEAPONS, WEAPON_ORDER, met } from '../src/entities/weapons';
import { CollisionWorld } from '../src/world/Collision';

vi.mock('../src/entities/weapons', async (real) => ({ ...(await real<object>()), weaponModel: () => ({ root: new THREE.Group(), mag: new THREE.Group(), slide: new THREE.Group(), hand: new THREE.Group(), muzzle: new THREE.Vector3(), sight: 0.1, counter: { show() {} } }) }));

const GUARD = 82, settings = { sensitivity: 1, touchSpeed: 1, invertY: false, shake: 1, fov: 78, buttons: 1, showShots: true };
function rig(weapon: WeaponId, dt = 1 / 60) {
  const keys: Record<string, boolean> = {}, fresh = new Set<string>(), shots: number[] = [], input = { lookX: 0, lookY: 0, moveX: 0, moveY: 0, wheel: 0, touch: false, auto: false, is: (a: string) => !!keys[a], hit: (a: string) => fresh.has(a) }, world = new CollisionWorld();
  const me = { t: 0, shots, p: null as unknown as Player, press: (a: string) => { keys[a] = true; fresh.add(a); }, release: (a: string) => { keys[a] = false; }, run(secs: number) { for (const end = me.t + secs - 1e-9; me.t < end;) { me.t += dt; me.p.update(dt, input as never, world, settings as never, STILL); fresh.clear(); } } };
  me.p = new Player({} as never, { fire: () => shots.push(me.t), step() {}, sound() {} }, SEA_ORDER);
  me.p.load({ health: 100, stims: 1, weapon, ammo: { pistol: { mag: 12, reserve: 0 }, undertow: { mag: 8, reserve: 40 }, monsoon: { mag: 150, reserve: 300 } } }); me.run(1); return me;
}

describe('the two guns of the barrier', () => {
  const { undertow, monsoon, rifle, mg } = WEAPONS;
  it('exist only there', () => { expect(SEA_ORDER).toEqual(['pistol', 'undertow', 'monsoon']); for (const id of ['undertow', 'monsoon'] as const) { expect(WEAPON_ORDER).not.toContain(id); expect(HEAVY_ORDER).not.toContain(id); } });

  it('the Undertow puts a guard down with one shot to the body, sixty metres away', () => { expect(undertow.damage * 0.9).toBeGreaterThan(GUARD); expect(undertow.mag).toBe(8); expect(undertow.gap).toBeGreaterThan(rifle.gap * 3); expect(undertow.zoom).toBeLessThan(monsoon.zoom); });
  it('its shot goes on into the one behind, but no further', () => {
    const three = [{ dist: 9, id: 'c' }, { dist: 4, id: 'a' }, { dist: 6, id: 'b' }];
    expect(met(three, undertow).map((h) => h.id)).toEqual(['a', 'b']); expect(met(three, rifle).map((h) => h.id)).toEqual(['a']); expect(met([], undertow)).toEqual([]);
  });
  it('it fires once a press, however fast somebody clicks', () => { const r = rig('undertow'); for (let i = 0; i < 40; i++) { r.press('fire'); r.run(1 / 60); r.release('fire'); r.run(1 / 60); } expect(r.shots.length).toBeGreaterThan(2); expect(r.shots.length).toBeLessThan(5); });

  it('the Monsoon fires its whole belt and then has to be loaded', () => {
    const r = rig('monsoon'); r.press('fire'); r.run(150 / 12 + 0.5); expect(r.shots).toHaveLength(150); r.release('fire');
    r.run(3.5); expect(r.p.ammo.monsoon!.mag).toBe(0); r.run(1); expect(r.p.ammo.monsoon).toEqual({ mag: 150, reserve: 150 });
  });
  it('it fires as fast at every frame rate', () => { for (const f of [30, 90, 144]) { const r = rig('monsoon', 1 / f); r.press('fire'); r.run(4); expect((r.shots.length - 1) / (r.shots.at(-1)! - r.shots[0]), `${f} a second`).toBeCloseTo(12, 0); } });
  it('crouching steadies it by more than half', () => { const r = rig('monsoon'), up = r.p.spread; r.press('crouch'); r.run(1); expect(r.p.spread).toBeLessThan(up * 0.5); });
  it('is a burden to carry, and hits harder than the Cicada but less often', () => { const pace = (w: WeaponId) => { const r = rig(w); r.press('forward'); r.press('sprint'); r.run(2); return r.p.speed; }; expect(pace('monsoon')).toBeLessThan(pace('undertow') * 0.85); expect(monsoon.damage).toBeGreaterThan(mg.damage); expect(monsoon.gap).toBeGreaterThan(mg.gap); });

  it('a checkpoint keeps all 150 rounds', () => {
    const at = { missionId: 'breakwater', checkpoint: 6, health: 100, stims: 2, weapon: 'monsoon', ammo: { monsoon: { mag: 150, reserve: 300 }, undertow: { mag: 8, reserve: 40 } } };
    const back = new SaveStore({ getItem: () => JSON.stringify({ version: 2, current: at }), setItem() {} }).data; expect(back.current!.weapon).toBe('monsoon'); expect(back.current!.ammo.monsoon).toEqual({ mag: 150, reserve: 300 });
  });
  it('the lid of the Monsoon is open while the belt goes in, and shut when it is done', () => {
    expect(reloadPose('monsoon', 0).cover).toBe(0); expect(reloadPose('monsoon', 0.5).cover).toBeGreaterThan(0.8); expect(reloadPose('monsoon', 1).cover).toBe(0); expect(reloadPose('monsoon', 0.5).bare).toBe(true); expect(reloadPose('monsoon', 0.9).bare).toBe(false);
    for (const id of WEAPON_ORDER) { expect(reloadPose(id, 0.5).cover).toBe(0); expect(reloadPose(id, 0.5).bare).toBe(false); } expect(RELOADS.monsoon.sounds.length).toBeGreaterThan(3);
  });
});
