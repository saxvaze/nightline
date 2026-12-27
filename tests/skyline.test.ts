import { describe, expect, it } from 'vitest';
import { BargeSway, RIDE_LENGTH, RIDE_SECS, TURNS, TURN_SECS, driftAt, leanAt, rideAt, turnSoon } from '../src/maps/bargeRide';
import { ENGINE_HEALTH, GunshipMind, PHASES } from '../src/entities/gunshipMind';
import { BOOST, GRAVITY, boostGrip, padUnder, vaultVelocity, type Pad } from '../src/world/boost';
import { CollisionWorld } from '../src/world/Collision';
import { FALL_COST, FALL_DEPTH, SafeSpot, afterFall } from '../src/world/falling';
import { glide, rise } from '../src/world/motion';
import { NavGrid } from '../src/world/Nav';
import { BILLBOARD_CREW, BLOCKS, LIFT_PLATE, LIFT_START, ROOF_HOUSE, ROOF_START, START, TANKS_CREW, TOWER_CREW } from '../src/maps/skylineStarts';

const GAP = 13, damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
/** Two roofs, 16 m wide, with a gap between them. The first ends at z 0. */
function roofs(gap = GAP) {
  const w = new CollisionWorld(); w.floorY = -60;
  w.add(0, -10, 10, 16, 10, 20); w.add(0, -10, -gap - 15, 16, 10, 30);
  w.ground = [{ minX: -8, maxX: 8, minZ: 0, maxZ: 20 }, { minX: -8, maxX: 8, minZ: -gap - 30, maxZ: -gap }];
  return w;
}
const pad: Pad = { x: 0, y: 0, z: 1.9, kind: 'vault', to: { x: 0, y: 0, z: -GAP - 6 } };

/** Flies the way the player does, holding a key that pushes towards `keyAngle` at `key` m/s. */
function fly(p: Pad, from: { x: number; y: number; z: number }, run: number, key: number, keyAngle: number, dt: number, w = roofs()) {
  const feet = { ...from }, v = vaultVelocity(p, feet, Math.sin(run) * 7, -Math.cos(run) * 7);
  for (let t = 0; t < 5; t += dt) {
    const k = p.sure ? 0 : boostGrip(false);
    const x = glide(v.x, Math.sin(keyAngle) * key, k, dt), y = rise(v.y, GRAVITY, dt), z = glide(v.z, -Math.cos(keyAngle) * key, k, dt);
    v.x = damp(v.x, Math.sin(keyAngle) * key, k, dt); v.z = damp(v.z, -Math.cos(keyAngle) * key, k, dt); v.y -= GRAVITY * dt;
    if (w.move(feet, x, y, z, 0.36, 1.78).grounded) return { ...feet, landed: true };
    if (feet.y < -FALL_DEPTH) break;
  }
  return { ...feet, landed: false };
}

