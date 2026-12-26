import * as THREE from 'three';
import type { Box, P3 } from './Collision';
import type { Lamp } from './LightPool';

/** What a thing breaks like: picks its splinters, its sound and what is left behind. */
export type BreakKind = 'pane' | 'bottle' | 'lamp' | 'screen' | 'sign' | 'plastic' | 'wood' | 'ice' | 'pot';

export interface Breakable {
  kind: BreakKind;
  /** Middle, and full width, height and depth, square to the world. */
  at: P3; size: P3;
  /** Pistol shots it takes. A pane usually takes 3 (cracks first), a bottle 1. */
  hits: number;
  /** Its own mesh, hidden when it breaks. Never something inside a Batcher: that cannot be hidden. */
  mesh?: THREE.Object3D;
  /** Which one, when `mesh` is an InstancedMesh. Many bottles are then one draw call. */
  index?: number;
  /** Solid box that opens up when it breaks. */
  box?: Box;
  /** Lamp that goes out with it. Lamps with `matters` stay on. */
  lamp?: Lamp;
  color?: THREE.ColorRepresentation;
  /** Lets weather in once it is open: the direction it blows, into the room. Panes on the train do this by themselves. */
  draught?: P3;
  /** Anything else that should happen. */
  onBreak?: () => void;
  broken?: boolean;
  /** Pistol shots taken so far. The game keeps this. */
  taken?: number;
}

/** Bigger things that suffer in steps instead of vanishing: a car smokes, a machine sparks and goes dark. */
export interface Thing {
  kind: 'car' | 'vending' | 'crate' | 'bin';
  /** Every solid box that belongs to it. */
  boxes: Box[];
  /** Where a car smokes from (its bonnet), or where a machine drops its cans. Guessed from the boxes when left out. */
  mouth?: P3;
}

/**
 * Everything on a map that can be shot to pieces, apart from the windows and surfaces that the game
 * recognises by itself from their material. Maps only list things here; the game does the breaking.
 * Parked cars, vending machines and crates are recognised too: list a `thing` only when the guess is wrong.
 */
export class Breakables {
  readonly list: Breakable[] = [];
  readonly things: Thing[] = [];
  add(b: Breakable): Breakable { this.list.push(b); return b; }
  thing(t: Thing): Thing { this.things.push(t); return t; }
}

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** One hit worth `power` pistol shots. Says what it did to the thing; at the last one it is out of the world. */
export function strike(b: Breakable, power: number, nav?: { rebuild(): void }): 'none' | 'crack' | 'break' {
  if (b.broken) return 'none';
  b.taken = (b.taken ?? 0) + power;
  if (b.taken < b.hits - 0.05) return 'crack';
  b.broken = true;
  if (b.mesh instanceof THREE.InstancedMesh && b.index !== undefined) { b.mesh.setMatrixAt(b.index, GONE); b.mesh.instanceMatrix.needsUpdate = true; }
  else if (b.mesh) b.mesh.visible = false;
  if (b.lamp && !b.lamp.matters) b.lamp.on = false;
  if (b.box?.enabled) { b.box.enabled = false; nav?.rebuild(); }
  b.onBreak?.();
  return 'break';
}
