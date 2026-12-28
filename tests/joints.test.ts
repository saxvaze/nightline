import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Body, COURIER, Fall, GUARDS, HEAVY, KNEEL, READY, RUN, type Look, type Pose } from '../src/entities/figures';
import type { Strain } from '../src/entities/joints';

/** A body without its skin: bones are all a fall needs. */
function bare(look: Look, pose: Pose): Body {
  const bones = new Proxy({} as Record<string, THREE.Bone>, { get: (t, n: string) => (t[n] ??= new THREE.Bone()) }), b = Object.assign(Object.create(Body.prototype), { bones, look }) as Body; b.pose(pose); return b;
}
/** The same chance every time. */
function dice(seed: number) { let s = seed * 7919 + 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const KEYS = ['shoulder', 'elbow', 'hip', 'knee', 'behind'] as const;
const worst = (a: Strain, b: Strain) => Object.fromEntries(KEYS.map((k) => [k, Math.max(a[k], b[k])])) as unknown as Strain;

function die(seed: number, look: Look, power: number, thrown = false) {
  const r = dice(seed); r(); vi.spyOn(Math, 'random').mockImplementation(r);
  const run = r() < 0.4, way = r() * 6.28, from = r() * 6.28, v = run ? 6.5 : r() * 4, pose = run ? RUN : r() < 0.25 ? KNEEL : READY;
  const f = new Fall(bare(look, pose), { x: Math.sin(way) * v, z: Math.cos(way) * v, y: thrown ? 3 : undefined }, { x: Math.sin(from), z: Math.cos(from) }, { x: r() < 0.5 ? -0.1 : 0.1, y: 1.28 }, power, thrown);
  const all: Strain[] = []; let rest = f.strain()[0], quick = 0; const b = f.body.bones, was = new THREE.Vector3();
  for (let i = 0; i < 300; i++) { was.copy(b.handL.position); f.update(1 / 60, () => true); const [l, q] = f.strain(); rest = worst(l, q); all.push(rest); if (i > 200) quick = Math.max(quick, was.distanceTo(b.handL.position) * 60); }
  return { all, rest, quick, body: f.body };
}
const SHOW = !!(import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SHOW;
const LOTS = Array.from({ length: 120 }, (_, i) => i + 1);
afterEach(() => { vi.restoreAllMocks(); });

describe('somebody who falls dead', () => {
  it.each([['the courier', COURIER, 1.15, false], ['a guard', GUARDS[0], 1, false], ['the heavy', HEAVY, 1, false], ['somebody thrown', GUARDS[1], 1, true]] as const)('%s never bends a joint the wrong way', (_, look, power, thrown) => {
    const runs = LOTS.map((s) => die(s, look, power, thrown)), share = (k: keyof Strain, most: number) => runs.flatMap((r) => r.all).filter((q) => q[k] > most).length / (runs.length * 300), end = (k: keyof Strain) => Math.max(...runs.map((r) => r.rest[k]));
    if (SHOW) console.log(_, KEYS.map((k) => `${k}: end ${end(k).toFixed(0)}, bad ends ${runs.filter((r) => r.rest[k] > 12).length}/${runs.length}, bad moments ${(share(k, 15) * 100).toFixed(1)}%`).join('\n  '), 'still moving', runs.filter((r) => r.quick > 0.3).length);
    for (const k of KEYS) { expect(end(k), k).toBeLessThan(12); expect(share(k, 15), k).toBeLessThan(0.02); }
  });
});
