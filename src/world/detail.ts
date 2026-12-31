import * as THREE from 'three';

/**
 * How finely the world is built. Set once, before the first map: phones cannot draw the two million triangles
 * a frame that a computer can, whatever the resolution. Everything keeps its shape, its place and its colours;
 * only what is too small to see on a phone goes.
 */
export const DETAIL = {
  lite: false,
  /** Real lamps at once, at most. Every lit pixel pays for each of them. */
  lamps: 99,
  /** Pictures on walls and signs are drawn at this share of their size. */
  paper: 1,
  /** At how much of the usual distance trees, machines and people already show their coarser version. The quality sets it, on a computer only. */
  reach: 1,
  /** How many times larger a telescope shows things: from far away they then need the detail of close by. */
  zoom: 1,
};
/** The share of the usual distance at which something may turn coarse, in this frame. */
export const reachNow = () => DETAIL.reach * DETAIL.zoom;
export function goLite() { DETAIL.lite = true; DETAIL.lamps = 6; DETAIL.paper = 0.5; }

/** Points closer together than this are joined: a share of the object, so a gun stays finer than a crane. */
const SHARE = 1 / 95, MOST = 0.045;
export const joinOf = (size: number) => Math.min(MOST, size * SHARE);

/**
 * Joins points that lie within `cell` of each other and drops the triangles that vanish. Works in place on a shape
 * with or without an index, and leaves it without one. False when nothing at all is left of it.
 */
export function simplify(g: THREE.BufferGeometry, cell: number): boolean {
  const pos = g.attributes.position as THREE.BufferAttribute, n = pos.count, idx = g.index?.array, count = idx?.length ?? n;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox!, sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z, thin = Math.min(...[sx, sy, sz].filter((v) => v > 1e-5), 1e9);
  if (Math.max(sx, sy, sz) < cell * 1.2) return false;
  // A thin plate or rod keeps its thickness, or it would lie in the wall behind it
  const c = Math.min(cell, thin * 0.55), inv = 1 / c, ox = b.min.x - c / 2, oy = b.min.y - c / 2, oz = b.min.z - c / 2;
  let size = 16; while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), cells = new Int32Array(n * 3), group = new Int32Array(n), sum = new Float64Array(n * 3), many = new Int32Array(n), p = pos.array;
  let made = 0;
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], u = Math.floor((x - ox) * inv), v = Math.floor((y - oy) * inv), w = Math.floor((z - oz) * inv);
    let h = Math.imul(u, 73856093) ^ Math.imul(v, 19349663) ^ Math.imul(w, 83492791); h ^= h >>> 15;
    let at = h & (size - 1), k = table[at];
    while (k >= 0 && (cells[k * 3] !== u || cells[k * 3 + 1] !== v || cells[k * 3 + 2] !== w)) k = table[(at = (at + 1) & (size - 1))];
    if (k < 0) { table[at] = k = made++; cells[k * 3] = u; cells[k * 3 + 1] = v; cells[k * 3 + 2] = w; }
    group[i] = k; many[k]++; sum[k * 3] += x; sum[k * 3 + 1] += y; sum[k * 3 + 2] += z;
  }
  const keep: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const u = idx ? idx[i] : i, v = idx ? idx[i + 1] : i + 1, w = idx ? idx[i + 2] : i + 2, a = group[u], q = group[v], r = group[w];
    if (a !== q && q !== r && r !== a) keep.push(u, v, w);
  }
  if (!keep.length) return false;
  if (keep.length === count && !idx) return true;
  for (const [name, at] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const s = at.itemSize, from = at.array, to = new (from.constructor as Float32ArrayConstructor)(keep.length * s);
    if (name === 'position') keep.forEach((v, i) => { const k = group[v]; for (let e = 0; e < 3; e++) to[i * 3 + e] = sum[k * 3 + e] / many[k]; });
    else keep.forEach((v, i) => { for (let e = 0; e < s; e++) to[i * s + e] = from[v * s + e]; });
    g.setAttribute(name, new THREE.BufferAttribute(to, s, at.normalized));
  }
  g.setIndex(null); g.boundingBox = g.boundingSphere = null;
  return true;
}

