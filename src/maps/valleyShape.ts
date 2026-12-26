import { clamp, lerp, seeded, smooth } from '../world/random';
import { noise, ridge } from './mountainShape';

/**
 * The valley under the relay: forest, the old road, the power station, the way down to the railway. North is -z.
 * Everything walked on is at y 0; the slopes on both sides and the cliff behind the start do the rest.
 */
export const NORTH = -339, SOUTH = 6;
/** z, west edge, east edge. Straight lines in between. */
const EDGES: [number, number, number][] = [
  [8, -13, 13], [-8, -15, 15], [-24, -23, 21], [-76, -24, 23], [-88, -26, 26], [-262, -26, 26], [-270, -23, 23], [-318, -21, 21], [-328, -26, 26], [NORTH - 8, -26, 26],
];
export function edgesAt(z: number): { west: number; east: number } {
  if (z >= EDGES[0][0]) return { west: EDGES[0][1], east: EDGES[0][2] };
  for (let i = 1; i < EDGES.length; i++) {
    const [z0, w0, e0] = EDGES[i - 1], [z1, w1, e1] = EDGES[i];
    if (z >= z1) { const t = clamp((z0 - z) / (z0 - z1), 0, 1); return { west: lerp(w0, w1, t), east: lerp(e0, e1, t) }; }
  }
  const [, west, east] = EDGES[EDGES.length - 1]; return { west, east };
}

/** The stream crosses from side to side. Shallow: anybody can wade it, and it drowns out their steps. */
export const streamZ = (x: number) => -54 + Math.sin(x * 0.13 + 0.6) * 2.4 + Math.sin(x * 0.31) * 0.7;
export const STREAM_HALF = 1.7;
export const inStream = (x: number, z: number) => Math.abs(z - streamZ(x)) / STREAM_HALF;
/** The trail everybody uses through the trees, the lorry road, and the path down to the railway. */
export const TRAIL: [number, number][] = [[0, 1], [-2, -8], [-4, -18], [1, -30], [6, -42], [3, -54], [-3, -64], [-6, -74], [-1, -84]];
export const ROAD: [number, number][] = [[-40, -80], [-24, -84], [-8, -88], [-1, -97], [0, -110], [0, -130], [0, -156]];
export const DOWN: [number, number][] = [[0, -260], [-3, -274], [5, -290], [-4, -306], [2, -320], [0, -334]];
/** How far a place is from a line of points. */
export function away(x: number, z: number, line: readonly [number, number][]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return best;
}
/** Paved: the yard, the hall and the platform. */
export const YARD = { z0: -153, z1: -263 }, PLATFORM = -331;
export const paved = (z: number) => (z < YARD.z0 && z > YARD.z1) || z < PLATFORM;

/** Height of the ground. 0 between the edges, give or take what nobody could trip over. */
export function groundAt(x: number, z: number): number {
  const { west, east } = edgesAt(z), d = Math.max(0, west - x, x - east), bump = (noise(x * 0.4, z * 0.4) - 0.5) * 0.07 * (paved(z) ? 0 : 1);
  const bed = z < -44 && z > -64 ? -0.34 * smooth(1.35, 0.45, inStream(x, z)) : 0;
  if (!d && z > NORTH) return bump + bed;
  if (z <= NORTH) return -0.5 * smooth(0, 0.4, NORTH - z) - smooth(9, 60, NORTH - z) * 34 * (0.8 + 0.4 * noise(x * 0.05, z * 0.05)) + smooth(6, 60, d) * smooth(9, 40, NORTH - z) * 14; // The line, then the river far below
  const n = ridge(x * 0.021 + 7, z * 0.021), crag = noise(x * 0.17, z * 0.17);
  const open = smooth(0, 26, z - NORTH); // The slopes come down to the railway, or they would end there like a cut cake
  return bump + bed * smooth(3, 0, d) + (smooth(0, 5, d) * (1.1 + crag * 1.9) + smooth(3, 58, d) * (9 + n * 34)) * open - 0.5 * smooth(2, 0, z - NORTH) * smooth(0, 3, d);
}

export interface Trunk { x: number; z: number; scale: number; kind: number; turn: number }
/** Trees people walk between. Off the paths, clear of `keep` (x, z, radius), and never closer than two people side by side. */
export function trunks(keep: readonly [number, number, number][]): Trunk[] {
  const r = seeded(4021), out: Trunk[] = [];
  const plant = (z0: number, z1: number, count: number, apart: number) => {
    let left = count;
    for (let i = 0; i < count * 60 && left > 0; i++) {
      const z = lerp(z0, z1, r()), { west, east } = edgesAt(z), x = lerp(west + 0.4, east - 0.4, r());
      if (away(x, z, TRAIL) < 1.9 || away(x, z, ROAD) < 4.6 || away(x, z, DOWN) < 2.1 || (z < -40 && z > -66 && inStream(x, z) < 1.7)) continue;
      if (noise(x * 0.09 + 2, z * 0.09) < 0.3 || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr) || out.some((t) => Math.hypot(t.x - x, t.z - z) < apart)) continue;
      out.push({ x, z, scale: 0.8 + r() * 0.42, kind: Math.floor(r() * 3), turn: r() * 6.283 }); left--;
    }
  };
  plant(-7, -78, 118, 2.9); plant(-80, -148, 34, 3.6); plant(-266, -328, 92, 2.9);
  return out;
}

/** The forest nobody can reach: up both slopes and along the top of them. */
export function slopeTrees(count: number): { x: number; y: number; z: number; scale: number }[] {
  const r = seeded(77), out: { x: number; y: number; z: number; scale: number }[] = [], cells = new Map<string, { x: number; z: number }[]>();
  for (let i = 0; i < count * 12 && out.length < count; i++) {
    const z = 30 - r() * 430, { west, east } = edgesAt(z), d = 1.2 + r() ** 1.5 * 72, x = r() < 0.5 ? west - d : east + d; if ((z > 6 && Math.abs(x) < 40) || (z < NORTH + 3 && z > NORTH - 9)) continue; // The cliff, and the railway
    const key = `${Math.floor(x / 3)},${Math.floor(z / 3)}`, near = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => cells.get(`${Math.floor(x / 3) + a},${Math.floor(z / 3) + b}`) ?? []));
    if (near.some((t) => Math.hypot(t.x - x, t.z - z) < 1.9 + d * 0.02)) continue;
    (cells.get(key) ?? cells.set(key, []).get(key)!).push({ x, z }); out.push({ x, y: groundAt(x, z) - 0.25, z, scale: 0.8 + r() ** 1.3 * 0.8 });
  }
  return out;
}

/** Runs of wall along the edges, as few as will do. Centre, width and depth. */
export function edgeWalls(step = 2, thick = 2.5): { x: number; z: number; w: number; d: number }[] {
  const out: { x: number; z: number; w: number; d: number }[] = [];
  for (const s of [-1, 1]) {
    const at = (z: number) => { const a = edgesAt(z), b = edgesAt(z - step); return Math.round((s < 0 ? Math.max(a.west, b.west) : Math.min(a.east, b.east)) * 2) / 2; };
    let from = SOUTH + 6, x = at(from), last = x;
    const push = (to: number, next: number) => { const wide = thick + Math.max(Math.abs(next - x), Math.abs(last - x)); out.push({ x: x + (s * wide) / 2, z: (from + to) / 2, w: wide, d: from - to + 0.02 }); };
    for (let z = from - step; z > NORTH - 6; z -= step) { const next = at(z); if (next === x) continue; push(z, next); from = z; last = x; x = next; }
    push(NORTH - 6, x);
  }
  return out;
}
