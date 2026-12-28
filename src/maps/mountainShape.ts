import { clamp, lerp, smooth } from '../world/random';

/**
 * The lie of the land around the relay station. The floor people walk on is flat (y 0) everywhere between the two
 * edges. The climb is told by everything outside them: the slope on the right, the drop on the left, and a
 * valley that sinks as you walk north (`climb`).
 */
export const NORTH = -262, SOUTH = 5.2;
/** z, west edge, east edge. Straight lines in between. */
const EDGES: [number, number, number][] = [
  [8, -24, 22], [-30, -22, 20], [-38, -12, 12], [-43, -12, 12], [-50, -23, 22], [-92, -23, 22], [-98, -11, 14], [-103, -11, 14],
  [-109, -19, 20], [-131, -19, 20], [-138, -5, 5], [-149, -5, 5], [-157, -25, 22], [-199, -25, 22], [-206, -14, 16], [-210, -14, 16], [-216, -22, 22], [NORTH - 6, -22, 22],
];
export function edgesAt(z: number): { west: number; east: number } {
  for (let i = 1; i < EDGES.length; i++) {
    const [z0, w0, e0] = EDGES[i - 1], [z1, w1, e1] = EDGES[i];
    if (z >= z1) { const t = clamp((z0 - z) / (z0 - z1), 0, 1); return { west: lerp(w0, w1, t), east: lerp(e0, e1, t) }; }
  }
  const [, west, east] = EDGES[EDGES.length - 1];
  return { west, east };
}
/** The frozen lake: middle and half axes. */
export const ICE = { x: -2, z: -178, rx: 21.5, rz: 20.5 };
/** Below 1 is ice. The shore wobbles. */
export const iceEdge = (x: number, z: number) => { const a = Math.atan2(z - ICE.z, x - ICE.x); return Math.hypot((x - ICE.x) / ICE.rx, (z - ICE.z) / ICE.rz) * (1 + Math.sin(a * 5 + 1) * 0.035 + Math.sin(a * 11) * 0.02); };

const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
export function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), u), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}
export const ridge = (x: number, y: number) => { let a = 0, k = 0.55, f = 1; for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1); a += n * n * k; k *= 0.48; f *= 2.1; } return a; };

/** Sharp ridges with gullies running down from them: each finer layer only bites where the one above it is high. */
function peaks(x: number, y: number, fine = 4) {
  const wx = noise(x * 1.7 + 5, y * 1.7) - 0.5, wy = noise(x * 1.7, y * 1.7 + 9) - 0.5; let a = 0, k = 0.56, f = 1, w = 1;
  for (let i = 0; i < fine; i++) { let n = 1 - Math.abs(noise((x + wx * 0.5) * f + i * 7.3, (y + wy * 0.5) * f) * 2 - 1); n *= n; a += n * k * w; w = clamp(n * 1.5, 0.12, 1); k *= 0.4; f *= 2.13; }
  return a;
}

/** Where the cliff on the valley side breaks off: close to the edge, so the valley can be seen over it. */
const cliffAt = (z: number, west: number) => Math.min(west - 1.5 - Math.max(0, Math.sin(z * 0.11)) * 1.6, -20.8);
/** Drifts too shallow to trip over, so the snow is never a sheet of paper. */
const ripple = (x: number, z: number) => (noise(x * 0.35, z * 0.35) - 0.5) * 0.05;