describe('Big pads', () => {
  it('land every allowed run-up on the next roof, whatever keys are held and at any frame rate', () => {
    const missed: string[] = [];
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) for (let deg = -60; deg <= 60; deg += 10) for (const x of [-1.6, 0, 1.6]) for (const z of [0.4, 1.9, 3.2]) {
      const run = (deg * Math.PI) / 180;
      for (const [name, key, turn] of [['forward', 7.1, 0], ['none', 0, 0], ['back', -4.7, 0], ['left', 4.7, 1.57], ['right', 4.7, -1.57]] as const) {
        const end = fly(pad, { x, y: 0, z }, run, key, run + turn, dt);
        if (!end.landed || end.y !== 0 || end.z > -GAP + 0.4) missed.push(`${name} ${deg} deg from ${x},${z} at ${dt.toFixed(3)}: ${end.x.toFixed(1)},${end.y.toFixed(1)},${end.z.toFixed(1)}`);
      }
    }
    expect(missed).toEqual([]);
  });

  it('cannot be crossed by an ordinary jump', () => {
    const w = roofs(), p = { x: 0, y: 0, z: 0.1 }; let vy = 5.3;
    for (let t = 0; t < 3; t += 1 / 60) { vy -= GRAVITY / 60; w.move(p, 0, vy / 60, -7.1 / 60, 0.36, 1.78); }
    expect(p.y).toBeLessThan(-FALL_DEPTH);
  });

  it('throw only somebody running towards the ring', () => {
    const at = { x: 0, y: 0, z: 1.9 }, dir = (deg: number) => ({ x: Math.sin((deg * Math.PI) / 180) * 7, z: -Math.cos((deg * Math.PI) / 180) * 7 });
    expect(padUnder([pad], at, 7, dir(0))).toBe(pad); expect(padUnder([pad], at, 7, dir(55))).toBe(pad); expect(padUnder([pad], at, 7, dir(-55))).toBe(pad);
    expect(padUnder([pad], at, 7, dir(70))).toBeNull(); expect(padUnder([pad], at, 7, dir(180))).toBeNull();
    expect(padUnder([pad], at, 2, dir(0))).toBeNull();
  });

  it('go high, but no higher than 5.1 m', () => { expect(BOOST.vault.up ** 2 / (2 * GRAVITY)).toBeCloseTo(5.04, 1); });

  it('a sure pad lands on the spot, below the roof as well', () => {
    const w = new CollisionWorld(); w.floorY = -60; w.add(0, -10, 10, 16, 10, 20); w.add(6, -9, -30, 4, 4, 60);
    const sure: Pad = { x: 2, y: 0, z: 1.9, kind: 'vault', to: { x: 6, y: -5, z: -20 }, sure: true };
    for (const run of [-1, 0, 1]) for (const key of [-7, 7]) for (const dt of [1 / 30, 1 / 144]) {
      const end = fly(sure, { x: 1, y: 0, z: 2.4 }, run, key, 1.5, dt, w);
      expect(end.landed).toBe(true); expect(end.y).toBe(-5); expect(Math.abs(end.x - 6)).toBeLessThan(0.7); expect(Math.abs(end.z + 20)).toBeLessThan(1.6);
    }
  });
});

describe('Roof edges', () => {
  it('pathfinding stays on its own roof and off the edge', () => {
    const w = roofs(), nav = new NavGrid(w, { minX: -10, maxX: 10, minZ: -44, maxZ: 22 });
    expect(nav.isFree(0, 10)).toBe(true); expect(nav.isFree(0, -30)).toBe(true);
    expect(nav.isFree(0, -6)).toBe(false); expect(nav.isFree(7.9, 10)).toBe(false);
    expect(nav.find(0, 10, 0, -30)).toEqual([]); expect(nav.find(-5, 15, 5, 3).length).toBeGreaterThan(0);
  });
  it('cover on a roof still counts, and closing a roof takes it away', () => {
    const w = roofs(); w.add(0, 0, 10, 4, 1.1, 2);
    const nav = new NavGrid(w, { minX: -10, maxX: 10, minZ: -44, maxZ: 22 });
    expect(nav.isFree(0, 10)).toBe(false); w.ground = [w.ground![1]]; nav.rebuild(); expect(nav.isFree(5, 15)).toBe(false);
  });
  it('maps without edges are walkable everywhere, as before', () => {
    const w = new CollisionWorld(); expect(w.onGround(500, -500)).toBe(true); expect(new NavGrid(w, { minX: 0, maxX: 9, minZ: 0, maxZ: 9 }).isFree(4, 4)).toBe(true);
  });
});

