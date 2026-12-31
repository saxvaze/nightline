import { describe, expect, it } from 'vitest';
import { NavGrid } from '../src/world/Nav';
import { CollisionWorld } from '../src/world/Collision';
import { BOUNDS, GANTRY, GLASSES, HIDES, LANDING, RELAY, ROCKS, TOWERS, TRAIL, hides, insideAt, makeLand, solids, trees } from '../src/maps/cedarShape';
import { MARKSMAN, Marksman, type Quarry, type Said } from '../src/entities/marksman';
import { THUNDER, Thunder, flashAt } from '../src/maps/thunder';
import { WORLD } from '../src/sounds/world';

const STEP = 1 / 60;
describe('thunder', () => {
  const run = (secs: number, random = Math.random) => { const t = new Thunder(random), log: { at: number; phase: string }[] = []; for (let s = 0; s < secs; s += STEP) { const p = t.update(STEP); if (p) log.push({ at: s, phase: p }); } return log; };
  it('always follows its flash after the same time, and lasts long enough for one good shot', () => {
    const log = run(300); for (let i = 1; i < log.length; i++) if (log[i].phase === 'roll') { expect(log[i - 1].phase).toBe('coming'); expect(log[i].at - log[i - 1].at).toBeCloseTo(THUNDER.lag, 1); }
    expect(THUNDER.roll).toBeGreaterThan(78 / 60 * 2); // Room for a second shot, or a miss would cost a whole storm
  });
  it('comes at least every thirteen seconds, with quiet in between', () => {
    const f = run(600).filter((p) => p.phase === 'coming'); for (let i = 1; i < f.length; i++) { const gap = f[i].at - f[i - 1].at; expect(gap).toBeGreaterThan(THUNDER.every[0] - 0.05); expect(gap).toBeLessThan(THUNDER.every[1] + 0.05); expect(gap - THUNDER.lag - THUNDER.roll).toBeGreaterThan(3); }
  });
  it('covers the shot for as long as it is heard', () => { for (const n of [1, 2, 3] as const) expect(WORLD[`wood-thunder-${n}`].secs).toBeGreaterThan(THUNDER.roll); });
  it('never flashes more than twice a second', () => {
    let beats = 0, up = false; for (let t = 0; t < 1; t += 0.005) { const rises = flashAt(t + 0.005) > flashAt(t) + 1e-6; if (rises && !up) beats++; up = rises; } expect(beats).toBe(2); expect(flashAt(-1)).toBe(0); expect(flashAt(3)).toBe(0);
  });
});

describe('a marksman', () => {
  const here: Quarry = { sees: true, alive: true, moving: 0, easy: false, free: true };
  const until = (m: Marksman, what: Said, q: Quarry, most = 20) => { for (let t = 0; t < most; t += STEP) if (m.update(STEP, q) === what) return t; return Infinity; };
  it('shows the red line for its whole time before it fires', () => { const m = new Marksman(); expect(until(m, 'aim', here)).toBeCloseTo(MARKSMAN.find, 1); expect(until(m, 'fire', here)).toBeCloseTo(MARKSMAN.takes, 1); expect(m.low).toBe(true); });
  it('sounds its warning for exactly that time', () => { expect(WORLD['wood-aim'].secs).toBeCloseTo(MARKSMAN.takes, 2); });
  it('loses whoever ducks, and has to begin again', () => { const m = new Marksman(); until(m, 'aim', here); for (let t = 0; t < 1; t += STEP) m.update(STEP, here); expect(until(m, 'lost', { ...here, sees: false })).toBeLessThan(MARKSMAN.lost + 0.05); expect(until(m, 'fire', here)).toBeGreaterThan(MARKSMAN.find + MARKSMAN.takes); });
  it('never takes aim while another one does', () => { expect(until(new Marksman(), 'aim', { ...here, free: false }, 6)).toBe(Infinity); });
  it('gives the player more time on easy', () => { const m = new Marksman(); until(m, 'aim', { ...here, easy: true }); expect(until(m, 'fire', { ...here, easy: true })).toBeGreaterThan(MARKSMAN.takes * 1.3); });
  it('needs three shots for a healthy player, and misses who runs', () => { expect(MARKSMAN.harm * 2).toBeLessThan(85); const m = new Marksman(); expect(m.odds(here)).toBeGreaterThan(0.85); expect(m.odds({ ...here, moving: 1 })).toBeLessThan(0.4); });
  it('looks for the shooter as soon as it was hit', () => { const m = new Marksman(); until(m, 'aim', here); expect(m.duck()).toBe(true); expect(m.low).toBe(true); });
});