/** Height of the ground near the path. Exactly the walking floor inside the edges, give or take a ripple. */
export function groundAt(x: number, z: number): number {
  const { west, east } = edgesAt(z), out = Math.max(0, west - x, x - east, (z - SOUTH) * 1.0, NORTH - z);
  if (!out) return ripple(x, z) * smooth(0.98, 1.06, iceEdge(x, z));
  if (z > SOUTH) return z < 13 ? -1.15 : -1.15 - smooth(13, 60, z) * (26 + 30 * noise(x * 0.03, z * 0.03)); // The railway cutting
  // North of the terrace the whole shelf falls away, slopes and all.
  if (z < NORTH) return groundAt(x, NORTH) - smooth(0.8, 26, NORTH - z) * 130 * (0.8 + 0.4 * noise(x * 0.06, z * 0.06));
  if (x > east) {
    const d = x - east, n = ridge(x * 0.03 + 3, z * 0.03), crag = noise(x * 0.2, z * 0.2);
    return smooth(0, 5, d) * (2.2 + crag * 2.4) + smooth(2, 46, d) * (15 + n * 46) - smooth(50, 85, d) * 150;
  }
  // Valley side: a crag wherever there is room for one, a low bank of snow, then nothing.
  const d = west - x, cliff = cliffAt(z, west), room = Math.max(0, west - cliff - 3.2), fall = cliff - x, crag = noise(x * 0.24 + 9, z * 0.24);
  return smooth(0, 3.5, d) * (0.3 + Math.min(7, room * 1.1) * (0.55 + crag * 0.8)) - smooth(-0.5, 42, fall) * 150 * (0.75 + 0.5 * noise(x * 0.07, z * 0.07)) - smooth(0, 3, fall) * 2;
}

/** How far the valley has dropped away once you have walked to `z`. */
export const climb = (z: number) => smooth(-20, -250, z) * 80;

/** Valley floor, the far range, and the shoulders of this mountain. Height before `climb`. */
export function farHeight(x: number, z: number): number {
  const n = peaks(x * 0.0043 + 4, z * 0.0043), m = peaks(x * 0.0066 + 11, z * 0.0066, 3), small = noise(x * 0.03, z * 0.03) * 10;
  const near = Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(x - 5) - 62), Math.max(0, Math.abs(z + 128) - 150)) / 50);
  // Across the valley: dark foothills first, then the high range behind them
  const hills = smooth(-300, -430, x) * smooth(-620, -470, x) * (24 + m * 120), west = -78 + small + smooth(-430, -700, x) * (70 + n * 430) + hills - 26 * Math.exp(-(((x + 270) / 80) ** 2));
  const east = -40 + small + smooth(70, 380, x) * (60 + n * 330 + m * 60);
  const south = smooth(120, 520, z) * (n * 230 + m * 50), north = smooth(-400, -690, z) * (20 + n * 330) + smooth(-330, -470, z) * smooth(-640, -500, z) * m * 90;
  // The higher, the more broken: buttresses and notches, or a summit is a cone
  const all = lerp(west, east, smooth(-60, 90, x)) + south + north, tall = smooth(20, 260, all), notch = 1 - Math.abs(noise(x * 0.021 + 40, z * 0.021) * 2 - 1), tooth = 1 - Math.abs(noise(x * 0.049, z * 0.049 + 40) * 2 - 1);
  return lerp(all + tall * ((notch - 0.55) * 74 + (tooth - 0.5) * 34), -230, near);
}

/** Runs of invisible wall that follow the edges, as few as will do. Centre, width and depth of each. */
export function edgeWalls(step = 2, thick = 2.5): { x: number; z: number; w: number; d: number; side: 'west' | 'east' }[] {
  const out: { x: number; z: number; w: number; d: number; side: 'west' | 'east' }[] = [];
  for (const side of ['west', 'east'] as const) {
    const s = side === 'west' ? -1 : 1;
    // The inner of the two ends, so a slanted edge never leaves a gap.
    const at = (z: number) => Math.round((s < 0 ? Math.max(edgesAt(z).west, edgesAt(z - step).west) : Math.min(edgesAt(z).east, edgesAt(z - step).east)) * 2) / 2;
    let from = SOUTH + 6, x = at(from), last = x;
    for (let z = from - step; z > NORTH - 8; z -= step) {
      const next = at(z);
      if (next === x) continue;
      const wide = thick + Math.max(Math.abs(next - x), Math.abs(last - x)); // Reaches both neighbours, whichever way the edge turns
      out.push({ x: x + (s * wide) / 2, z: (from + z) / 2, w: wide, d: from - z + 0.02, side }); from = z; last = x; x = next;
    }
    const wide = thick + Math.abs(last - x);
    out.push({ x: x + (s * wide) / 2, z: (from + NORTH - 8) / 2, w: wide, d: from - NORTH + 8, side });
  }
  return out;
}