describe('Falling', () => {
  it('costs 20 health, never the last 15', () => {
    expect(FALL_COST).toBe(20); expect(afterFall(100)).toBe(80); expect(afterFall(30)).toBe(15); expect(afterFall(16)).toBe(15); expect(afterFall(9)).toBe(9);
  });
  it('returns to the last place well away from an edge', () => {
    const w = roofs(), s = new SafeSpot();
    s.note({ x: 0, y: 0, z: 10 }, true, w); s.note({ x: 7.8, y: 0, z: 10 }, true, w); s.note({ x: 2, y: 3, z: 8 }, false, w); s.note({ x: 0, y: -4, z: -6 }, false, w);
    expect(s.at).toEqual({ x: 0, y: 0, z: 10 });
  });
});

describe('The barge', () => {
  it('sets off and stops gently, and covers the whole way', () => {
    expect(rideAt(0)).toBe(0); expect(rideAt(RIDE_SECS)).toBeCloseTo(RIDE_LENGTH); expect(rideAt(RIDE_SECS + 50)).toBeCloseTo(RIDE_LENGTH);
    let last = 0; for (let t = 0; t <= RIDE_SECS; t += 0.1) { const s = rideAt(t); expect(s).toBeGreaterThanOrEqual(last - 1e-9); expect(s - last).toBeLessThan(1.6); last = s; }
    expect(rideAt(0.5)).toBeLessThan(0.5); expect(RIDE_LENGTH - rideAt(RIDE_SECS - 0.5)).toBeLessThan(0.5);
  });
  it('announces every turn 3 s ahead and ends on the line it started on', () => {
    for (const { at, dir } of TURNS) { expect(turnSoon(at - 3.2)).toBeNull(); expect(turnSoon(at - 2.5)).toEqual({ dir, secs: expect.closeTo(2.5) }); expect(leanAt(at - 0.01)).toBe(0); expect(Math.sign(leanAt(at + TURN_SECS / 2))).toBe(dir); }
    expect(driftAt(0)).toBe(0); expect(driftAt(RIDE_SECS)).toBeCloseTo(0);
  });
  it('slides a standing player about 4 m, a crouching one a third of that, and nobody at 0% shake', () => {
    const slide = (brace: number, amount: number) => { const s = new BargeSway(); let x = 0; for (let t = TURNS[0].at - 0.5; t < TURNS[0].at + 3; t += 1 / 60) x += s.update(1 / 60, t, brace, amount).push / 60; return Math.abs(x); };
    expect(slide(0, 1)).toBeGreaterThan(3.5); expect(slide(0, 1)).toBeLessThan(4.3); expect(slide(1, 1)).toBeLessThan(1.5); expect(slide(0, 0)).toBe(0);
    const still = new BargeSway().update(1 / 60, TURNS[0].at + 1, 0, 0); expect([still.roll, still.pitch, still.x, still.y]).toEqual([0, 0, 0, 0]);
  });
});

describe('The gunship', () => {
  const run = (m: GunshipMind, secs: number, seen: boolean) => { const log: string[] = []; for (let t = 0; t < secs; t += 1 / 60) { const was = m.phase; m.update(1 / 60, seen); if (m.phase !== was) log.push(m.phase); } return log; };
  it('attacks 0.8 s after it finds you, then shows its engines', () => {
    const m = new GunshipMind(); run(m, PHASES.arrive + 0.05, false); expect(m.phase).toBe('search');
    run(m, 0.7, true); expect(m.phase).toBe('search'); run(m, 0.2, true); expect(m.phase).toBe('aim');
    expect(run(m, PHASES.aim + PHASES.fire + 0.1, true)).toEqual(['fire', 'turn']); expect(m.open).toBe(true);
    run(m, PHASES.turn + 0.1, false); expect(m.phase).toBe('search'); expect(m.open).toBe(false);
  });
  it('does not wait forever for somebody who hides', () => { const m = new GunshipMind(); expect(run(m, PHASES.arrive + PHASES.search + 1, false)).toContain('aim'); });
  it('is only really hurt while the engines are open, and falls after the second', () => {
    const m = new GunshipMind(); run(m, PHASES.arrive + 0.1, false);
    expect(m.hit('hull', 500)).toBe('none'); expect(m.hit(0, 100)).toBe('hurt'); expect(ENGINE_HEALTH - m.engines[0]).toBeCloseTo(30);
    run(m, 60, true); while (!m.open) m.update(1 / 60, true);
    expect(m.hit(0, 400)).toBe('broke'); expect(m.angry).toBe(true); expect(m.hit(0, 400)).toBe('none'); expect(m.hit(1, ENGINE_HEALTH)).toBe('down'); expect(m.phase).toBe('down');
  });
});

