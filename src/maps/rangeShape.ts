/** The proving ground as numbers: walls, doors, the platform in the middle and how high people stand. No graphics. */
import { solidsOf } from '../world/army';

export type Slab = readonly [x: number, y: number, z: number, w: number, h: number, d: number];

/** From the middle to a straight wall, to where the cut corner begins, and how high the walls are. */
export const HALF = 44, CUT = 22, WALL = 9;
/** Every door is this wide and high, with a tunnel this deep behind it. */
export const DOOR = { w: 5, h: 4, deep: 8 };
/** The platform: half its width, its height, how high the parapet stands on it, and how high in its openings: too high to walk over, low enough to see the field from the middle. */
export const DECK = { half: 5.5, y: 2.8, rail: 1, low: 0.5, thick: 0.34 };
/** The parapet is five plates to a side, every second one low. */
export const PLATE = 2.2, plateHigh = (i: number) => (i % 2 ? DECK.low : DECK.rail);
/** The two stairs, on the east and the west side. */
export const STAIR = { half: 1.2, steps: 14, rise: 0.2, run: 0.42 };
export const FOOT = DECK.half + STAIR.steps * STAIR.run;

export interface DoorSpot {
  no: number;
  /** Middle of the opening, on the ground. */
  x: number; z: number;
  /** Which way the tunnel goes from there. */
  dx: number; dz: number;
}
/** Turns a place a quarter of the way round, clockwise seen from above. */
const quarter = (x: number, z: number, k: number): [number, number] => { for (let i = 0; i < k; i++) [x, z] = [-z, x]; return [x + 0, z + 0]; };

/** Like the hours on a clock seen from above, with 12 and 1 at the far end. */
export const DOORS: readonly DoorSpot[] = [0, 1, 2, 3].flatMap((k) => ([[-9, -HALF, 12], [9, -HALF, 1], [33, -30, 2]] as const).map(([x0, z0, no]) => {
  const [x, z] = quarter(x0, z0, k), [dx, dz] = quarter(0, -1, k); return { no: ((no % 12) + k * 3 - 1 + 12) % 12 + 1, x, z, dx, dz };
})).sort((a, b) => a.no - b.no);

const STEP = (HALF - CUT) / 8;
/** Everything solid that belongs to the place itself. The doors are not in it. */
export function walls(): Slab[] {
  const out: Slab[] = [], t = 2.4;
  for (let k = 0; k < 4; k++) {
    /** A box given by its edges on the far side, turned to where it belongs. */
    const put = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => { const [ax, az] = quarter(x0, z0, k), [bx, bz] = quarter(x1, z1, k); out.push([(ax + bx) / 2, y0, (az + bz) / 2, Math.abs(ax - bx), y1 - y0, Math.abs(az - bz)]); };
    /** A tunnel: two sides, a roof, an end. `x` is its middle and `z` its mouth. */
    const tunnel = (x: number, z: number, side: number, top: number) => {
      for (const e of [-1, 1]) { const a = x + e * DOOR.w / 2, b = a + e * side; put(Math.min(a, b), Math.max(a, b), 0, top, z - DOOR.deep - 0.8, z); }
      put(x - DOOR.w / 2, x + DOOR.w / 2, DOOR.h, top, z - DOOR.deep - 0.8, z); put(x - DOOR.w / 2, x + DOOR.w / 2, 0, DOOR.h, z - DOOR.deep - 0.8, z - DOOR.deep);
    };
    const e = DOOR.w / 2 + 0.6;
    for (const x of [-9, 9]) tunnel(x, -HALF, 0.6, WALL);
    for (const [a, b] of [[-CUT - 2, -9 - e], [-9 + e, 9 - e], [9 + e, CUT + 2]]) put(a, b, 0, WALL, -HALF - t, -HALF);
    for (let i = 0; i < 8; i++) { // The cut corner, in steps, so what stops a bullet is exactly what is seen
      const x0 = CUT + i * STEP, front = -(HALF + CUT - x0 - STEP / 2); put(x0, x0 + STEP, 0, WALL + [0, 1.1, 0.4, 0, 0, 0.7, 1.4, 0.3][i], -HALF - t, i === 3 || i === 4 ? -30 - DOOR.deep - 0.8 : front);
    }
    tunnel(33, -30, 2, 6.6);
  }
  return out;
}

