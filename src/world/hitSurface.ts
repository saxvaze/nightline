import * as THREE from 'three';
import type { P3 } from './Collision';
import type { Surf } from './sculpt';

/** The exact place on a drawn surface that a line of fire meets. */
export interface Touch {
  dist: number; point: THREE.Vector3;
  /** Of the flat triangle, turned towards the shooter. */
  normal: THREE.Vector3;
  mesh: THREE.Mesh; mat: THREE.Material;
  /** Number of the triangle inside its mesh. */
  tri: number;
  /** Roughness from the `surf` attribute, which names the entry of `SURF`. -1 on everything else. */
  surf: number;
  color: THREE.Color;
}

/** Triangles are tested in runs of this many. Neighbours in a mesh are neighbours in the world, so runs stay small. */
const RUN = 48, GROUP = 16;

/** Boxes round every run of triangles of one mesh, and round every group of runs. */
interface Shape { mesh: THREE.Mesh; count: number; runs: Float32Array | null; groups: Float32Array; box: Float32Array }

const inv = new THREE.Matrix4(), O = new THREE.Vector3(), D = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), M3 = new THREE.Matrix3();

/** Surfaces that are only light in the air are not there for a bullet. */
function solid(mat: THREE.Material): boolean {
  if (mat.side === THREE.BackSide || mat.blending === THREE.AdditiveBlending) return false;
  return mat instanceof THREE.MeshStandardMaterial || (mat instanceof THREE.MeshBasicMaterial && !mat.transparent) || (mat instanceof THREE.ShaderMaterial && !mat.transparent && mat.depthWrite);
}

/**
 * Finds what is drawn where a bullet lands. The solid boxes decide what stops it; this only looks closer,
 * for the true point, the true slope and the material. Sorting a mesh takes a few milliseconds, so it is done
 * the first time somebody shoots near it, or beforehand by `warm`, one mesh a frame.
 */
export class HitSurface {
  private shapes: Shape[] = [];