describe('The start in the tower', () => {
  const w = new CollisionWorld(); for (const [x, z, wide, high, deep] of BLOCKS) w.add(x, 0, z, wide, high, deep);
  it('is hidden from everybody on the floor, also after a small step to either side', () => {
    const seen = new Set<string>();
    for (const [kind, x, z] of TOWER_CREW) for (const y of kind === 'drone' ? [2.6, 3.2, 3.8] : [1.5, 1.7]) for (const step of [-0.35, 0, 0.35]) {
      if (w.clear({ x, y, z }, { x: START.x + step, y: 1.7, z: START.z })) seen.add(`${kind} at ${x},${z}`);
    }
    expect([...seen]).toEqual([]);
  });
  it('leaves more than two steps of room behind the blocks, and a way round on both sides', () => {
    for (const [x, z, wide, , deep] of BLOCKS) { expect(START.z - (z + deep / 2)).toBeGreaterThan(2); expect(Math.abs(x) + wide / 2).toBeLessThan(2.7); } // The columns stand at 4
  });
});

describe('The restarts on the roofs', () => {
  const crews = { ...TANKS_CREW, ...BILLBOARD_CREW };
  const seenFrom = (at: { x: number; z: number }, solid: readonly number[], names: (keyof typeof crews)[]) => {
    const w = new CollisionWorld(); w.add(solid[0], 0, solid[1], solid[2], solid[3], solid[4]);
    const seen = new Set<string>();
    // A metre round each post: guards shuffle a little before they notice anybody
    for (const n of names) for (const [, x, z] of crews[n]) for (const off of [-1, 0, 1]) for (const step of [-0.3, 0, 0.3]) if (w.clear({ x: x + off, y: 1.65, z }, { x: at.x + step, y: 1.7, z: at.z })) seen.add(`${n} at ${x},${z}`);
    return [...seen];
  };
  it('in the lift are hidden from everybody on the way', () => { expect(seenFrom(LIFT_START, LIFT_PLATE, ['tanks', 'tanksRear', 'billboard', 'billboardRear'])).toEqual([]); });
  it('on the billboard roof are hidden from everybody there', () => { expect(seenFrom(ROOF_START, ROOF_HOUSE, ['billboard', 'billboardRear'])).toEqual([]); });
  it('stop no jump from the big pad: whoever hits the house still comes down on the roof beside it', () => {
    const [x0, z0, wide, high, deep] = ROOF_HOUSE, wrong: string[] = []; let onto = 0;
    const w = roofs(); w.add(x0, 0, z0 + 44, wide, high, deep); // The roof begins at -57 there and at -13 here
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) for (let deg = -60; deg <= 60; deg += 5) for (const x of [-1.6, 0, 1.6]) for (const z of [0.4, 1.9, 3.2]) for (const [key, turn] of [[7.1, 0], [0, 0], [4.7, 1.57], [4.7, -1.57]] as const) {
      const run = (deg * Math.PI) / 180, end = fly(pad, { x, y: 0, z }, run, key, run + turn, dt, w);
      if (!end.landed || end.z > -GAP + 0.4) wrong.push(`${deg} deg from ${x},${z}: ${end.x.toFixed(1)},${end.y.toFixed(1)},${end.z.toFixed(1)}`); else if (end.y > 1) onto++;
    }
    expect(wrong).toEqual([]); expect(onto).toBe(0);
  });
});
