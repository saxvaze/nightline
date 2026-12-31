import type { CollisionWorld } from './Collision';

export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
export interface Spot { x: number; z: number }

const BODY = 0.45, EDGE = 0.6, STAIR = 0.5,
  /** The side of something people stand on is a wall from here on up. Two steps of a stair are less. */
  HIGH = 0.9;
/** To the side, onward, and how far that is. */
const STEPS = [1, 0, 1, -1, 0, 1, 0, 1, 1, 0, -1, 1, 1, 1, 1.414, 1, -1, 1.414, -1, 1, 1.414, -1, -1, 1.414];
/** `Math.hypot` guards against numbers that never occur here, and that took most of the time of a search. */
const away = (x: number, z: number) => Math.sqrt(x * x + z * z);

/** Walkable grid baked from the collision boxes. Call `rebuild` after a door opens or shuts. */
export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private blocked: Uint8Array;
  /** Which cells hang together. Between two with different numbers there is no way, and nobody has to search the whole map to find that out. */
  private region: Int32Array;
  private sorted = false;
  /** Kept from search to search. `seen` says in which one a cell was last reached, so nothing has to be wiped. */
  private g: Float32Array;
  private prev: Int32Array;
  private seen: Uint32Array;
  private round = 0;
  private heap = new Heap();

  /** How high people stand in each cell, on maps with something to climb. Null where everything is on one level. */
  private height: Float32Array | null = null;

  /** `floor` says how high people stand at a place. Between cells more than `STAIR` apart in height there is no way. */
  constructor(private world: CollisionWorld, readonly bounds: Bounds, readonly cell = 0.75, floor?: (x: number, z: number) => number) {
    this.cols = Math.ceil((bounds.maxX - bounds.minX) / cell);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
    const n = this.cols * this.rows; this.blocked = new Uint8Array(n); this.region = new Int32Array(n); this.g = new Float32Array(n); this.prev = new Int32Array(n); this.seen = new Uint32Array(n);
    if (floor) this.height = Float32Array.from({ length: n }, (_, i) => { const s = this.spot(i); return floor(s.x, s.z); });
    this.rebuild();
  }

  rebuild() {
    this.blocked.fill(0); this.sorted = false;
    const { minX, minZ } = this.bounds, c = this.cell;
    if (this.world.ground) for (let i = 0; i < this.blocked.length; i++) { const s = this.spot(i); if (!this.world.onGround(s.x, s.z, EDGE)) this.blocked[i] = 1; }
    const { fence } = this.world; if (fence) for (let i = 0; i < this.blocked.length; i++) { const s = this.spot(i); if (fence(s.x, s.z) < EDGE) this.blocked[i] = 1; }
    for (const b of this.world.boxes) {
      if (!b.enabled || (b.walkable && !this.height) || (!this.height && (b.maxY < this.world.level + 0.46 || b.minY > this.world.level + 1.8))) continue;
      const x0 = Math.max(0, Math.ceil((b.minX - BODY - minX) / c - 0.5));
      const x1 = Math.min(this.cols - 1, Math.floor((b.maxX + BODY - minX) / c - 0.5));
      const z0 = Math.max(0, Math.ceil((b.minZ - BODY - minZ) / c - 0.5));
      const z1 = Math.min(this.rows - 1, Math.floor((b.maxZ + BODY - minZ) / c - 0.5));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * this.cols + x, h = this.height; if (!h || (b.maxY >= h[i] + (b.walkable ? HIGH : 0.46) && b.minY <= h[i] + 1.8)) this.blocked[i] = 1; }
    }
  }

  /** Whether one can step from one cell to its neighbour, as far as height goes. */
  private level(i: number, j: number) { return !this.height || Math.abs(this.height[i] - this.height[j]) <= STAIR; }

  /** Numbers the regions. Four neighbours are enough: a step across a corner needs both cells beside it free. */
  private sort() {
    const { cols, rows, blocked, region } = this, todo = this.prev; region.fill(0); this.sorted = true;
    for (let start = 0, id = 0; start < region.length; start++) {
      if (blocked[start] || region[start]) continue;
      let n = 1; todo[0] = start; region[start] = ++id;
      while (n) {
        const i = todo[--n], x = i % cols;
        if (x > 0 && !blocked[i - 1] && !region[i - 1] && this.level(i, i - 1)) { region[i - 1] = id; todo[n++] = i - 1; }
        if (x < cols - 1 && !blocked[i + 1] && !region[i + 1] && this.level(i, i + 1)) { region[i + 1] = id; todo[n++] = i + 1; }
        if (i >= cols && !blocked[i - cols] && !region[i - cols] && this.level(i, i - cols)) { region[i - cols] = id; todo[n++] = i - cols; }
        if (i < cols * (rows - 1) && !blocked[i + cols] && !region[i + cols] && this.level(i, i + cols)) { region[i + cols] = id; todo[n++] = i + cols; }
      }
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

  /** Closest free cell, so a body pressed against a wall can still plan a way out. On the same level, or it would be led to the foot of the wall somebody leans on. */
  private nearestFree(x: number, z: number): number {
    const i = this.index(x, z);
    if (i >= 0 && !this.blocked[i]) return i;
    let best = -1, bestD = Infinity;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const j = this.index(x + dx * this.cell, z + dz * this.cell);
      if (j < 0 || this.blocked[j] || (i >= 0 && !this.level(i, j))) continue;
      const s = this.spot(j), d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) { best = j; bestD = d; }
    }
    return best;
  }

  walkable(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (this.cell * 0.5));
    let last = this.index(ax, az);
    for (let i = 1; i <= n; i++) {
      const j = this.index(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
      if (i < n && (j < 0 || this.blocked[j])) return false;
      if (this.height && last >= 0 && j >= 0 && !this.level(last, j)) return false;
      last = j;
    }
    return true;
  }

  /** A* with the corners smoothed out. Empty when there is no way through. */
  find(ax: number, az: number, bx: number, bz: number): Spot[] {
    const from = this.nearestFree(ax, az), to = this.nearestFree(bx, bz);
    if (from < 0 || to < 0) return [];
    if (this.walkable(ax, az, bx, bz) && this.isFree(bx, bz)) return [{ x: bx, z: bz }];
    if (!this.sorted) this.sort();
    if (this.region[from] !== this.region[to]) return [];
    const { cols, rows, blocked, g, prev, seen, heap } = this, round = ++this.round, tx = to % cols, tz = Math.floor(to / cols);
    seen[from] = round; g[from] = 0; prev[from] = -1; heap.size = 0;
    heap.push(away((from % cols) - tx, Math.floor(from / cols) - tz), from);
    while (heap.size) {
      const f = heap.cost[0], i = heap.pop();
      if (i === to) break;
      const x = i % cols, z = Math.floor(i / cols), gi = g[i]; if (f > gi + away(x - tx, z - tz) + 1e-3) continue;
      for (let k = 0; k < 24; k += 3) {
        const dx = STEPS[k], dz = STEPS[k + 1], nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        const j = nz * cols + nx;
        if (blocked[j] || (dx && dz && (blocked[z * cols + nx] || blocked[nz * cols + x]))) continue;
        if (this.height && (!this.level(i, j) || (dx && dz && (!this.level(i, z * cols + nx) || !this.level(i, nz * cols + x))))) continue;
        const ng = gi + STEPS[k + 2];
        if (seen[j] !== round || ng < g[j]) { seen[j] = round; g[j] = ng; prev[j] = i; heap.push(ng + away(nx - tx, nz - tz), j); }
      }
    }
    if (seen[to] !== round) return [];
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

/** The cheapest first. Two plain lists instead of one of pairs, or every search would leave thousands of them to be cleared away. */
class Heap {
  readonly cost: number[] = [];
  private cell: number[] = [];
  size = 0;

  push(cost: number, cell: number) {
    const c = this.cost, h = this.cell; let i = this.size++;
    while (i > 0) { const p = (i - 1) >> 1; if (c[p] <= cost) break; c[i] = c[p]; h[i] = h[p]; i = p; }
    c[i] = cost; h[i] = cell;
  }

  pop(): number {
    const c = this.cost, h = this.cell, top = h[0], n = --this.size;
    if (n) {
      const cost = c[n], cell = h[n]; let i = 0;
      for (;;) {
        let m = i * 2 + 1; if (m >= n) break;
        if (m + 1 < n && c[m + 1] < c[m]) m++;
        if (c[m] >= cost) break;
        c[i] = c[m]; h[i] = h[m]; i = m;
      }
      c[i] = cost; h[i] = cell;
    }
    return top;
  }
}
