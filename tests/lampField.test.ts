import { DataUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';
import { LampField } from '../src/world/LampField';
import type { Lamp } from '../src/world/LightPool';

const go = async () => false;
const lamp = (o: Partial<Lamp> = {}): Lamp => ({ x: 0, y: 3, z: 0, color: '#ff0000', power: 20, range: 10, ...o });
/** How much red, green and blue light a cell holds. */
function light(f: LampField, x: number, y: number, z: number) {
  const { min, max } = f.boundingBox, { x: nx, y: ny, z: nz } = f.resolution, at = (v: number, a: number, b: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(((v - a) / (b - a)) * n)));
  const o = (((at(z, min.z, max.z, nz) + 1) * ny + at(y, min.y, max.y, ny)) * nx + at(x, min.x, max.x, nx)) * 4, d = f.texture!.image.data as unknown as Uint16Array;
  return [0, 1, 2].map((k) => DataUtils.fromHalfFloat(d[o + k]));
}
async function field(lamps: Lamp[], world = new CollisionWorld()) { const f = new LampField(world, lamps); await f.build(go); f.update(0.1, new Map(), 1); return f; }

describe('the light of all lamps', () => {
  it('has the colour of the lamp and falls off', async () => {
    const f = await field([lamp()]), near = light(f, 2, 1, 0), far = light(f, 7, 1, 0);
    expect(near[0]).toBeGreaterThan(far[0]); expect(far[0]).toBeGreaterThan(0); expect(near[1]).toBeCloseTo(0, 4); expect(near[2]).toBeCloseTo(0, 4);
  });

  it('does not go through a wall', async () => {
    const w = new CollisionWorld(); w.add(3, 0, 0, 0.4, 12, 40);
    const f = await field([lamp()], w); expect(light(f, 7, 2, 0)[0]).toBeLessThan(light(f, -7, 2, 0)[0] * 0.25);
  });

  it('counts a lamp that is a real light once: only what the walls throw back stays', async () => {
    const l = lamp(), f = await field([l]), before = light(f, 2, 1, 0)[0]; f.update(0.1, new Map([[l, 1]]), 1);
    const after = light(f, 2, 1, 0)[0]; expect(after).toBeLessThan(before * 0.6); expect(after).toBeGreaterThan(0);
    f.update(0.1, new Map(), 1); expect(light(f, 2, 1, 0)[0]).toBeCloseTo(before, 3);
  });

  it('goes out with the lamp, and leaves nothing behind however often it is switched', async () => {
    const l = lamp(), f = await field([l]); for (let i = 0; i < 400; i++) { l.on = i % 2 === 1; f.update(0.1, new Map(), 1); }
    l.on = false; f.update(0.1, new Map(), 1); expect(Math.abs(light(f, 2, 1, 0)[0])).toBeLessThan(1e-3);
  });

  it('lets go of a lamp that moves, and takes it up again where it comes to rest', async () => {
    const l = lamp(), other = lamp({ x: 30 }), f = await field([l, other]); l.x = 12; f.update(0.1, new Map(), 1); expect(light(f, 0, 1, 0)[0]).toBeLessThan(1e-3);
    for (let i = 0; i < 15; i++) f.update(0.1, new Map(), 1); f.update(0.1, new Map(), 1);
    expect(light(f, 12, 1, 0)[0]).toBeGreaterThan(0.01);
  });

  it('dims everything together in a blackout', async () => { const f = await field([lamp()]); f.update(0.1, new Map(), 0.2); expect(f.intensity).toBe(0.2); });
});
