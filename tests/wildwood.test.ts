import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';
import { TRUNKS, axisOf } from '../src/world/cedarTree';
import { BLADES, tuftShape } from '../src/world/grass';
import { BAYS as WINDOWS, bayOf, coachShell, windowX } from '../src/world/nightline';
import { WIND, gust } from '../src/world/wind';
import { HIDES, PLATFORM, TRAIL, grassAt, heightAt, insideAt, makeLand, solids, streamAt, tinyAt, trailAt, trees } from '../src/maps/cedarShape';

describe('the wind', () => {
  it('never stops and never storms', () => { for (let t = 0; t < 400; t += 0.37) { const g = gust(t * 3.1, -t * 1.7, t); expect(g).toBeGreaterThan(0.08); expect(g).toBeLessThanOrEqual(1); } });
  it('has lulls and gusts at any one place', () => { let lo = 1, hi = 0; for (let t = 0; t < 120; t += 0.1) { const g = gust(4, -20, t); lo = Math.min(lo, g); hi = Math.max(hi, g); } expect(lo).toBeLessThan(0.3); expect(hi).toBeGreaterThan(0.7); });
  it('travels: what is felt here is felt a moment later further down the wind', () => {
    const far = 11, late = far / WIND.speed; let same = 0, other = 0; for (let t = 0; t < 200; t += 0.25) { const here = gust(0, 0, t), there = gust(WIND.x * far, WIND.z * far, t + late), now = gust(WIND.x * far, WIND.z * far, t); same += Math.abs(here - there); other += Math.abs(here - now); }
    expect(same).toBeLessThan(other * 0.45);
  });
  it('grows and fades without a jerk', () => { for (let t = 0; t < 200; t += 0.05) expect(Math.abs(gust(9, 9, t + 1 / 60) - gust(9, 9, t))).toBeLessThan(0.03); });
});

describe('the trunks', () => {
  it('are bent, each in its own way', () => { for (let k = 0; k < TRUNKS.length; k++) { const a = axisOf(k); let most = 0; for (let y = 0; y < TRUNKS[k].h; y += 0.25) { const t = y / TRUNKS[k].h, top = a(TRUNKS[k].h), foot = a(0), p = a(y); most = Math.max(most, Math.hypot(p[0] - foot[0] - (top[0] - foot[0]) * t, p[2] - foot[2] - (top[2] - foot[2]) * t)); } expect(most).toBeGreaterThan(0.2); } });
  it('stand where people run into them', () => { for (let k = 0; k < TRUNKS.length; k++) for (const y of [0.6, 1.1, 1.7]) { const p = axisOf(k)(y); expect(Math.hypot(p[0], p[2])).toBeLessThan(0.14); } });
  it('never lean so far that a crown hides what is shot at', () => { for (let k = 0; k < TRUNKS.length; k++) for (let y = 0; y < TRUNKS[k].h; y += 0.5) { const p = axisOf(k)(y); expect(Math.hypot(p[0], p[2])).toBeLessThan(0.95); } });
});

describe('the ground of the cedar wood', () => {
  const land = makeLand();
  it('is never a plane: the path itself dips and rises', () => { let turns = 0, up = 0; for (let i = 1; i < TRAIL.length; i++) { const a = TRAIL[i - 1], b = TRAIL[i], n = 24; let last = 0; for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, off = land.at(x, z) - (a[2] + (b[2] - a[2]) * t); if (k && Math.sign(off - last) !== up && Math.abs(off - last) > 0.004) { up = Math.sign(off - last); turns++; } last = off; } } expect(turns).toBeGreaterThan(24); });
  it('can still be walked: no step of the path is steep', () => { for (let i = 1; i < TRAIL.length; i++) for (let t = 0; t < 1; t += 0.02) { const a = TRAIL[i - 1], b = TRAIL[i], x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; expect(land.normal(x, z).y).toBeGreaterThan(0.83); } });
  it('is drawn within a few centimetres of where people stand', () => { for (let i = 0; i < 4000; i++) { const x = -60 + (i * 7.31) % 80, z = -110 + (i * 3.17) % 130; expect(Math.abs(tinyAt(x, z))).toBeLessThan(0.075); } });
  it('has a sunken path between banks', () => { let deep = 0, n = 0; for (let i = 1; i < TRAIL.length - 1; i++) { const a = TRAIL[i - 1], b = TRAIL[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), sx = -(b[1] - a[1]) / l, sz = (b[0] - a[0]) / l; for (const t of [0.3, 0.5, 0.7]) { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (z > 8) continue; n++; if ((heightAt(x + sx * 2.3, z + sz * 2.3) + heightAt(x - sx * 2.3, z - sz * 2.3)) / 2 > heightAt(x, z) + 0.06) deep++; } } expect(deep / n).toBeGreaterThan(0.7); });
});

