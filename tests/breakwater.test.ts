import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';
import { NavGrid } from '../src/world/Nav';
import * as THREE from 'three';
import type { Game } from '../src/core/Game';
import { CREWS, SPAWNS, breakwater } from '../src/missions/breakwater';
import { LANDINGS, RUSH, RUSH_TOTAL, sizeOf } from '../src/missions/rush';
import { dry } from '../src/maps/tide';
import { BOAT, BOATS, COVER, DECKS, HALL, PATROL, POST, WATER, WHEEL, air, coverSolids, deckAt, floorAt, floors, indoors, machines, refuges, walls, wetAt } from '../src/maps/breakwaterShape';

const build = () => {
  const world = new CollisionWorld(); world.floorY = WATER;
  for (const q of floors()) world.add(...q).walkable = true; for (const q of [...walls(), ...machines(), ...COVER.flatMap(coverSolids)]) world.add(...q); for (const q of air()) world.add(...q, { bulletproof: false });
  return { world, nav: new NavGrid(world, { minX: -32, maxX: 32, minZ: -310, maxZ: 20 }, 0.6, floorAt) };
};
const { world, nav } = build(), start: [number, number] = [7.4, 9];
const inside = (x: number, z: number, y = 1, r = 0.4) => world.boxes.some((b) => !b.walkable && x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r && y > b.minY && y < b.maxY);

describe('the barrier', () => {
  it('leads on foot from the train to the last wheel, through every place on the way', () => {
    for (const [name, x, z] of [['the rifle', POST.rack[0] + 1.1, POST.rack[1]], ['road', 0, -88], ['hall', 0, -114], ['walkway', 0, -160], ['yard', 6, -190], ['steps', PATROL.x, PATROL.stern + 3.6], ['gun', PATROL.gun[0], PATROL.gun[1] + 1.2], ['wheel', WHEEL.x, WHEEL.z + 1.3]] as const) expect(nav.find(...start, x, z).length, name).toBeGreaterThan(0);
  });
  it('lets nobody into the water', () => { for (const [x, z] of [[-24, -50], [18, -60], [0, -320], [-10, -150], [16, -280]]) expect(nav.isFree(x, z), `${x}, ${z}`).toBe(false); });
  it('keeps the way up to the gun open and closed everywhere else', () => { expect(floorAt(PATROL.x, PATROL.stern - 1)).toBe(PATROL.y); expect(floorAt(PATROL.x, PATROL.stern + 3)).toBe(0); expect(floorAt(PATROL.x + 3, PATROL.stern - 1)).toBe(0); });
  it('gives every landing boat a way into the yard', () => { for (const b of BOATS) expect(nav.find(b.x + b.out * BOAT.long * 0.7, b.z, 6, -219).length, `boat at ${b.z}`).toBeGreaterThan(0); });
  it('leaves at least a metre between solid things where people pass', () => {
    const list = COVER.map((c) => ({ c, b: coverSolids(c) })), fixed = [...walls(), ...machines()].filter((q) => q[1] < 1.8 && q[4] > 0.46);
    const gap = (p: readonly number[], q: readonly number[]) => Math.hypot(Math.max(0, Math.abs(p[0] - q[0]) - (p[3] + q[3]) / 2), Math.max(0, Math.abs(p[2] - q[2]) - (p[5] + q[5]) / 2));
    list.forEach((a, i) => { list.slice(i + 1).forEach((b) => { for (const p of a.b) for (const q of b.b) expect(gap(p, q), `${a.c} and ${b.c}`).toBeGreaterThan(1); }); for (const p of a.b) for (const q of fixed) { const g = gap(p, q); if (a.c[0] === 'cabinets' || a.c[0] === 'case') continue; expect(g, `${a.c} and ${q}`).toBeGreaterThan(1); } });
  });
});