  constructor(root: THREE.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !o.geometry.attributes.position || o.geometry instanceof THREE.InstancedBufferGeometry) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (solid(mat)) this.shapes.push({ mesh: o, count: (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, runs: null, groups: new Float32Array(0), box: new Float32Array(0) });
    });
  }

  /** Sorts the next mesh. Returns false when there is nothing left to do. */
  warm(eye?: P3): boolean {
    let best: Shape | null = null, near = Infinity;
    for (const s of this.shapes) {
      if (s.runs) continue;
      const g = s.mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      const b = g.boundingSphere!, d = eye ? Math.hypot(b.center.x - eye.x, b.center.z - eye.z) - b.radius : 0;
      if (d < near) { near = d; best = s; }
    }
    if (best) this.sort(best);
    return !!best;
  }

  private sort(s: Shape) {
    const g = s.mesh.geometry, p = g.attributes.position.array as Float32Array, idx = g.index?.array, step = g.attributes.position instanceof THREE.InterleavedBufferAttribute ? 0 : 3;
    const n = step ? Math.ceil(s.count / RUN) : 0, m = Math.ceil(n / GROUP), runs = (s.runs = new Float32Array(n * 6)), groups = (s.groups = new Float32Array(m * 6)), all = (s.box = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    const grow = (to: Float32Array, k: number, from: Float32Array, f: number) => { for (let a = 0; a < 3; a++) { if (from[f + a] < to[k + a]) to[k + a] = from[f + a]; if (from[f + a + 3] > to[k + a + 3]) to[k + a + 3] = from[f + a + 3]; } };
    for (let i = 0; i < m; i++) groups.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], i * 6);
    for (let r = 0; r < n; r++) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = r * RUN * 3, end = Math.min(s.count, (r + 1) * RUN) * 3; i < end; i++) {
        const k = (idx ? idx[i] : i) * 3, x = p[k], y = p[k + 1], z = p[k + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      const k = r * 6; runs[k] = x0; runs[k + 1] = y0; runs[k + 2] = z0; runs[k + 3] = x1; runs[k + 4] = y1; runs[k + 5] = z1;
      grow(groups, Math.floor(r / GROUP) * 6, runs, k); grow(all, 0, runs, k);
    }
  }

  private shown(o: THREE.Object3D | null): boolean { for (; o; o = o.parent) if (!o.visible) return false; return true; }

  /** The first surface between `from` and `to` metres along the line, or null. `d` has length 1. */
  cast(o: P3, d: P3, from: number, to: number): Touch | null {
    let best: Shape | null = null, tri = -1, limit = to;
    for (const s of this.shapes) {
      const e = s.mesh.matrixWorld.elements, still = e[0] === 1 && e[5] === 1 && e[10] === 1, moved = !still || e[12] !== 0 || e[13] !== 0 || e[14] !== 0;
      O.set(o.x, o.y, o.z); D.set(d.x, d.y, d.z);
      if (moved && still) { O.x -= e[12]; O.y -= e[13]; O.z -= e[14]; } else if (moved) { inv.copy(s.mesh.matrixWorld).invert(); O.applyMatrix4(inv); M3.setFromMatrix4(inv); D.applyMatrix3(M3); }
      if (!s.runs) { // Not looked at before: only worth sorting when the line comes near
        const g = s.mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        const c = A.copy(g.boundingSphere!.center).sub(O), t = Math.min(limit, Math.max(from, c.dot(D) / D.lengthSq()));
        if (c.addScaledVector(D, -t).length() > g.boundingSphere!.radius) continue;
        this.sort(s);
      }
      const ix = 1 / (D.x || 1e-12), iy = 1 / (D.y || 1e-12), iz = 1 / (D.z || 1e-12);
      const near = (b: Float32Array, k: number) => {
        let a = (b[k] - O.x) * ix, c = (b[k + 3] - O.x) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a;
        a = (b[k + 1] - O.y) * iy; c = (b[k + 4] - O.y) * iy; t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
        a = (b[k + 2] - O.z) * iz; c = (b[k + 5] - O.z) * iz; t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
        return t1 >= t0 - 1e-5 && t0 <= limit && t1 >= from;
      };
      if (!near(s.box, 0) || !this.shown(s.mesh)) continue;
      const g = s.mesh.geometry, p = g.attributes.position.array, idx = g.index?.array, both = (s.mesh.material as THREE.Material).side === THREE.DoubleSide, runs = s.runs!;
      for (let q = 0; q * 6 < s.groups.length; q++) {
        if (!near(s.groups, q * 6)) continue;
        for (let r = q * GROUP, last = Math.min(runs.length / 6, r + GROUP); r < last; r++) {
          if (!near(runs, r * 6)) continue;
          for (let i = r * RUN, end = Math.min(s.count, i + RUN); i < end; i++) {
            const a = (idx ? idx[i * 3] : i * 3) * 3, b = (idx ? idx[i * 3 + 1] : i * 3 + 1) * 3, c = (idx ? idx[i * 3 + 2] : i * 3 + 2) * 3;
            const ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2], fx = p[c] - p[a], fy = p[c + 1] - p[a + 1], fz = p[c + 2] - p[a + 2];
            const hx = D.y * fz - D.z * fy, hy = D.z * fx - D.x * fz, hz = D.x * fy - D.y * fx, det = ex * hx + ey * hy + ez * hz;
            if (both ? Math.abs(det) < 1e-12 : det < 1e-12) continue;
            const k = 1 / det, sx = O.x - p[a], sy = O.y - p[a + 1], sz = O.z - p[a + 2], u = (sx * hx + sy * hy + sz * hz) * k;
            if (u < 0 || u > 1) continue;
            const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, w = (D.x * qx + D.y * qy + D.z * qz) * k;
            if (w < 0 || u + w > 1) continue;
            const t = (fx * qx + fy * qy + fz * qz) * k;
            if (t >= from && t < limit) { limit = t; best = s; tri = i; }
          }
        }
      }
    }
    if (!best) return null;
    const { mesh } = best, g = mesh.geometry, i0 = this.vertex(g, tri, 0), surf = g.attributes.surf, color = new THREE.Color(1, 1, 1);
    this.corners(mesh, tri); N.copy(B).sub(A).cross(C.sub(A)).normalize(); if (N.x * d.x + N.y * d.y + N.z * d.z > 0) N.negate();
    const tint = g.attributes.color; if (tint) color.setRGB(tint.getX(i0), tint.getY(i0), tint.getZ(i0));
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material; if ('color' in mat && mat.color instanceof THREE.Color) color.multiply(mat.color);
    return { dist: limit, point: new THREE.Vector3(o.x + d.x * limit, o.y + d.y * limit, o.z + d.z * limit), normal: N.clone(), mesh, mat, tri, surf: surf ? surf.getX(i0) : -1, color };
  }

  private vertex(g: THREE.BufferGeometry, tri: number, c: number) { return g.index ? g.index.getX(tri * 3 + c) : tri * 3 + c; }
  private corners(mesh: THREE.Mesh, tri: number) { const g = mesh.geometry, p = g.attributes.position; [A, B, C].forEach((q, c) => q.fromBufferAttribute(p as THREE.BufferAttribute, this.vertex(g, tri, c)).applyMatrix4(mesh.matrixWorld)); }

  /** World corners of a triangle. */
  triangle(mesh: THREE.Mesh, tri: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3] { this.corners(mesh, tri); return [A.clone(), B.clone(), C.clone()]; }

  /**
   * Where the hit lies on the texture, how the texture runs along the surface (metres per repeat),
   * and which part of it the face shows. Null when the surface has no texture coordinates.
   */
  onTexture(t: Touch): { u: number; v: number; du: THREE.Vector3; dv: THREE.Vector3; lo: [number, number]; hi: [number, number] } | null {
    const g = t.mesh.geometry, uv = g.attributes.uv; if (!uv) return null;
    const [a, b, c] = this.triangle(t.mesh, t.tri), q = [0, 1, 2].map((k) => { const i = this.vertex(g, t.tri, k); return [uv.getX(i), uv.getY(i)]; });
    const e = b.sub(a), f = c.sub(a), s1 = q[1][0] - q[0][0], t1 = q[1][1] - q[0][1], s2 = q[2][0] - q[0][0], t2 = q[2][1] - q[0][1], det = s1 * t2 - s2 * t1; if (Math.abs(det) < 1e-12) return null;
    const du = e.clone().multiplyScalar(t2).addScaledVector(f, -t1).divideScalar(det), dv = f.multiplyScalar(s1).addScaledVector(e, -s2).divideScalar(det), at = t.point.clone().sub(a);
    return { u: q[0][0] + at.dot(du) / du.lengthSq(), v: q[0][1] + at.dot(dv) / dv.lengthSq(), du, dv, lo: [Math.min(q[0][0], q[1][0], q[2][0]), Math.min(q[0][1], q[1][1], q[2][1])], hi: [Math.max(q[0][0], q[1][0], q[2][0]), Math.max(q[0][1], q[1][1], q[2][1])] };
  }

  /**
   * All triangles joined to the one that was hit, of the same surface, facing about the same way (`facing` is the
   * least cosine, -1 for any), with a corner within `reach` metres: one pane of a car, the glass of one lamp.
   */
  together(t: Touch, reach: number, facing: number): number[] {
    const g = t.mesh.geometry, p = g.attributes.position, surf = g.attributes.surf, s = this.shapes.find((q) => q.mesh === t.mesh); if (!s?.runs) return [t.tri];
    const at = t.mesh.worldToLocal(t.point.clone()), n0 = new THREE.Vector3(), corner = new Map<number, number[]>(), found: number[] = [], key = (i: number) => Math.round(p.getX(i) * 500) * 73856093 ^ Math.round(p.getY(i) * 500) * 19349663 ^ Math.round(p.getZ(i) * 500) * 83492791;
    const normal = (tri: number, out: THREE.Vector3) => { const [a, b, c] = [0, 1, 2].map((k) => this.vertex(g, tri, k)); O.fromBufferAttribute(p as THREE.BufferAttribute, a); out.fromBufferAttribute(p as THREE.BufferAttribute, b).sub(O); D.fromBufferAttribute(p as THREE.BufferAttribute, c).sub(O); return out.cross(D).normalize(); };
    normal(t.tri, n0);
    for (let r = 0; r * 6 < s.runs.length; r++) {
      const k = r * 6, b = s.runs; if (b[k] > at.x + reach || b[k + 3] < at.x - reach || b[k + 1] > at.y + reach || b[k + 4] < at.y - reach || b[k + 2] > at.z + reach || b[k + 5] < at.z - reach) continue;
      for (let i = r * RUN, end = Math.min(s.count, i + RUN); i < end; i++) {
        const a = this.vertex(g, i, 0); if (surf && Math.abs(surf.getX(a) - t.surf) > 0.004) continue;
        if (Math.hypot(p.getX(a) - at.x, p.getY(a) - at.y, p.getZ(a) - at.z) > reach || (facing > -1 && normal(i, N).dot(n0) < facing)) continue;
        for (let c = 0; c < 3; c++) { const h = key(this.vertex(g, i, c)), list = corner.get(h); if (list) list.push(i); else corner.set(h, [i]); }
      }
    }
    const seen = new Set([t.tri]), next = [t.tri];
    while (next.length) { const i = next.pop()!; found.push(i); for (let c = 0; c < 3; c++) for (const j of corner.get(key(this.vertex(g, i, c))) ?? []) if (!seen.has(j)) { seen.add(j); next.push(j); } }
    return found;
  }

  /** Triangles of a mesh's lamps or panes inside a box, for things that go dark as a whole. */
  within(b: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }, want: (surf: number, mat: THREE.Material) => boolean): Map<THREE.Mesh, number[]> {
    const out = new Map<THREE.Mesh, number[]>();
    for (const s of this.shapes) {
      const mat = s.mesh.material as THREE.Material, surf = s.mesh.geometry.attributes.surf, p = s.mesh.geometry.attributes.position, e = s.mesh.matrixWorld.elements, x = e[12], y = e[13], z = e[14]; if (!surf && !want(-1, mat)) continue;
      if (!s.runs) this.sort(s);
      const r = s.runs!, list: number[] = [];
      for (let k = 0; k < r.length; k += 6) {
        if (r[k] + x > b.maxX || r[k + 3] + x < b.minX || r[k + 1] + y > b.maxY || r[k + 4] + y < b.minY || r[k + 2] + z > b.maxZ || r[k + 5] + z < b.minZ) continue;
        for (let i = (k / 6) * RUN, end = Math.min(s.count, i + RUN); i < end; i++) { const v = this.vertex(s.mesh.geometry, i, 0), px = p.getX(v) + x, py = p.getY(v) + y, pz = p.getZ(v) + z; if (px > b.minX && px < b.maxX && py > b.minY && py < b.maxY && pz > b.minZ && pz < b.maxZ && want(surf ? surf.getX(v) : -1, mat)) list.push(i); }
      }
      if (list.length) out.set(s.mesh, list);
    }
    return out;
  }

  /** Changes some triangles of a finished mesh for good: another surface, another colour, or gone. Only what changed is sent to the graphics card. */
  repaint(mesh: THREE.Mesh, tris: number[], o: { surf?: Surf; color?: THREE.Color; scale?: number; gone?: boolean }) {
    const g = mesh.geometry, { color, surf, position } = g.attributes as Record<string, THREE.BufferAttribute>;
    let lo = Infinity, hi = -1;
    for (const i of tris) for (let c = 0; c < 3; c++) {
      const v = this.vertex(g, i, c); lo = Math.min(lo, v); hi = Math.max(hi, v);
      if (o.gone && g.index) { if (c) { g.index.setX(i * 3 + c, this.vertex(g, i, 0)); g.index.needsUpdate = true; } continue; }
      if (o.gone) { const a = this.vertex(g, i, 0); position.setXYZ(v, position.getX(a), position.getY(a), position.getZ(a)); }
      if (o.color && color) color.setXYZ(v, o.color.r, o.color.g, o.color.b);
      if (o.scale !== undefined && color) color.setXYZ(v, color.getX(v) * o.scale, color.getY(v) * o.scale, color.getZ(v) * o.scale);
      if (o.surf && surf) surf.setXYZW(v, ...(o.surf as [number, number, number, number]));
    }
    for (const a of [o.gone ? position : null, o.color || o.scale !== undefined ? color : null, o.surf ? surf : null]) if (a) { a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize); a.needsUpdate = true; }
  }
}

