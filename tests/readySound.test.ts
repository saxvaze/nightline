import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Player, STILL } from '../src/entities/Player';
import { WEAPONS } from '../src/entities/weapons';
import { READY, rack, readyOf, readyUrl } from '../src/sounds/ready';
import { CollisionWorld } from '../src/world/Collision';
import type { WeaponId } from '../src/core/Save';

// Nothing here depends on what the guns look like
vi.mock('../src/entities/weapons', async (real) => ({ ...(await real<object>()), weaponModel: () => ({ root: new THREE.Group(), mag: new THREE.Group(), slide: new THREE.Group(), hand: new THREE.Group(), muzzle: new THREE.Vector3(), sight: 0.1, counter: { show() {} }, fold() {}, open() {}, reticle: { material: { uniforms: { uWay: { value: new THREE.Vector2() } } } } }) }));

const all = Object.keys(WEAPONS) as WeaponId[];
/** A player with these guns, and everything heard since. */
function rig(guns: WeaponId[], empty?: WeaponId) {
  const fresh = new Set<string>(), heard: { t: number; name: string; gun: WeaponId }[] = [], input = { lookX: 0, lookY: 0, moveX: 0, moveY: 0, wheel: 0, touch: false, auto: false, is: () => false, hit: (a: string) => fresh.has(a) }, world = new CollisionWorld();
  let t = 0; const p: Player = new Player({} as never, { fire() {}, step() {}, sound: (name: string) => { if (name !== 'land') heard.push({ t, name, gun: p.weapon }); } } as never, guns);
  p.load({ health: 100, stims: 1, weapon: guns[0], ammo: Object.fromEntries(guns.map((g) => [g, { mag: g === empty ? 0 : WEAPONS[g].mag, reserve: 50 }])) });
  const run = (secs: number) => { for (const end = t + secs - 1e-9; t < end; t += 1 / 60) { p.update(1 / 60, input as never, world, { sensitivity: 1, touchSpeed: 1, invertY: false, shake: 1, fov: 78, buttons: 1, showShots: true } as never, STILL); fresh.clear(); } };
  run(1); heard.length = 0; return { p, heard, run };
}

describe('a gun is made ready when it comes out', () => {
  it('has one recording for each gun, and none that nobody plays', () => {
    expect(Object.keys(import.meta.glob('../src/sounds/ready/*.mp3')).map((f) => f.slice(20, -4)).sort()).toEqual(all.map(readyOf).sort());
    for (const id of all) expect(readyUrl(readyOf(id)), id).toBeTruthy();
  });
  it.each(all.filter((id) => id !== 'pistol'))('%s: is heard once, when the gun is in the picture', (id) => {
    const { p, heard, run } = rig(['pistol', id]); p.select(id); run(1.5);
    expect(heard.map((h) => [h.name, h.gun])).toEqual([['ready', id]]);
    p.select('pistol'); run(1.5); expect(heard.map((h) => h.gun)).toEqual([id, 'pistol']);
  });
  it('says nothing for a gun that is passed over, or that is in the hand already', () => {
    const { p, heard, run } = rig(['pistol', 'smg', 'rifle']); p.select('pistol'); run(0.5); expect(heard).toEqual([]);
    p.select('smg'); run(0.05); p.select('rifle'); run(1); expect(heard.map((h) => h.gun)).toEqual(['rifle']);
  });
  it('leaves the word to the reload when the magazine is empty', () => {
    const { p, heard, run } = rig(['pistol', 'smg'], 'smg'); p.select('smg'); run(2);
    expect(heard.map((h) => h.name)).not.toContain('ready'); expect(heard.map((h) => h.name)).toContain('smg-in');
  });
  it('brings the part home with the click, and leaves it there', () => {
    for (const id of all) { const { hit, secs } = READY[id]; expect(hit).toBeLessThan(secs); expect(rack(id, 0)).toBe(0); expect(rack(id, hit)).toBe(0); expect(rack(id, 5)).toBe(0); expect(rack(id, hit - 0.004)).toBeLessThan(0.01); }
    for (const id of ['pistol', 'smg', 'shotgun', 'rifle', 'undertow', 'monsoon', 'raijin'] as const) expect(rack(id, READY[id].hit * 0.55)).toBeGreaterThan(0.03);
  });
  it('is over within a moment: nobody waits for it', () => { for (const id of all) expect(READY[id].hit, id).toBeLessThan(0.36); });
});