const inDeck = (x: number, z: number) => Math.abs(x) <= DECK.half && Math.abs(z) <= DECK.half;
/** How high people stand at a place. */
export function floorAt(x: number, z: number): number {
  if (inDeck(x, z)) return DECK.y;
  const out = Math.abs(x) - DECK.half; if (Math.abs(z) > STAIR.half || out >= STAIR.steps * STAIR.run) return 0;
  return DECK.y - Math.floor(out / STAIR.run + 1) * STAIR.rise; // The top step lies one below the platform
}
/** What people stand on: the platform and every step. These are not obstacles. */
export function floors(): Slab[] {
  const out: Slab[] = [[0, 0, 0, DECK.half * 2, DECK.y, DECK.half * 2]];
  for (const e of [-1, 1]) for (let i = 0; i < STAIR.steps - 1; i++) out.push([e * (DECK.half + (i + 0.5) * STAIR.run), 0, 0, STAIR.run, DECK.y - (i + 1) * STAIR.rise, STAIR.half * 2]);
  return out;
}
/** What people hide behind up there, and the sides of the stairs. */
export function rails(): Slab[] {
  const { half, y, thick } = DECK, out: Slab[] = [], m = half - thick / 2, w = 1.5 * PLATE - STAIR.half;
  for (const e of [-1, 1]) {
    for (let i = 0; i < 5; i++) out.push([(i - 2) * PLATE, y, e * m, PLATE, plateHigh(i), thick]);
    for (const q of [-1, 1]) { out.push([e * m, y, q * 2 * PLATE, thick, DECK.rail, PLATE], [e * m, y, q * (STAIR.half + w / 2), thick, DECK.low, w]); for (let i = 0; i < STAIR.steps; i += 2) out.push([e * (half + (i + 1) * STAIR.run), 0, q * (STAIR.half + 0.09), STAIR.run * 2, y - (i + 1) * STAIR.rise + 0.9, 0.18]); }
  }
  return out;
}
/** Whether a place on the ground is inside the walls, `gap` metres away from them. */
export const within = (x: number, z: number, gap = 0) => Math.abs(x) < HALF - gap && Math.abs(z) < HALF - gap && Math.abs(x) + Math.abs(z) < HALF + CUT - gap * 1.415;

/** What stands on the field: kind, place, quarter turns. Nothing nearer to the platform than 6 m, or people would hide under the player. */
export type Cover = readonly [kind: 'wall' | 'barrier' | 'carrier' | 'container' | 'sandbags' | 'hedgehog' | 'ammoStack' | 'truck' | 'fieldGun', x: number, z: number, turn: number];
export const COVER: readonly Cover[] = [
  ['wall', -15, -17, 0], ['wall', 14, -19, 0], ['wall', 20, -4, 1], ['wall', 19, 13, 1], ['wall', 2.5, 20, 0], ['wall', -13, 18, 0], ['wall', -21, 5, 1], ['wall', -19.5, -7, 1],
  ['barrier', -2, -19, 0], ['barrier', 1.2, -26, 0], ['barrier', 26.5, -14, 1], ['barrier', 29, 3, 1], ['barrier', 12, 28, 0], ['barrier', -3.5, 28, 0], ['barrier', -29, -2.5, 1], ['barrier', -28, 14, 1], ['barrier', 24, 22, 0], ['barrier', -23, -20, 1],
  ['barrier', 0.5, -34.5, 0], ['barrier', 35, 1, 1], ['barrier', -1, 35, 0], ['barrier', -35, -1, 1], ['sandbags', 13.5, 13.5, 0], ['sandbags', -15.5, 10.5, 1],
  ['carrier', 21.5, -28, 1], ['carrier', -24, 27, 0], ['truck', -22, -33, 0], ['fieldGun', 30, 19.5, 2],
  ['container', -39.2, 0, 1], ['container', 39.2, 0, 1], ['container', 0, -39.6, 0], ['container', 0, 39.6, 0],
  ['ammoStack', 14, 36, 0], ['ammoStack', -39.5, 17.5, 1], ['hedgehog', -9, -29, 0], ['hedgehog', 9.6, -13.5, 1], ['hedgehog', 23, 31, 0], ['hedgehog', -30, -16.5, 1], ['hedgehog', 25, 7.5, 0], ['hedgehog', -7, 14, 1], ['hedgehog', 15.5, 20.5, 0], ['hedgehog', -14.5, 29, 0],
];
const OWN: Partial<Record<Cover[0], readonly [number, number, number]>> = { wall: [3.6, 2.1, 0.44], barrier: [2.6, 1.05, 0.7], container: [6.1, 2.6, 2.44] };
/** The boxes of one piece of cover. */
export function coverSolids([kind, x, z, turn]: Cover): Slab[] {
  const own = OWN[kind]; if (own) return [[x, 0, z, turn % 2 ? own[2] : own[0], own[1], turn % 2 ? own[0] : own[2]]];
  return solidsOf(kind === 'truck' ? 'truckStands' : kind, x, z, turn * Math.PI / 2) as unknown as Slab[];
}
