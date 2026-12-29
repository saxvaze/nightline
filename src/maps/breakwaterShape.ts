/** The storm barrier as numbers: decks, walls, cover, the patrol boat and where the landing boats come in. No graphics. West (-x) is the open sea, east the bay. */
import { solidsOf } from '../world/army';

export type Slab = readonly [x: number, y: number, z: number, w: number, h: number, d: number];
/** How far below the deck the water lies. */
export const WATER = -5;

/** What people walk on, by its edges. All of it at height 0. */
export interface Deck { x0: number; x1: number; z0: number; z1: number }
export const DECKS = {
  halt: { x0: -9, x1: 14, z0: -34, z1: 16 }, road: { x0: -9, x1: 9, z0: -92, z1: -34 }, hall: { x0: -13, x1: 13, z0: -128, z1: -92 },
  walk: { x0: -6.5, x1: 6.5, z0: -186, z1: -128 }, yard: { x0: -20, x1: 20, z0: -262, z1: -186 }, last: { x0: -9, x1: 9, z0: -306, z1: -262 },
} as const satisfies Record<string, Deck>;
export type DeckName = keyof typeof DECKS;

/** The wall against the sea, and the lower one against the bay: high enough to stop feet, low enough to see over. */
export const RAIL = { h: 1.1, sea: 0.6, bay: 0.36 };
/** The carriages of the Nightline, on the bay side of the halt. */
export const TRAIN = { x0: 10.4, x1: 13.6, h: 3.4, cars: [4.6, -18], front: -33.4 };
/** The guard post: outside edges, wall, height of the roof, and the door on its east side. */
export const POST = { x0: -8.3, x1: -2.9, z0: -15.4, z1: -10, wall: 0.24, h: 2.7, door: { z: -12.6, w: 1.5, h: 2.15 }, rack: [-7.7, -12.7] as const };
/** The machine hall. The doors are in the middle of its two ends. */
export const HALL = { ...DECKS.hall, wall: 0.8, h: 9.4, door: { w: 4.4, h: 3.6 }, desk: [0, -111] as const, engines: [[-6.9, -110], [6.9, -110]] as const, columns: [-98.5, -121.5] };
/** The two gates on the side of the sea: where the leaf runs, from where to where, how high it is and how high it hangs. */
export const GATE = { x: -10.6, thick: 1.5, h: 9.2, up: 7.4, down: WATER - 0.4 };
export const SPANS = [{ z0: -183, z1: -131 }, { z0: -304, z1: -265 }] as const;
/** Pillars of the low walkway, every 11 m, left and right by turns. */
export const PIERS = [-134.5, -145.5, -156.5, -167.5, -179].map((z, i) => ({ x: i % 2 ? 1.9 : -2.1, z, w: 1.1, d: 2.4, h: 3.6 }));
/** The stranded patrol boat: middle, half width, bow (north) and stern, height of its deck, the bulwark on it, the cabin and the steps. */
export const PATROL = { x: -4, half: 2.36, bow: -231.4, stern: -217, y: 1.6, rail: 0.62, thick: 0.2, cabin: { z0: -228.4, z1: -225.8, half: 0.92, h: 2.3 }, steps: { n: 8, rise: 0.2, run: 0.36, half: 0.85 }, gun: [-4, -223.6] as const };
/** Where the landing boats come in: middle of the opening on the edge of the yard, and which way the sea is. */
export const BOATS = [{ x: 20, z: -201, out: 1 }, { x: -20, z: -236, out: -1 }, { x: 20, z: -250, out: 1 }] as const;
export const BOAT = { w: 4.6, long: 8.6 };
/** The travelling crane that spans the yard: middle of its legs, their feet, and how high its bridge runs. */
export const GANTRY = { x: 18.4, z: -218.6, w: 0.6, d: 4.6, h: 8.6 };
/** The wheel that closes the last gate by hand. */
export const WHEEL = { x: 0, z: -299.6 };

