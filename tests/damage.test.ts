import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Batcher } from '../src/world/Batcher';
import { Breakables, strike } from '../src/world/breakables';
import { CollisionWorld } from '../src/world/Collision';
import { HitSurface, paneIn, type Mask } from '../src/world/hitSurface';
import { SURF, Sculpt } from '../src/world/sculpt';
import { GlassBook, bodyOf, bonnet, skinOfSurf } from '../src/world/damage';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const model = new THREE.MeshStandardMaterial(), wallMat = new THREE.MeshStandardMaterial();

/** A round pillar of rubber inside a square box, and a wall behind it. */
function room() {
  const b = new Batcher(), s = new Sculpt(), root = new THREE.Group();
  s.rod(SURF.rubber, 0x112233, 0, 1, 0, 0.5, 2, { seg: 32 }); s.into(b, model);
  b.box(wallMat, 0, 0, -5, 10, 4, 1);
  root.add(b.build(20)); root.updateMatrixWorld(true);
  return root;
}

describe('What a shot really touches', () => {
  it('finds the round surface inside the box, and says what it is made of', () => {
    const hit = new HitSurface(room()).cast(v(0.3, 1, 5), v(0, 0, -1), 0, 20)!;
    expect(hit.point.z).toBeCloseTo(0.4, 1);
    expect(hit.normal.x).toBeGreaterThan(0.4);
    expect(hit.surf).toBeCloseTo(SURF.rubber[0], 3);
    expect(skinOfSurf(hit.surf)).toBe('rubber');
  });

  it('goes past the pillar to the wall, and finds nothing when it looks too short a way', () => {
    const h = new HitSurface(room());
    expect(h.cast(v(0.8, 1, 5), v(0, 0, -1), 0, 20)!.mat).toBe(wallMat);
    expect(h.cast(v(0.8, 1, 5), v(0, 0, -1), 0, 6)).toBeNull();
    expect(h.cast(v(0, 1, 5), v(0, 0, 1), 0, 20)).toBeNull();
  });

  it('follows a place that has slid away', () => {
    const root = room(); root.position.set(30, 0, 0); root.updateMatrixWorld(true);
    const h = new HitSurface(root);
    expect(h.cast(v(30, 1, 5), v(0, 0, -1), 0, 20)!.point.x).toBeCloseTo(30, 3);
    root.position.set(60, 0, 0); root.updateMatrixWorld(true);
    expect(h.cast(v(30, 1, 5), v(0, 0, -1), 0, 20)).toBeNull();
    expect(h.cast(v(60, 1, 5), v(0, 0, -1), 0, 20)).not.toBeNull();
  });

  it('ignores what is hidden', () => {
    const root = room(), h = new HitSurface(root); root.visible = false;
    expect(h.cast(v(0, 1, 5), v(0, 0, -1), 0, 20)).toBeNull();
  });

  it('gathers the pieces that belong together, and only those', () => {
    const s = new Sculpt(), b = new Batcher(), root = new THREE.Group();
    s.plain = true; s.box(SURF.glass, 0xffffff, 0, 1, 0, 1, 1, 0.02); s.box(SURF.glass, 0xffffff, 1.5, 1, 0, 1, 1, 0.02); s.into(b, model); root.add(b.build()); root.updateMatrixWorld(true);
    const h = new HitSurface(root), t = h.cast(v(0.2, 1.1, 3), v(0, 0, -1), 0, 9)!, part = h.together(t, 3, 0.7);
    expect(part.length).toBe(2); // The front of the first pane and nothing else
    h.repaint(t.mesh, part, { surf: SURF.rubber, color: new THREE.Color(0, 0, 0) });
    expect(h.cast(v(0.2, 1.1, 3), v(0, 0, -1), 0, 9)!.surf).toBeCloseTo(SURF.rubber[0], 3);
    expect(h.cast(v(1.7, 1.1, 3), v(0, 0, -1), 0, 9)!.surf).toBeCloseTo(SURF.glass[0], 3);
  });
});