describe('the cedar wood', () => {
  const land = makeLand(), world = new CollisionWorld(); world.land = land; world.floorY = -40; world.fence = insideAt; for (const s of solids(land.at.bind(land))) world.add(...s.q);
  const eye = (h: { x: number; z: number; y: number }, up: number) => ({ x: h.x, y: land.at(h.x, h.z) + up, z: h.z }), { cedar, rock, falls } = HIDES;
  /** Somebody stands at the edge of the hide, looking over whatever lies there. */
  const looks = (h: { x: number; z: number; r: number; y: number }, to: { x: number; y: number; z: number }) => { let n = 0, all = 0; for (let a = 0; a < 6.28; a += 0.35) for (const q of [0, 1.5, 3]) { all++; if (world.clear(eye({ ...h, x: h.x + Math.cos(a) * q, z: h.z + Math.sin(a) * q }, 1.62), to)) n++; } return n / all; };
  it('is as high as drawn wherever people walk', () => { for (const [x, z, y] of TRAIL) expect(land.at(x, z)).toBeCloseTo(y, 0); for (const h of Object.values(HIDES)) expect(Math.abs(land.at(h.x, h.z) - h.y)).toBeLessThan(0.3); expect(Math.abs(land.at(RELAY.x, RELAY.z) - RELAY.y)).toBeLessThan(0.3); });
  it('lets the player see what each hide is for', () => {
    for (const [x, z] of [[24, -84.0], [33, -84], [28, -88.6]]) expect(looks(cedar, { x, y: land.at(x, z) + 1.6, z })).toBeGreaterThan(0.45);
    for (const h of [rock, falls]) for (const t of TOWERS) expect(looks(h, { x: t.x, y: t.y + t.h + 1.6, z: t.z })).toBeGreaterThan(0.5);
    for (const [x, y, z] of GLASSES) expect(looks(falls, { x, y, z: z + 0.4 })).toBeGreaterThan(0.5); expect(looks(falls, { x: 18, y: RELAY.y + 1.6, z: -190 })).toBeGreaterThan(0.45);
    expect(world.clear({ x: 6, y: land.at(6, 16) + 1.64, z: 16.8 }, { x: GANTRY.x - 0.4, y: GANTRY.y + 1.6, z: GANTRY.z })).toBe(true);
  });
  it('is long: every target lies between 60 and 150 metres away', () => { for (const [h, t] of [[cedar, LANDING], [rock, TOWERS[0]], [rock, TOWERS[1]], [falls, RELAY]] as const) { const d = Math.hypot(h.x - t.x, h.z - t.z); expect(d).toBeGreaterThan(60); expect(d).toBeLessThan(150); } });
  it('has a way from the train to the last hide, and none down into the valley', () => {
    const nav = new NavGrid(world, BOUNDS, 0.8, (x, z) => land.at(x, z)); expect(nav.find(2, 15, falls.x, falls.z).length).toBeGreaterThan(5); expect(nav.find(falls.x, falls.z, 2, 15).length).toBeGreaterThan(5);
    const down = nav.find(cedar.x, cedar.z, LANDING.x, LANDING.z), end = down[down.length - 1]; expect(!end || Math.hypot(end.x - LANDING.x, end.z - LANDING.z) > 20).toBe(true);
  });
  it('plants no tree in the way of a shot, on the path or in the stream', () => {
    const list = trees(land.at.bind(land)); expect(list.length).toBeGreaterThan(1200); for (const t of list) { expect(insideAt(t.x, t.z)).toBeLessThan(-0.9); expect(hides(t.x, t.z, t.y, t.scale * 0.98)).toBe(false); }
  });
  it('gives cover at every hide: whoever crouches behind it is out of sight', () => {
    const t = TOWERS[0], from = { x: t.x, y: t.y + t.h + 1.6, z: t.z }; for (const [h, list] of [[rock, ROCKS.slice(0, 2)], [falls, ROCKS.slice(4, 6)]] as const) for (const [x, z] of list) { const dx = x - from.x, dz = z - from.z, l = Math.hypot(dx, dz), at = { x: x + (dx / l) * 1.25, z: z + (dz / l) * 1.25 }; expect(insideAt(at.x, at.z)).toBeGreaterThan(0.2); expect(world.clear(from, { ...at, y: land.at(at.x, at.z) + 0.95 }), `${h.x} ${x}`).toBe(false); }
  });
});