/** Everything solid that belongs to the place itself, except doors, gates and what people stand on. */
export function walls(): Slab[] {
  const out: Slab[] = [], put = (x0: number, x1: number, z0: number, z1: number, h: number, y = 0) => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) out.push([(x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, h, z1 - z0]); };
  const { sea, bay, h: rail } = RAIL, D = DECKS;
  // The parapets, with openings where boats land
  const side = (x: number, z0: number, z1: number, west: boolean) => {
    const t = west ? sea : bay, a = west ? x : x - t; let from = z0;
    for (const b of BOATS.filter((q) => Math.sign(q.out) === (west ? -1 : 1) && Math.abs(q.x - x) < 0.1 && q.z > z0 && q.z < z1).sort((p, q) => p.z - q.z)) { put(a, a + t, from, b.z - BOAT.w / 2, rail); from = b.z + BOAT.w / 2; } put(a, a + t, from, z1, rail);
  };
  for (const n of ['halt', 'road', 'walk', 'yard', 'last'] as const) { side(D[n].x0, D[n].z0, D[n].z1, true); if (n !== 'halt') side(D[n].x1, D[n].z0, D[n].z1, false); }
  put(D.halt.x1 - bay, D.halt.x1, D.halt.z0, D.halt.z1, rail); put(D.road.x1, D.halt.x1, D.halt.z0, D.halt.z0 + bay, rail); // Where the halt is wider than the road
  for (const [z, inner] of [[D.yard.z1, D.walk], [D.yard.z0 + bay, D.last]] as const) { put(D.yard.x0, inner.x0, z - bay, z, rail); put(inner.x1, D.yard.x1, z - bay, z, rail); }
  put(D.halt.x0, D.halt.x1, D.halt.z1, D.halt.z1 + 3, 7.5); put(D.last.x0, D.last.x1, D.last.z0 - 2, D.last.z0, 5.4); // Both ends
  put(TRAIN.x0, TRAIN.x1, TRAIN.front, D.halt.z1, TRAIN.h);
  // The guard post
  const p = POST, w = p.wall; put(p.x0, p.x0 + w, p.z0, p.z1, p.h); put(p.x0, p.x1, p.z0, p.z0 + w, p.h); put(p.x0, p.x1, p.z1 - w, p.z1, p.h); put(p.x1 - w, p.x1, p.z0, p.door.z - p.door.w / 2, p.h); put(p.x1 - w, p.x1, p.door.z + p.door.w / 2, p.z1, p.h);
  put(p.x1 - w, p.x1, p.door.z - p.door.w / 2, p.door.z + p.door.w / 2, p.h - p.door.h, p.door.h); put(p.x0 - 0.2, p.x1 + 0.7, p.z0 - 0.2, p.z1 + 0.2, 0.22, p.h);
  // The machine hall
  const g = HALL, e = g.door.w / 2; put(g.x0, g.x0 + g.wall, g.z0, g.z1, g.h); put(g.x1 - g.wall, g.x1, g.z0, g.z1, g.h); put(g.x0, g.x1, g.z0, g.z1, 0.4, g.h);
  for (const [a, b] of [[g.z0, g.z0 + g.wall], [g.z1 - g.wall, g.z1]]) { put(g.x0, -e, a, b, g.h); put(e, g.x1, a, b, g.h); put(-e, e, a, b, g.h - g.door.h, g.door.h); }
  for (const z of g.columns) for (const x of [-3.9, 3.9]) put(x - 0.4, x + 0.4, z - 0.4, z + 0.4, g.h);
  for (const q of PIERS) put(q.x - q.w / 2, q.x + q.w / 2, q.z - q.d / 2, q.z + q.d / 2, q.h);
  // The patrol boat: bulwark, open at the stern, and the cabin
  const b = PATROL, t = b.thick, y = b.y; put(b.x - b.half, b.x - b.half + t, b.bow, b.stern, b.rail, y); put(b.x + b.half - t, b.x + b.half, b.bow, b.stern, b.rail, y); put(b.x - b.half, b.x + b.half, b.bow, b.bow + t, b.rail, y);
  put(b.x - b.half, b.x - b.steps.half, b.stern - t, b.stern, b.rail, y); put(b.x + b.steps.half, b.x + b.half, b.stern - t, b.stern, b.rail, y); put(b.x - b.cabin.half, b.x + b.cabin.half, b.cabin.z0, b.cabin.z1, b.cabin.h, y);
  for (const e of [-1, 1]) for (const f of [-1, 1]) put(e * GANTRY.x - GANTRY.w / 2, e * GANTRY.x + GANTRY.w / 2, GANTRY.z + f * (GANTRY.d / 2 - 0.3) - 0.3, GANTRY.z + f * (GANTRY.d / 2 - 0.3) + 0.3, GANTRY.h);
  put(WHEEL.x - 0.55, WHEEL.x + 0.55, WHEEL.z - 0.4, WHEEL.z + 0.4, 1.05);
  return out;
}

