import { describe, expect, it } from 'vitest';
import { LAST, runningOut } from '../src/core/Audio';
import { gait } from '../src/entities/gait';
import { RELOADS, reloadPose } from '../src/entities/reload';
import { followerAt, magazineRounds } from '../src/entities/meridian';
import { HEAVY_ORDER, SEA_ORDER, WEAPONS, WEAPON_ORDER } from '../src/entities/weapons';

const size = (g: ReturnType<typeof gait>) => Math.max(...Object.values(g).map(Math.abs));
const worst = (walk: number, run: number, shake: number, key?: 'x' | 'y' | 'roll' | 'pitch' | 'yaw') =>
  Math.max(...Array.from({ length: 80 }, (_, i) => { const g = gait(i / 20, walk, run, shake); return key ? Math.abs(g[key]) : size(g); }));

describe('running shake', () => {
  it('is much stronger running than walking', () => {
    expect(worst(1, 1, 1, 'y')).toBeGreaterThan(worst(0.66, 0, 1, 'y') * 1.8);
    expect(worst(1, 1, 1, 'roll')).toBeGreaterThan(worst(0.66, 0, 1, 'roll') * 2.5);
  });
  it('is still when standing', () => { expect(worst(0, 0, 1)).toBeCloseTo(0); });
  it('follows the shake setting: at 0% running adds nothing', () => {
    expect(worst(1, 1, 0, 'y')).toBeCloseTo(worst(1, 0, 0, 'y'));
    expect(worst(1, 1, 0, 'pitch')).toBe(0); expect(worst(1, 1, 0, 'yaw')).toBe(0);
    expect(worst(1, 1, 0.5, 'pitch')).toBeLessThan(worst(1, 1, 1, 'pitch'));
  });
  it('stays small enough to play with', () => {
    expect(worst(1, 1, 1, 'y')).toBeLessThan(0.14); expect(worst(1, 1, 1, 'pitch')).toBeLessThan(0.02); expect(worst(1, 1, 1, 'roll')).toBeLessThan(0.04);
  });
});

describe('the rifle', () => {
  const { rifle, smg, pistol } = WEAPONS;
  it('is an upgrade: three hits for a guard instead of five, or one to the head and any other', () => {
    expect(rifle.damage).toBe(34); expect(rifle.damage * rifle.head).toBeGreaterThan(82 - rifle.damage); expect(Math.ceil(82 / rifle.damage)).toBe(3); expect(Math.ceil(82 / smg.damage)).toBe(5); expect(rifle.damage / rifle.gap).toBeGreaterThan(smg.damage / smg.gap);
  });
  it('is slower to fire and nearly as accurate as the pistol when aimed', () => { expect(rifle.gap).toBeGreaterThan(smg.gap); expect(rifle.aimSpread).toBeLessThan(smg.aimSpread / 2); expect(rifle.spread).toBeGreaterThan(pistol.spread); expect(rifle.spread).toBeLessThan(smg.spread); });
  it('looks further than any other gun', () => { for (const id of WEAPON_ORDER) if (id !== 'rifle') expect(rifle.zoom).toBeLessThan(WEAPONS[id].zoom); });
  it('comes last, so key 4 is its key and the old keys stay', () => { expect(WEAPON_ORDER).toEqual(['pistol', 'smg', 'shotgun', 'rifle']); });
  it('keeps every round of its clear magazine where it can be seen, one under the other', () => {
    for (let n = 1; n <= rifle.mag; n++) expect(followerAt(n).y).toBeLessThan(followerAt(n - 1).y);
    expect(followerAt(rifle.mag).y).toBeGreaterThan(-0.156);
    const { mesh, each, total } = magazineRounds('#ffffff'); expect(total).toBe(rifle.mag); expect(mesh.attributes.position.count).toBe(each * total);
  });
});