describe('staying dry', () => {
  it('knows roofs', () => { expect(indoors(0, -110)).toBe(true); expect(indoors(-5, -12)).toBe(true); expect(wetAt(0, -110)).toBe(false); expect(wetAt(0, -60)).toBe(true); expect(wetAt(24, -201)).toBe(false); expect(deckAt(0, -150)).toBe('walk'); });
  it('has a dry place behind each refuge, and people can stand there', () => { const list = refuges(); expect(list.length).toBeGreaterThan(24); for (const q of list) { expect(nav.isFree(q.x, q.z), `${q.x}, ${q.z}`).toBe(true); expect(dry(world, { x: q.x, y: 0, z: q.z }, q.low ? 1 : 0), `${q.x}, ${q.z}`).toBe(true); } });
  it('has one within 8 m on the walkway and 14 m everywhere else', () => {
    const list = refuges(); for (const [n, d] of Object.entries(DECKS)) { if (n === 'hall') continue; for (let x = d.x0 + 1; x < d.x1; x += 1) for (let z = d.z0 + 1; z < d.z1; z += 1) { if (!nav.isFree(x, z) || !wetAt(x, z)) continue; const roof = n === 'halt' ? Math.hypot(x - POST.x1, z - POST.door.z) : 99, hall = Math.hypot(x, Math.min(Math.abs(z - HALL.z1), Math.abs(z - HALL.z0))); expect(Math.min(roof, hall, ...list.map((q) => Math.hypot(q.x - x, q.z - z))), `${n} ${x}, ${z}`).toBeLessThan(n === 'walk' ? 8 : 14); } }
  });
  it('is dry on the patrol boat and nowhere in the open', () => { expect(dry(world, { x: PATROL.x, y: PATROL.y, z: -221 }, 0)).toBe(true); expect(dry(world, { x: 0, y: 0, z: -92.5 + 6 }, 0)).toBe(false); });
  it('starts beside the train with nothing in the way', () => { expect(inside(...start)).toBe(false); });
});

describe('people on the barrier', () => {
  it('puts everybody where they can stand and get to the player', () => {
    for (const [name, crew] of Object.entries(CREWS)) for (const [kind, x, z] of crew) if (kind !== 'drone') expect([name, x, z, nav.isFree(x, z)]).toEqual([name, x, z, true]);
    for (const [name, s] of Object.entries(SPAWNS)) expect([name, nav.isFree(s.x, s.z)]).toEqual([name, true]);
  });
  it('starts no step in front of a gun', () => {
    const pairs = [['road', 'road'], ['hall', 'hall'], ['walk', 'walk'], ['boat', 'boat'], ['last', 'gate']] as const;
    for (const [s, c] of pairs) for (const [kind, x, z] of CREWS[c]) { const p = SPAWNS[s], far = Math.hypot(p.x - x, p.z - z); expect([s, x, z, far > 34 || !world.clear({ x: p.x, y: 1.6, z: p.z }, { x, y: kind === 'drone' ? 3.2 : 1.6, z })]).toEqual([s, x, z, true]); }
  });
  it('lets nobody hide on the boat where a runner cannot come', () => {
    for (const [x, z] of [[-2.4, -230.6], [-5.6, -230.6], [-4, -230.4], [-4, -219]]) expect([x, z, nav.find(4, -212, x, z).length > 0]).toEqual([x, z, true]);
  });
});

describe('the rush', () => {
  it('is sixty people out of three boats in under two minutes', () => {
    expect(RUSH_TOTAL).toBe(60); expect(new Set(LANDINGS.map((q) => q.boat)).size).toBe(3); expect(RUSH.most).toBe(24);
    for (const q of LANDINGS) expect(q.at + 7 + Math.ceil(sizeOf(q) / RUSH.group) * RUSH.every).toBeLessThan(120);
  });
});

describe('the last ones of a step', () => {
  const at = (id: string, left: [number, number][], z = -290) => {
    const g = { player: { pos: new THREE.Vector3(0, 0, z) }, enemies: [{ dead: true, group: 'gate', pos: new THREE.Vector3() }, ...left.map(([x, zz]) => ({ dead: false, group: id === 'last' ? 'gate' : id, pos: new THREE.Vector3(x, 0, zz) }))] } as unknown as Game;
    return breakwater().objectives.find((o) => o.id === id)!.marker!(g);
  };
  it('are pointed out, the nearest first, wherever the player stands', () => {
    for (const z of [-299, -262, -230]) expect(at('last', [[12, -222]], z)).toMatchObject({ x: 12, z: -222 });
    expect(at('last', [[12, -222], [3, -280]])).toMatchObject({ x: 3, z: -280 }); expect(at('hall', [[4, -110]])).toMatchObject({ x: 4, z: -110 });
  });
  it('are not while there are many: then the way is shown', () => { const many: [number, number][] = [[1, -270], [2, -275], [3, -280], [4, -285]]; expect(at('last', many)).toMatchObject({ x: WHEEL.x, z: WHEEL.z }); expect(at('hall', many)).toBeNull(); expect(at('last', [])).toMatchObject({ x: WHEEL.x, z: WHEEL.z }); });
});