/**
 * Lets triangles share the points they have in common. A phone then works out about a fifth of the points, and
 * they take a fifth of the memory. Points count as the same when all they carry is the same, so creases stay sharp.
 */
export function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.index) return g;
  const list = Object.values(g.attributes) as THREE.BufferAttribute[], n = list[0].count; if (n < 4) return g;
  let size = 16; while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), first: number[] = [], index = n > 65535 ? new Uint32Array(n) : new Uint16Array(n), fine = Object.keys(g.attributes).map((k) => (k === 'position' ? 4096 : k === 'uv' ? 65536 : 128));
  const same = (a: number, b: number) => list.every((q, k) => { for (let e = 0, s = q.itemSize; e < s; e++) if (Math.round(q.array[a * s + e] * fine[k]) !== Math.round(q.array[b * s + e] * fine[k])) return false; return true; });
  for (let i = 0; i < n; i++) {
    let h = 17; list.forEach((q, k) => { for (let e = 0, s = q.itemSize; e < s; e++) h = Math.imul(h ^ Math.round(q.array[i * s + e] * fine[k]), 0x9e3779b1) ^ (h >>> 15); });
    let at = (h >>> 0) & (size - 1); while (table[at] >= 0 && !same(first[table[at]], i)) at = (at + 1) & (size - 1);
    if (table[at] < 0) { table[at] = first.length; first.push(i); }
    index[i] = table[at];
  }
  for (const [name, q] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const s = q.itemSize, to = new (q.array.constructor as Float32ArrayConstructor)(first.length * s); first.forEach((v, i) => { for (let e = 0; e < s; e++) to[i * s + e] = q.array[v * s + e]; });
    g.setAttribute(name, new THREE.BufferAttribute(to, s, q.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(first.length > 65535 || index instanceof Uint32Array === false ? index : new Uint16Array(index), 1));
  return g;
}

/** From this many metres on, a block of small things is drawn from its coarse copy. */
const FAR = 18, COARSE = 0.1;
/** With or without an index: only phones share the points of their blocks. */
const corners = (g: THREE.BufferGeometry) => (g.index ?? g.attributes.position).count;
/** Two versions of every heavy block of a map, and the one that suits the distance. */
export class Blocks {
  private pairs: { near: THREE.Mesh; far: THREE.Mesh; ball: THREE.Sphere; until: number }[] = [];
  private ball = new THREE.Sphere();
  private from = FAR;

  constructor(scene: THREE.Object3D) {
    const own = scene.userData.coarse as number | undefined; if (!DETAIL.lite && !own) return; // A computer needs this only on a map that asks for it
    if (!DETAIL.lite) this.from = own!; const cell = DETAIL.lite ? COARSE : COARSE * 0.7;
    const list: THREE.Mesh[] = []; scene.traverse((o) => { if (o instanceof THREE.Mesh && o.type === 'Mesh' && !(o instanceof THREE.InstancedMesh) && !(o instanceof THREE.SkinnedMesh) && !Array.isArray(o.material) && o.material.userData.dull && corners(o.geometry) > 9000) list.push(o); });
    for (const near of list) {
      const g = near.geometry.clone(); if (!simplify(g, cell)) { g.dispose(); continue; }
      if (corners(g) > corners(near.geometry) * 0.7) { g.dispose(); continue; }
      const far = new THREE.Mesh(weld(g), near.material); far.matrixAutoUpdate = near.matrixAutoUpdate; far.matrix.copy(near.matrix); far.layers.mask = near.layers.mask; far.receiveShadow = near.receiveShadow; far.castShadow = near.castShadow; far.userData = { coarse: true, noShadow: near.userData.noShadow }; far.visible = false;
      if (!near.geometry.boundingSphere) near.geometry.computeBoundingSphere();
      near.parent!.add(far); this.pairs.push({ near, far, ball: near.geometry.boundingSphere!, until: near.userData.until ?? Infinity });
    }
  }

  update(eye: THREE.Vector3) {
    for (const { near, far, ball, until } of this.pairs) {
      const from = this.from * reachNow();
      const away = this.ball.copy(ball).applyMatrix4(near.matrixWorld).distanceToPoint(eye), on = far.visible ? away > from - 2 : away > from; // Not back and forth on the line
      far.visible = on && away < until; near.visible = !on;
    }
  }
}