describe('reloading', () => {
  const loaded = [...WEAPON_ORDER, ...HEAVY_ORDER.filter((id) => !WEAPONS[id].belt), ...SEA_ORDER.filter((id) => id !== 'pistol')];
  it('leaves a gun alone that is fed by a belt', () => {
    const what = (k: number) => { const { gun, hand, slide, held, magShown } = reloadPose('mg', k); return { gun, hand, slide, held, magShown }; }, still = what(0); for (const k of [0.2, 0.5, 0.9, 1]) expect(what(k)).toEqual(still);
    expect(still.gun.every((v) => v === 0) && still.slide === 0 && still.magShown).toBe(true); expect(RELOADS.mg.sounds).toEqual([]);
  });
  it('takes 20% less time than it used to', () => {
    expect(WEAPONS.pistol.reload).toBeCloseTo(1.15 * 0.8); expect(WEAPONS.smg.reload).toBeCloseTo(1.6 * 0.8); expect(WEAPONS.shotgun.reload).toBeCloseTo(2.1 * 0.8);
  });
  it.each(loaded)('%s starts and ends exactly at rest', (id) => {
    for (const k of [0, 1]) {
      const p = reloadPose(id, k), rest = RELOADS[id].rest;
      expect([...p.gun, p.slide, ...p.mag.slice(0, 6)].every((v) => Math.abs(v) < 1e-9)).toBe(true);
      p.hand.slice(0, 3).forEach((v, i) => expect(v).toBeCloseTo(rest[i], 9)); expect(p.magShown).toBe(id !== 'shotgun');
    }
  });
  it.each(loaded)('%s moves without jumps', (id) => {
    let before = reloadPose(id, 0);
    for (let k = 0.005; k <= 1; k += 0.005) {
      const p = reloadPose(id, k);
      for (let i = 0; i < 3; i++) expect(Math.abs(p.hand[i] - before.hand[i])).toBeLessThan(0.05);
      for (let i = 0; i < 6; i++) expect(Math.abs(p.gun[i] - before.gun[i])).toBeLessThan(0.08);
      before = p;
    }
  });
  it.each(loaded)('%s plays its sounds in order, the last before the end', (id) => {
    const t = RELOADS[id].sounds.map((s) => s[0]);
    expect(t).toEqual([...t].sort((a, b) => a - b)); expect(t.at(-1)).toBeLessThan(1);
  });
});

describe('the guns of the barrier', () => {
  const { undertow, monsoon, rifle } = WEAPONS;
  it('Undertow: slow and heavy, one shot for a guard, and through him into the next', () => {
    expect(undertow.damage).toBeGreaterThan(82); expect(undertow.pierce).toBe(1); expect(undertow.gap).toBeGreaterThan(rifle.gap * 2); expect(undertow.auto).toBe(false);
  });
  it('Monsoon: a crowd falls before its box is empty, but one far target is work for the rifle', () => {
    expect(monsoon.mag * monsoon.damage).toBeGreaterThan(82 * 24); expect(monsoon.damage / monsoon.gap).toBeGreaterThan((undertow.damage / undertow.gap) * 1.4); expect(monsoon.aimSpread).toBeGreaterThan(undertow.aimSpread * 8); expect(monsoon.reload).toBeGreaterThan(undertow.reload * 1.8);
  });
  it('makes both fire in whole sixtieths of a second', () => { for (const g of [undertow, monsoon]) expect(Math.abs(g.gap * 60 - Math.round(g.gap * 60))).toBeLessThan(1e-9); });
});

describe('the last rounds by ear', () => {
  const counted = [...WEAPON_ORDER, ...SEA_ORDER].filter((id) => !WEAPONS[id].belt && !WEAPONS[id].rocket);
  it('starts when the counter turns red, climbs with every round and is full on the last', () => {
    for (const id of counted) {
      const { mag } = WEAPONS[id], all = Array.from({ length: mag }, (_, i) => ({ left: mag - 1 - i, k: runningOut(mag - 1 - i, mag) }));
      for (const { left, k } of all) if (left > mag * 0.25) expect(k, `${id} ${left}`).toBe(0); else expect(k, `${id} ${left}`).toBeGreaterThan(0);
      const rest = all.filter((q) => q.k > 0).map((q) => q.k); expect(rest.length).toBeGreaterThanOrEqual(2); rest.forEach((k, i) => { if (i) expect(k).toBeGreaterThan(rest[i - 1]); }); expect(rest.at(-1)).toBe(1);
    }
  });
  it('has a note for every gun with a magazine, and keeps it off the ping of a head hit', () => {
    for (const id of counted) { const q = LAST[id]!; expect(q, id).toBeDefined(); for (const k of [0, 0.5, 1]) for (const ping of [2349, 3520]) expect(Math.abs(Math.log2((q.note * (1 + 0.25 * k)) / ping)), id).toBeGreaterThan(0.12); }
  });
  it('is over before the next shot, or it would blur', () => { for (const id of counted) if (WEAPONS[id].auto) expect(LAST[id]!.at + LAST[id]!.secs, id).toBeLessThanOrEqual(WEAPONS[id].gap + 1e-9); });
});
