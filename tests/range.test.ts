import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';
import { NavGrid } from '../src/world/Nav';
import { COVER, DECK, DOOR, DOORS, FOOT, HALF, STAIR, coverSolids, floorAt, floors, rails, walls, within } from '../src/maps/rangeShape';

type S = readonly [number, number, number, number, number, number];
const holds = ([a, y0, b, w, h, d]: S, x: number, y: number, z: number, r = 0) => Math.abs(x - a) < w / 2 + r && Math.abs(z - b) < d / 2 + r && y > y0 && y < y0 + h;

describe('the proving ground', () => {
  it('has twelve doors, clockwise from the far end', () => {
    expect(DOORS.map((d) => d.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const turn = DOORS.map((d) => (Math.atan2(d.x, -d.z) + Math.PI * 2) % (Math.PI * 2));
    for (let i = 1; i < 11; i++) expect(turn[i]).toBeGreaterThan(turn[i - 1]);
    expect(turn[11]).toBeGreaterThan(turn[10]); for (const d of DOORS) expect(Math.hypot(d.dx, d.dz)).toBe(1);
  });

  it('leaves every door and every tunnel free, with something solid all round it', () => {
    const list = walls();
    for (const d of DOORS) {
      for (let s = -3; s < DOOR.deep - 0.6; s += 0.5) for (const e of [-DOOR.w / 2 + 0.05, 0, DOOR.w / 2 - 0.05]) { const x = d.x + d.dx * s - d.dz * e, z = d.z + d.dz * s + d.dx * e; expect(list.some((q) => holds(q, x, 1, z)), `door ${d.no} at ${s}`).toBe(false); }
      for (let s = 0.5; s < DOOR.deep; s++) for (const e of [-1, 1]) { const k = e * (DOOR.w / 2 + 0.2); expect(list.some((q) => holds(q, d.x + d.dx * s - d.dz * k, 1, d.z + d.dz * s + d.dx * k))).toBe(true); }
      expect(list.some((q) => holds(q, d.x + d.dx * (DOOR.deep + 0.3), 1, d.z + d.dz * (DOOR.deep + 0.3)))).toBe(true);
    }
  });

  it('is closed: from the middle every direction ends at a wall or a door', () => {
    const list = walls();
    for (let a = 0; a < 720; a++) { const x = Math.sin((a / 720) * Math.PI * 2), z = Math.cos((a / 720) * Math.PI * 2); let hit = 0; for (let r = 12; r < 70 && !hit; r += 0.1) if (list.some((q) => holds(q, x * r, 1, z * r))) hit = r; expect(hit, `${a / 2} degrees`).toBeGreaterThan(28); expect(hit).toBeLessThan(63); }
  });

  it('knows how high people stand', () => {
    expect(floorAt(0, 0)).toBe(DECK.y); expect(floorAt(FOOT + 0.1, 0)).toBe(0); expect(floorAt(8, STAIR.half + 0.1)).toBe(0); expect(floorAt(0, 7)).toBe(0);
    let last = DECK.y; for (let x = DECK.half; x < FOOT + 0.5; x += 0.05) { const h = floorAt(x, 0); expect(h).toBeLessThanOrEqual(last + 1e-9); expect(last - h).toBeLessThan(0.3); last = h; }
    for (const [x, z] of [[0, 0], [6, 0.5], [-8.3, -0.9], [11, 0]]) expect(Math.max(0, ...floors().filter((q) => holds([q[0], -1, q[2], q[3], 9, q[5]], x, 0, z)).map((q) => q[1] + q[4]))).toBeCloseTo(floorAt(x, z), 5);
  });

  it('has a parapet that is only open at the stairs', () => {
    const at = (x: number, z: number, h = 0.47) => rails().some((q) => holds(q, x, DECK.y + h, z)); // Whatever is higher than 0.45 m is not stepped onto
    for (let v = -5.4; v <= 5.4; v += 0.2) { for (const e of [-1, 1]) { expect(at(v, e * (DECK.half - 0.1))).toBe(true); expect(at(e * (DECK.half - 0.1), v)).toBe(Math.abs(v) > STAIR.half); } }
  });

  it('hides who crouches behind every second plate, and lets the field be seen from the middle over the others', () => {
    const at = (x: number, z: number) => rails().some((q) => holds(q, x, DECK.y + 0.95, z)), edge = DECK.half - 0.1;
    for (const e of [-1, 1]) { for (const v of [-4.4, 4.4]) { expect(at(v, e * edge)).toBe(true); expect(at(e * edge, v)).toBe(true); } expect(at(0, e * edge)).toBe(true); for (const v of [-2.2, 2.2]) { expect(at(v, e * edge)).toBe(false); expect(at(e * edge, v)).toBe(false); } }
    const eye = 1.6, ground = (DECK.half * (DECK.y + eye)) / (eye - DECK.low); expect(ground).toBeLessThan(23); // From there on outwards everything is in view
  });
  it('knows what is inside', () => { expect(within(0, 0)).toBe(true); expect(within(HALF - 1, 0)).toBe(true); expect(within(HALF - 1, 0, 2)).toBe(false); expect(within(40, 40)).toBe(false); });
});

describe('getting about on it', () => {
  const world = new CollisionWorld(), solid = (q: S) => world.add(...q);
  walls().forEach(solid); rails().forEach(solid); COVER.flatMap(coverSolids).forEach(solid); for (const q of floors()) world.add(...q).walkable = true;
  const nav = new NavGrid(world, { minX: -54, maxX: 54, minZ: -54, maxZ: 54 }, 0.6, floorAt), end = (d: (typeof DOORS)[number]) => [d.x + d.dx * 5, d.z + d.dz * 5] as const;

  it('leads from every tunnel up to the platform, by the stairs and nowhere else', () => {
    for (const d of DOORS) {
      const way = nav.find(...end(d), 0, 4); expect(way.length, `door ${d.no}`).toBeGreaterThan(1);
      let [x, z] = end(d) as unknown as [number, number], up = 0;
      for (const p of way) { const n = Math.ceil(Math.hypot(p.x - x, p.z - z) / 0.1); for (let i = 1; i <= n; i++) { const h = floorAt(x + ((p.x - x) * i) / n, z + ((p.z - z) * i) / n); expect(Math.abs(h - up)).toBeLessThan(0.65); up = h; } x = p.x; z = p.z; }
      expect(up).toBe(DECK.y);
    }
  });

  it('finds the way up to somebody who leans on the parapet, instead of stopping below them', () => {
    const lean = DECK.half - DECK.thick - 0.35;
    for (const along of [-4, -2.4, 0, 2.6, 4.4]) for (const [x, z] of [[along, -lean], [along, lean], [-lean, along], [lean, along]]) for (const d of DOORS) {
      const way = nav.find(...end(d), x, z), last = way.at(-1)!; expect(last, `door ${d.no} to ${x}, ${z}`).toBeDefined(); expect(floorAt(last.x, last.z), `door ${d.no} to ${x}, ${z}`).toBe(DECK.y);
    }
  });
  it('sends nobody close along the foot of the platform', () => {
    for (let q = -5; q <= 5; q += 0.5) for (const [x, z] of [[q, -DECK.half - 0.2], [q, DECK.half + 0.2]]) expect(nav.isFree(x, z), `${x}, ${z}`).toBe(false);
  });
  it('keeps cover out of the doorways and away from the platform', () => {
    for (const c of COVER) for (const [x, , z, w, , d] of coverSolids(c)) {
      expect(Math.max(Math.abs(x) - w / 2, Math.abs(z) - d / 2), `${c}`).toBeGreaterThan(DECK.half + 2);
      for (const q of DOORS) for (let s = 0.5; s < 5; s += 0.5) expect(holds([x, 0, z, w, 9, d], q.x - q.dx * s, 1, q.z - q.dz * s, 1.2), `${c} before door ${q.no}`).toBe(false);
    }
  });
});
