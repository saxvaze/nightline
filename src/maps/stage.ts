import * as THREE from 'three';
import { Batcher } from '../world/Batcher';
import type { Breakables } from '../world/breakables';
import type { Box, CollisionWorld } from '../world/Collision';
import type { Lamp, LightPool } from '../world/LightPool';
import type { Materials } from '../world/materials';
import { PadField } from '../world/pads';
import { Sculpt } from '../world/sculpt';
import { ScreenWall } from '../world/screens';

type Ground = NonNullable<CollisionWorld['ground']>[number];

/**
 * One place on a map where the world moves and the player does not. Everything that belongs to it,
 * drawn or solid, goes through here, so the whole place can slide past together.
 */
export class Stage {
  readonly group = new THREE.Group();
  readonly b = new Batcher();
  /** Small things that puddles need not show. */
  readonly trim = new Batcher();
  /** What nobody gets near: never cut into blocks, no shadows. */
  readonly far = new Batcher();
  readonly props = new Sculpt();
  /** Sculpted detail too small to be missed in a puddle or a shadow. */
  readonly fine = new Sculpt();
  readonly wall = new ScreenWall();
  readonly small: THREE.Object3D[] = [];
  readonly ground: Ground[] = [];
  /** Pieces that stand wholly above the floor, to hide while they are far overhead. A group of their own: `Blocks` switches the meshes in it by distance. */
  readonly high = new THREE.Group();
  solid = true;
  private sets = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4[]; colors: THREE.Color[]; made: ((mesh: THREE.InstancedMesh, i: number) => void)[]; spin: boolean; mesh?: THREE.InstancedMesh }>();
  private boxes: Box[] = [];
  private lamps: Lamp[] = [];
  private fields: { pads: PadField; mesh: THREE.Object3D | null; on: boolean }[] = [];
  private hung = false;

  constructor(private world: CollisionWorld, private lights: LightPool, readonly breakables?: Breakables) {}

  /** Same arguments as `CollisionWorld.add`. */
  add(...a: Parameters<CollisionWorld['add']>): Box { const box = this.world.add(...a); this.boxes.push(box); return box; }
  lamp(l: Lamp): Lamp { this.lamps.push(l); return this.lights.add(l); }
  floor(minX: number, maxX: number, minZ: number, maxZ: number) { this.ground.push({ minX, maxX, minZ, maxZ }); }
  screen(...a: Parameters<ScreenWall['add']>) { this.hung = true; this.wall.add(...a); }

  /** A set of boost pads that is switched on and off together. */
  field(on = true): PadField {
    const pads = new PadField(this.props, this, { add: (l) => this.lamp(l) });
    this.fields.push({ pads, mesh: null, on });
    return pads;
  }
  switch(pads: PadField, on: boolean) { const f = this.fields.find((q) => q.pads === pads)!; f.on = on; if (f.mesh) f.mesh.visible = on; }
  livePads() { return this.solid ? this.fields.filter((f) => f.on).map((f) => f.pads) : []; }

  /**
   * One of many alike that must turn or break by itself: lamp heads, fan blades, panes. One draw call for each `name`.
   * `made` gets the mesh and the number, for `breakables`.
   */
  many(name: string, geo: () => THREE.BufferGeometry, mat: THREE.Material, at: THREE.Matrix4, color: THREE.ColorRepresentation = 0xffffff, made: (mesh: THREE.InstancedMesh, i: number) => void = () => {}, spin = false) {
    let q = this.sets.get(name); if (!q) this.sets.set(name, (q = { geo: geo(), mat, at: [], colors: [], made: [], spin }));
    q.at.push(at); q.colors.push(new THREE.Color(color)); q.made.push(made);
  }
  private turned = new THREE.Matrix4();
  /** Turns the fans. */
  update(time: number) {
    if (!this.group.visible) return;
    for (const { mesh, at, spin } of this.sets.values()) if (spin && mesh) { at.forEach((m, i) => mesh.setMatrixAt(i, this.turned.makeRotationY(time * (i % 3 === 2 ? 1.6 : 6 + (i % 4))).premultiply(m))); mesh.instanceMatrix.needsUpdate = true; }
  }

  build(mats: Materials) {
    this.props.into(this.b, mats.model); this.fine.into(this.trim, mats.model);
    const small = this.trim.build(34); this.small.push(small); small.traverse((o) => { o.userData.noShadow = true; });
    const far = this.far.build(); far.traverse((o) => { o.userData.noShadow = true; }); this.group.add(far);
    const main = this.b.build(34), box = new THREE.Box3(); this.group.add(main, small, this.high);
    for (const o of [...main.children]) if (box.setFromObject(o).min.y > -3) this.high.add(o);
    for (const q of this.sets.values()) { const mesh = (q.mesh = new THREE.InstancedMesh(q.geo, q.mat, q.at.length)); q.at.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, q.colors[i]); q.made[i](mesh, i); }); mesh.userData.noShadow = true; this.group.add(mesh); this.high.add(mesh); }
    if (this.hung) this.group.add(this.wall.build());
    for (const f of this.fields) { f.mesh = f.pads.build(); f.mesh.visible = f.on; this.group.add(f.mesh); }
  }

  /** Puts the place at an offset from where it was built. */
  move(x: number, y: number, z: number) {
    const p = this.group.position, dx = x - p.x, dy = y - p.y, dz = z - p.z;
    if (!dx && !dy && !dz) return;
    p.set(x, y, z);
    for (const b of this.boxes) { b.minX += dx; b.maxX += dx; b.minY += dy; b.maxY += dy; b.minZ += dz; b.maxZ += dz; }
    for (const g of this.ground) { g.minX += dx; g.maxX += dx; g.minZ += dz; g.maxZ += dz; }
    for (const l of this.lamps) { l.x += dx; l.y += dy; l.z += dz; }
  }

  /** `solid` is whether people can stand on it and be stopped by it. Returns true when that changed. */
  set(visible: boolean, solid: boolean): boolean {
    if (this.group.visible !== visible) { this.group.visible = visible; for (const l of this.lamps) l.on = visible; }
    if (this.solid === solid) return false;
    this.solid = solid; for (const b of this.boxes) b.enabled = solid;
    return true;
  }
}
