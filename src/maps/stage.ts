import * as THREE from 'three';
import { Batcher } from '../world/Batcher';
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
  readonly props = new Sculpt();
  readonly wall = new ScreenWall();
  readonly small: THREE.Object3D[] = [];
  readonly ground: Ground[] = [];
  solid = true;
  private boxes: Box[] = [];
  private lamps: Lamp[] = [];
  private fields: { pads: PadField; mesh: THREE.Object3D | null; on: boolean }[] = [];
  private hung = false;

  constructor(private world: CollisionWorld, private lights: LightPool) {}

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

  build(mats: Materials) {
    this.props.into(this.b, mats.model);
    const small = this.trim.build(34); this.small.push(small);
    this.group.add(this.b.build(34), small);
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
