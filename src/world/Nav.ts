import type { CollisionWorld } from './Collision';

export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
export interface Spot { x: number; z: number }

const BODY = 0.45, EDGE = 0.6;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

/** Walkable grid baked from the collision boxes. Call `rebuild` after a door opens or shuts. */
export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private blocked: Uint8Array;

  constructor(private world: CollisionWorld, readonly bounds: Bounds, readonly cell = 0.75) {
    this.cols = Math.ceil((bounds.maxX - bounds.minX) / cell);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.rebuild();
  }

  rebuild() {
    this.blocked.fill(0);
    const { minX, minZ } = this.bounds, c = this.cell;
    if (this.world.ground) for (let i = 0; i < this.blocked.length; i++) { const s = this.spot(i); if (!this.world.onGround(s.x, s.z, EDGE)) this.blocked[i] = 1; }
    for (const b of this.world.boxes) {
      if (!b.enabled || b.walkable || b.maxY < this.world.level + 0.46 || b.minY > this.world.level + 1.8) continue;
      const x0 = Math.max(0, Math.ceil((b.minX - BODY - minX) / c - 0.5));
      const x1 = Math.min(this.cols - 1, Math.floor((b.maxX + BODY - minX) / c - 0.5));
      const z0 = Math.max(0, Math.ceil((b.minZ - BODY - minZ) / c - 0.5));
      const z1 = Math.min(this.rows - 1, Math.floor((b.maxZ + BODY - minZ) / c - 0.5));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.blocked[z * this.cols + x] = 1;
    }
  }

  isFree(x: number, z: number): boolean {
    const i = this.index(x, z);
    return i >= 0 && !this.blocked[i];
  }

  private index(x: number, z: number): number {
    const cx = Math.floor((x - this.bounds.minX) / this.cell), cz = Math.floor((z - this.bounds.minZ) / this.cell);
    return cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows ? -1 : cz * this.cols + cx;
  }

  private spot(i: number): Spot {
    return {
      x: this.bounds.minX + ((i % this.cols) + 0.5) * this.cell,
      z: this.bounds.minZ + (Math.floor(i / this.cols) + 0.5) * this.cell,
    };
  }

  /** Closest free cell, so a body pressed against a wall can still plan a way out. */
  private nearestFree(x: number, z: number): number {
    const i = this.index(x, z);
    if (i >= 0 && !this.blocked[i]) return i;
    let best = -1, bestD = Infinity;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const j = this.index(x + dx * this.cell, z + dz * this.cell);
      if (j < 0 || this.blocked[j]) continue;
      const s = this.spot(j), d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) { best = j; bestD = d; }
    }
    return best;
  }

  walkable(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (this.cell * 0.5));
    for (let i = 1; i < n; i++) if (!this.isFree(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
    return true;
  }

  /** A* with the corners smoothed out. Empty when there is no way through. */
  find(ax: number, az: number, bx: number, bz: number): Spot[] {
    const from = this.nearestFree(ax, az), to = this.nearestFree(bx, bz);
    if (from < 0 || to < 0) return [];
    if (this.walkable(ax, az, bx, bz) && this.isFree(bx, bz)) return [{ x: bx, z: bz }];
    const { cols, rows, blocked } = this;
    const g = new Float32Array(cols * rows).fill(Infinity);
    const prev = new Int32Array(cols * rows).fill(-1);
    const heap: [number, number][] = [];
    const tx = to % cols, tz = Math.floor(to / cols);
    const guess = (i: number) => Math.hypot((i % cols) - tx, Math.floor(i / cols) - tz);
    g[from] = 0;
    push(heap, [guess(from), from]);
    while (heap.length) {
      const [f, i] = pop(heap);
      if (i === to) break;
      if (f > g[i] + guess(i) + 1e-3) continue;
      const x = i % cols, z = Math.floor(i / cols);
      for (const [dx, dz, cost] of DIRS) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        const j = nz * cols + nx;
        if (blocked[j] || (dx && dz && (blocked[z * cols + nx] || blocked[nz * cols + x]))) continue;
        const ng = g[i] + cost;
        if (ng < g[j]) { g[j] = ng; prev[j] = i; push(heap, [ng + guess(j), j]); }
      }
    }
    if (prev[to] < 0 && to !== from) return [];
    const cells: Spot[] = [];
    for (let i = to; i >= 0; i = prev[i]) cells.push(this.spot(i));
    cells.reverse();
    const out: Spot[] = [];
    let at = cells[0];
    for (let i = 1; i < cells.length; i++) {
      if (i === cells.length - 1 || !this.walkable(at.x, at.z, cells[i + 1].x, cells[i + 1].z)) { out.push(cells[i]); at = cells[i]; }
    }
    // Pressed against something: step clear of it first, or the way on may lead straight through it.
    if (out.length && !this.isFree(ax, az)) out.unshift(cells[0]);
    return out.length ? out : [cells[0]];
  }
}

function push(h: [number, number][], v: [number, number]) {
  let i = h.push(v) - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p][0] <= h[i][0]) break;
    [h[p], h[i]] = [h[i], h[p]];
    i = p;
  }
}

function pop(h: [number, number][]): [number, number] {
  const top = h[0], last = h.pop()!;
  if (h.length) {
    h[0] = last;
    for (let i = 0; ;) {
      let m = i;
      const l = i * 2 + 1, r = l + 1;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (r < h.length && h[r][0] < h[m][0]) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i], h[m]];
      i = m;
    }
  }
  return top;
}