/** Air over the water. It stops people and lets shots and looks through. */
export function air(): Slab[] {
  const out: Slab[] = [], far = 34, put = (x0: number, x1: number, z0: number, z1: number) => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) out.push([(x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 24, z1 - z0]); };
  for (const [n, d] of Object.entries(DECKS)) for (const e of [-1, 1] as const) {
    if (n === 'hall') { put(e < 0 ? -far : d.x1, e < 0 ? d.x0 : far, d.z0, d.z1); continue; }
    const edge = e < 0 ? d.x0 : d.x1, strip = (z0: number, z1: number, from: number) => put(e < 0 ? -far : from, e < 0 ? from : far, z0, z1); let from: number = d.z0;
    for (const b of BOATS.filter((q) => q.out === e && q.x === edge && q.z > d.z0 && q.z < d.z1).sort((p, q) => p.z - q.z)) { strip(from, b.z - BOAT.w / 2, edge); strip(b.z - BOAT.w / 2, b.z + BOAT.w / 2, edge + e * BOAT.long); from = b.z + BOAT.w / 2; } strip(from, d.z1, edge);
  }
  put(-far, far, DECKS.last.z0 - 10, DECKS.last.z0 - 2); put(-far, far, DECKS.halt.z1 + 3, DECKS.halt.z1 + 10); return out;
}

const within = (d: Deck, x: number, z: number, gap = 0) => x >= d.x0 + gap && x <= d.x1 - gap && z >= d.z0 + gap && z <= d.z1 - gap;
export const deckAt = (x: number, z: number): DeckName | null => (Object.keys(DECKS) as DeckName[]).find((n) => within(DECKS[n], x, z)) ?? null;
/** Under a roof. */
export const indoors = (x: number, z: number) => within(HALL, x, z) || (x > POST.x0 && x < POST.x1 && z > POST.z0 && z < POST.z1);
/** Where waves come over the barrier. Not under a roof, and not on the boats that are landing. */
export const wetAt = (x: number, z: number) => deckAt(x, z) !== null && !indoors(x, z);

/** How high people stand at a place. */
export function floorAt(x: number, z: number): number {
  const p = PATROL, dx = Math.abs(x - p.x); if (dx <= p.half && z >= p.bow && z <= p.stern) return p.y;
  const down = z - p.stern; if (dx <= p.steps.half && down > 0 && down < p.steps.n * p.steps.run) return Math.max(0, p.y - Math.floor(down / p.steps.run + 1) * p.steps.rise); return 0;
}
/** What people stand on: the decks, the boat and its steps. These are not obstacles. */
export function floors(): Slab[] {
  const p = PATROL, out: Slab[] = Object.values(DECKS).map((d): Slab => [(d.x0 + d.x1) / 2, WATER, (d.z0 + d.z1) / 2, d.x1 - d.x0, -WATER, d.z1 - d.z0]);
  out.push([p.x, 0, (p.bow + p.stern) / 2, p.half * 2, p.y, p.stern - p.bow]); for (let i = 0; i < p.steps.n - 1; i++) out.push([p.x, 0, p.stern + (i + 0.5) * p.steps.run, p.steps.half * 2, p.y - (i + 1) * p.steps.rise, p.steps.run]);
  return out;
}