describe('the grass', () => {
  const land = makeLand(), world = new CollisionWorld(); for (const s of solids(land.at.bind(land))) world.add(...s.q);
  it('is made of blades, not of a picture', () => { for (let k = 0; k < BLADES.length; k++) { const g = tuftShape(k); expect(g.attributes.uv).toBeUndefined(); expect(g.attributes.bend).toBeDefined(); expect(g.index!.count / 3).toBeLessThan(220); g.computeBoundingBox(); expect(g.boundingBox!.max.y).toBeLessThan(1); } });
  it('leaves the middle of the path, the stream and the platform free', () => { for (let i = 1; i < TRAIL.length; i++) expect(grassAt((TRAIL[i][0] + TRAIL[i - 1][0]) / 2, (TRAIL[i][1] + TRAIL[i - 1][1]) / 2)).toBe(0); expect(grassAt(0, (PLATFORM.z0 + PLATFORM.z1) / 2)).toBe(0); for (let x = -70; x < 60; x += 3) for (let z = -120; z < -90; z += 1) if (streamAt(x, z).d < 1.8) expect(grassAt(x, z)).toBe(0); });
  it('grows along the whole path', () => { for (let i = 1; i < TRAIL.length; i++) { let all = 0; for (let a = 0; a < 6.28; a += 0.2) for (const r of [3, 5, 7]) all += grassAt((TRAIL[i][0] + TRAIL[i - 1][0]) / 2 + Math.cos(a) * r, (TRAIL[i][1] + TRAIL[i - 1][1]) / 2 + Math.sin(a) * r); expect(all).toBeGreaterThan(8); } });
  it('is short where somebody lies in wait behind it', () => { for (const h of Object.values(HIDES)) for (let a = 0; a < 6.28; a += 0.3) expect(grassAt(h.x + Math.cos(a) * 2, h.z + Math.sin(a) * 2, 1)).toBe(0); });
  it('and the trees keep their distance as before', () => { for (const t of trees(land.at.bind(land))) if (trailAt(t.x, t.z) < 20) expect(insideAt(t.x, t.z)).toBeLessThan(-0.9); });
});

describe('the Nightline at a platform', () => {
  it('shows something else in every window', () => { for (const car of [0, 1, 2]) { const seen = new Set<string>(); for (let i = 0; i < WINDOWS; i++) seen.add(JSON.stringify(bayOf(car, i))); expect(seen.size).toBe(WINDOWS); } });
  it('carries people, but is never full', () => { for (const car of [0, 1, 2]) { let n = 0; for (let i = 0; i < WINDOWS; i++) n += bayOf(car, i).people.length; expect(n).toBeGreaterThan(3); expect(n).toBeLessThan(WINDOWS * 3); } });
  it('has real holes in its side, one for each window', () => {
    const g = coachShell().near, p = g.attributes.position, idx = g.index!.array; let hit = 0; const X = (i: number) => p.getX(idx[i]), Y = (i: number) => p.getY(idx[i]), Z = (i: number) => p.getZ(idx[i]);
    for (let w = 0; w < WINDOWS; w++) { const x = windowX(w), y = 1.48; for (let i = 0; i < idx.length; i += 3) { if (Math.max(Z(i), Z(i + 1), Z(i + 2)) > 1) continue; const s = (a: number, b: number) => (X(b) - X(a)) * (y - Y(a)) - (Y(b) - Y(a)) * (x - X(a)), q = [s(i, i + 1), s(i + 1, i + 2), s(i + 2, i)]; if (q.every((v) => v > 0) || q.every((v) => v < 0)) hit++; } } expect(hit).toBe(0);
  });
  it('is round, not square: its side falls in towards the roof', () => { const p = coachShell().near.attributes.position; let low = 9, high = 9; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (y < 1) low = Math.min(low, z); if (y > 2.6) high = Math.min(high, z); } expect(high - low).toBeGreaterThan(0.3); expect(low).toBeGreaterThan(-0.021); });
});