describe('Finding the window', () => {
  // Two panes side by side with a bar between them; a poster hangs in the right one.
  const w = 40, h = 20, bits = new Uint8Array(w * h);
  const fill = (x0: number, y0: number, x1: number, y1: number, k: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) bits[y * w + x] = k; };
  fill(2, 3, 18, 17, 1); fill(21, 3, 38, 17, 1); fill(28, 9, 33, 15, 0);
  const mask: Mask = { w, h, bits };

  it('gives the whole pane, whichever part of it was hit', () => {
    expect(paneIn(mask, 5, 5)).toEqual([2, 3, 18, 17]);
    expect(paneIn(mask, 17, 16)).toEqual([2, 3, 18, 17]);
    expect(paneIn(mask, 22, 10)).toEqual([21, 3, 38, 17]);
  });
  it('says so when it is not glass', () => { expect(paneIn(mask, 19, 10)).toBeNull(); expect(paneIn(mask, 0, 0)).toBeNull(); });
  it('repeats like the texture does', () => { expect(paneIn(mask, 5 + w * 3, 5 - h)).toEqual([2 + w * 3, 3 - h, 18 + w * 3, 17 - h]); });
});

describe('Glass', () => {
  it('cracks first and bursts after three to five pistol shots', () => {
    const book = new GlassBook(), id = book.key('a', 1, 2, 3);
    const seen: string[] = []; for (let i = 0; i < 8; i++) seen.push(book.hit(id, 1, 1.6));
    const at = seen.indexOf('burst'); expect(at).toBeGreaterThanOrEqual(2); expect(at).toBeLessThanOrEqual(4);
    expect(seen.slice(0, at).every((s) => s === 'crack')).toBe(true); expect(seen.slice(at + 1).every((s) => s === 'open')).toBe(true);
  });
  it('gives way sooner to a shotgun, and small panes sooner than big ones', () => {
    const shots = (power: number, area: number) => { const b = new GlassBook(); let n = 1; while (b.hit('w', power, area) !== 'burst') n++; return n; };
    expect(shots(3, 1.6)).toBeLessThan(shots(1, 1.6)); expect(shots(1, 0.2)).toBeLessThan(shots(1, 4));
  });
  it('keeps neighbours apart', () => {
    const b = new GlassBook(); expect(b.key('a', 1, 2, 3)).not.toBe(b.key('a', 1.9, 2, 3)); expect(b.key('a', 1, 2, 3)).toBe(b.key('a', 1.001, 2, 2.999));
  });
});

describe('Listed things', () => {
  it('break once, open their box, tell the paths and put out their lamp', () => {
    const world = new CollisionWorld(), list = new Breakables(); let built = 0, told = 0;
    const box = world.add(0, 0, 0, 1, 1, 1), lamp = { x: 0, y: 1, z: 0, color: 0xffffff, power: 1, range: 1, on: true }, mesh = new THREE.Object3D();
    const b = list.add({ kind: 'pane', at: v(0, 0.5, 0), size: v(1, 1, 0.05), hits: 3, box, lamp, mesh, onBreak: () => { told++; } }), nav = { rebuild: () => { built++; } };
    expect([strike(b, 1, nav), strike(b, 1, nav), box.enabled, strike(b, 1, nav), strike(b, 1, nav)]).toEqual(['crack', 'crack', true, 'break', 'none']);
    expect([box.enabled, mesh.visible, lamp.on, built, told]).toEqual([false, false, false, 1, 1]);
  });
  it('never puts out a lamp that matters', () => {
    const lamp = { x: 0, y: 1, z: 0, color: 0xffffff, power: 1, range: 1, on: true, matters: 3 };
    strike({ kind: 'lamp', at: v(0, 0, 0), size: v(1, 1, 1), hits: 1, lamp }, 1); expect(lamp.on).toBe(true);
  });
  it('take one bottle out of many', () => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), model, 3), m = new THREE.Matrix4(); for (let i = 0; i < 3; i++) mesh.setMatrixAt(i, m);
    strike({ kind: 'bottle', at: v(0, 0, 0), size: v(1, 1, 1), hits: 1, mesh, index: 1 }, 1);
    mesh.getMatrixAt(1, m); expect(m.elements[0]).toBe(0); mesh.getMatrixAt(2, m); expect(m.elements[0]).toBe(1); expect(mesh.visible).toBe(true);
  });
});

describe('Cars', () => {
  it('are taken as one thing, and smoke from the end without the cabin', () => {
    const w = new CollisionWorld(), body = w.add(0, 0, 0, 1.8, 0.9, 4.4, { kind: 'metal' }), cabin = w.add(0, 0.9, 0.6, 1.5, 0.5, 2, { kind: 'metal' }); w.add(6, 0, 0, 1, 1, 1, { kind: 'metal' });
    expect(new Set(bodyOf(cabin, w.boxes))).toEqual(new Set([body, cabin]));
    const at = bonnet([body, cabin]); expect(at.z).toBeLessThan(-1); expect(at.y).toBeCloseTo(0.9, 1);
  });
});