/** What stands about: kind, place, quarter turns. With one turn the long side faces the sea, so there is a dry place behind it. */
export type CoverKind = 'container' | 'block' | 'barrier' | 'sandbags' | 'hull' | 'ammoStack' | 'truck' | 'hedgehog' | 'cabinets' | 'case';
export type Cover = readonly [kind: CoverKind, x: number, z: number, turn: number];
export const COVER: readonly Cover[] = [
  ['block', 1.6, 5, 1], ['block', -5, 6.6, 1], ['case', -5.4, -1.4, 0], ['barrier', 4.2, -7, 0], ['block', 2.4, -17, 1], ['barrier', -4.6, -21.5, 0], ['sandbags', 5.6, -26, 0], ['block', -3.4, -29.5, 1],
  ['container', 3.9, -39.5, 1], ['block', -4.6, -43.5, 1], ['barrier', 0, -48.5, 0], ['truck', 4.6, -55.5, 0], ['sandbags', -2.6, -55, 0], ['block', -4.2, -62.5, 1], ['barrier', 3.6, -65.5, 1], ['sandbags', 0, -70.5, 0], ['container', -4.4, -75.5, 1], ['block', 4.2, -76.5, 1], ['barrier', 0.4, -83, 0], ['ammoStack', 6.4, -86.5, 0], ['block', -5, -86, 1],
  ['case', 0, -99.5, 0], ['cabinets', -11.7, -100.5, 1], ['cabinets', 11.7, -119.5, 3], ['case', -10.8, -123.4, 0], ['case', 10.7, -96.6, 1], ['case', 0.2, -121.5, 0], ['sandbags', 0, -105, 0],
  ['barrier', 2.7, -140, 0], ['block', -4, -147.6, 1], ['barrier', 2.9, -162, 0], ['block', -4, -170, 1], ['barrier', 3.4, -181.6, 1],
  ['container', 9.5, -193.5, 1], ['container', -13, -196, 1], ['block', -1.2, -196.5, 1], ['barrier', 4, -205, 0], ['hull', -14.5, -209.5, 0], ['block', 13.4, -209.5, 1], ['sandbags', -6.5, -206.5, 0], ['container', 14, -223, 1], ['sandbags', 5.2, -215.5, 0], ['barrier', 5.4, -225.5, 1], ['block', -11.6, -224, 1], ['ammoStack', 10, -231.5, 1],
  ['block', 3.6, -235.5, 1], ['block', -12.4, -240.5, 1], ['hull', 11.8, -242, 0], ['container', -5, -243, 0], ['hedgehog', -15.6, -230, 0], ['block', 3.4, -249, 1], ['container', -13.4, -252.5, 1], ['sandbags', -3.8, -253, 0], ['hedgehog', 15.4, -257.6, 1], ['block', 8.8, -256, 1],
  ['block', -4, -268.5, 1], ['sandbags', 3.2, -271, 0], ['block', 3.8, -277.5, 1], ['barrier', -3.4, -281, 0], ['block', -4.2, -288, 1], ['sandbags', 3.4, -289.5, 0], ['block', 4.6, -297.5, 1], ['block', -5, -298, 1],
];
/** Width, height and depth while the long side runs along x. */
export const OWN: Partial<Record<CoverKind, readonly [number, number, number]>> = { container: [6.1, 2.6, 2.44], block: [3.4, 2, 1.05], barrier: [2.6, 1.05, 0.7], hull: [2.5, 2.1, 6.4], cabinets: [3.26, 2.16, 0.64], case: [1.7, 1.15, 1.2] };
/** The boxes of one piece of cover. */
export function coverSolids([kind, x, z, turn]: Cover): Slab[] {
  const own = OWN[kind]; if (own) return [[x, 0, z, turn % 2 ? own[2] : own[0], own[1], turn % 2 ? own[0] : own[2]]];
  return solidsOf(kind === 'truck' ? 'truckStands' : kind, x, z, turn * Math.PI / 2) as unknown as Slab[];
}
/** The boxes of the machines in the hall. */
export const machines = (): Slab[] => [...HALL.engines.map(([x, z]): Slab => [x, 0, z, 3.2, 0.87, 12]), ...HALL.engines.map(([x, z]): Slab => [x, 0.87, z, 2.3, 1.9, 9.6]), [HALL.desk[0], 0, HALL.desk[1], 3.2, 1.05, 0.9]];

/** Dry places to run to when the siren sounds: behind whatever is long enough and stands close enough to the way. */
export function refuges(): { x: number; z: number; low: boolean }[] {
  const out: { x: number; z: number; low: boolean }[] = [];
  for (const c of COVER) for (const [x, , z, w, h] of coverSolids(c).filter((q) => q[1] === 0 && q[4] >= 0.95 && q[5] >= 1.9)) out.push({ x: x + w / 2 + 0.85, z, low: h < 1.4 });
  for (const q of PIERS) out.push({ x: q.x + q.w / 2 + 0.85, z: q.z, low: false });
  return out.filter((q) => wetAt(q.x, q.z));
}