/** Which pixels of a wall's skin are glass. Row 0 is the top. */
export interface Mask { w: number; h: number; bits: Uint8Array }

/**
 * The whole pane round a pixel, as [left, top, right, bottom], or null when that pixel is no glass. Grows a
 * rectangle until every side is frame all along, so a poster or a door handle inside does not cut it short.
 * Pixels outside the mask repeat it, like the texture does.
 */
export function paneIn(m: Mask, px: number, py: number): [number, number, number, number] | null {
  const ox = Math.floor(px / m.w) * m.w, oy = Math.floor(py / m.h) * m.h, x = Math.floor(px) - ox, y = Math.floor(py) - oy, on = (a: number, b: number) => m.bits[(((b % m.h) + m.h) % m.h) * m.w + (((a % m.w) + m.w) % m.w)] > 0;
  if (!on(x, y)) return null;
  let x0 = x, x1 = x, y0 = y, y1 = y;
  const column = (a: number) => { for (let q = y0; q <= y1; q++) if (on(a, q)) return true; return false; }, row = (b: number) => { for (let q = x0; q <= x1; q++) if (on(q, b)) return true; return false; };
  for (let grew = true; grew;) {
    grew = false;
    if (x1 - x0 < m.w && column(x0 - 1)) { x0--; grew = true; } if (x1 - x0 < m.w && column(x1 + 1)) { x1++; grew = true; }
    if (y1 - y0 < m.h && row(y0 - 1)) { y0--; grew = true; } if (y1 - y0 < m.h && row(y1 + 1)) { y1++; grew = true; }
  }
  return [x0 + ox, y0 + oy, x1 + 1 + ox, y1 + 1 + oy];
}
