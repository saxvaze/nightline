import type { P3 } from './Collision';

/** Ground that rises and falls: heights on a square grid, straight lines between them. People walk on it, and it stops shots and looks. */
export class Land {
  readonly cols: number; readonly rows: number; private h: Float32Array;
  /** The highest point, so that a look over everything costs nothing. */
  readonly top: number;
  /** Highest point of each block of `BLOCK` cells and the ones next to it: over that nothing has to be asked. */
  private tops: Float32Array; private wide: number; private deep: number;

  constructor(readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, readonly cell: number, shape: (x: number, z: number) => number) {
    this.cols = Math.round((bounds.maxX - bounds.minX) / cell) + 1; this.rows = Math.round((bounds.maxZ - bounds.minZ) / cell) + 1;
    this.h = new Float32Array(this.cols * this.rows); this.wide = Math.ceil(this.cols / BLOCK); this.deep = Math.ceil(this.rows / BLOCK); this.tops = new Float32Array(this.wide * this.deep).fill(-1e6);
    let top = -Infinity;
    for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++) {
      const y = shape(bounds.minX + i * cell, bounds.minZ + j * cell); this.h[j * this.cols + i] = y; top = Math.max(top, y);
      for (const bj of new Set([Math.floor(j / BLOCK), Math.floor(Math.max(0, j - 1) / BLOCK)])) for (const bi of new Set([Math.floor(i / BLOCK), Math.floor(Math.max(0, i - 1) / BLOCK)])) { const b = bj * this.wide + bi; this.tops[b] = Math.max(this.tops[b], y); }
    }
    this.top = top;
  }

  /** How high the ground is. Beyond the grid it goes on as at the edge. */
  at(x: number, z: number): number {
    const { cols, rows, h } = this, fx = Math.min(cols - 1.0001, Math.max(0, (x - this.bounds.minX) / this.cell)), fz = Math.min(rows - 1.0001, Math.max(0, (z - this.bounds.minZ) / this.cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * cols + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + cols] * (1 - u) + h[k + cols + 1] * u) * v;
  }

  normal(x: number, z: number): P3 {
    const e = this.cell * 0.5, dx = (this.at(x + e, z) - this.at(x - e, z)) / (2 * e), dz = (this.at(x, z + e) - this.at(x, z - e)) / (2 * e), n = Math.sqrt(dx * dx + dz * dz + 1);
    return { x: -dx / n, y: 1 / n, z: -dz / n };
  }

  /** How far a line goes until it meets the ground, or -1. Whoever begins below it is not stopped. */
  meet(o: P3, d: P3, max: number): number {
    const size = this.cell * BLOCK, step = this.cell * 0.45, flat = Math.hypot(d.x, d.z);
    let t = 0, was = 0, above = o.y - this.at(o.x, o.z); if (above < 0) return -1;
    if (flat < 1e-6) { const s = d.y < 0 ? above / -d.y : -1; return s >= 0 && s <= max ? s : -1; }
    while (t < max) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (d.y >= 0 && y > this.top) return -1;
      // Over everything in this block: go straight to its far side
      const lx = (x - this.bounds.minX) / size, lz = (z - this.bounds.minZ) / size, bi = Math.floor(lx), bj = Math.floor(lz);
      let on = step;
      if (bi >= 0 && bj >= 0 && bi < this.wide && bj < this.deep) {
        const tx = d.x > 0 ? ((bi + 1 - lx) * size) / d.x : d.x < 0 ? ((lx - bi) * size) / -d.x : 1e9, tz = d.z > 0 ? ((bj + 1 - lz) * size) / d.z : d.z < 0 ? ((lz - bj) * size) / -d.z : 1e9, out = Math.min(tx, tz, max - t);
        if (Math.min(y, y + d.y * out) > this.tops[bj * this.wide + bi]) on = out + 1e-3;
      }
      was = t; t = Math.min(max, t + on);
      const gap = o.y + d.y * t - this.at(o.x + d.x * t, o.z + d.z * t);
      if (gap < 0) { let a = was, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o.y + d.y * m < this.at(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } return a; }
    }
    return -1;
  }
}
const BLOCK = 8;
