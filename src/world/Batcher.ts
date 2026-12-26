import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DETAIL } from './detail';

export interface PlaceOpts {
  color?: THREE.ColorRepresentation;
  rx?: number; ry?: number; rz?: number;
  /** Shifts the texture, in tiles. */
  uvShift?: [number, number];
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
const v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();

/**
 * Collects thousands of small shapes and merges them into one mesh per material.
 * This is what keeps a whole city at a few dozen draw calls.
 */
export class Batcher {
  private groups = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(mat: THREE.Material, geo: THREE.BufferGeometry, matrix?: THREE.Matrix4, color: THREE.ColorRepresentation = 0xffffff) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.morphAttributes = {};
    g.clearGroups();
    if (matrix) g = g.applyMatrix4(matrix);
    const n = g.attributes.position.count;
    col.set(color);
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    let list = this.groups.get(mat);
    if (!list) this.groups.set(mat, (list = []));
    list.push(g);
  }

  /** Adds a finished shape that already carries its own colours, such as one from Sculpt. */
  put(mat: THREE.Material, geo: THREE.BufferGeometry) {
    const list = this.groups.get(mat);
    if (list) list.push(geo); else this.groups.set(mat, [geo]);
  }

  private matrix(x: number, y: number, z: number, o: PlaceOpts) {
    q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ'));
    return m.compose(v.set(x, y, z), q, one);
  }

  /** `y` is the underside. Textures repeat by real size: `mat.userData.tile` is metres per repeat. */
  box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, o: PlaceOpts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const tile = (mat.userData.tile as [number, number] | undefined) ?? [4, 4];
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const [su, sv] = o.uvShift ?? [0, 0];
    for (let f = 0; f < 6; f++) {
      const fw = f < 2 ? d : w, fh = f === 2 || f === 3 ? d : h;
      for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * fw) / tile[0] + su, (uv.getY(i) * fh) / tile[1] + sv);
    }
    this.add(mat, g, this.matrix(x, y + h / 2, z, o), o.color);
  }

  /** Upright cylinder; `y` is the underside. */
  cyl(mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, o: PlaceOpts & { top?: number; seg?: number; open?: boolean } = {}) {
    this.add(mat, new THREE.CylinderGeometry(o.top ?? r, r, h, o.seg ?? 10, 1, o.open), this.matrix(x, y + h / 2, z, o), o.color);
  }

  /** Flat panel centred on the point, facing +z before rotation. `region` picks part of an atlas. */
  panel(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number,
        o: PlaceOpts & { region?: [number, number, number, number] } = {}) {
    const g = new THREE.PlaneGeometry(w, h);
    if (o.region) {
      const [u0, v0, u1, v1] = o.region, uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
    }
    this.add(mat, g, this.matrix(x, y, z, o), o.color);
  }

  geo(mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number, o: PlaceOpts = {}) {
    this.add(mat, geo, this.matrix(x, y, z, o), o.color);
  }

  /**
   * One mesh per material. With `block`, heavy materials are also cut into squares of that many metres,
   * so the part of a map behind the player costs nothing.
   */
  build(block = 0): THREE.Group {
    if (DETAIL.lite) block *= 0.65; // More of it is out of sight, or far enough away for the coarse copy
    const out = new THREE.Group(), box = new THREE.Box3(), size = new THREE.Vector3();
    for (const [mat, list] of this.groups) {
      const heavy = block > 0 && list.reduce((n, g) => n + g.attributes.position.count, 0) > 60000, cells = new Map<string, THREE.BufferGeometry[]>();
      for (const g of list) {
        let key = '';
        if (heavy) {
          box.setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute).getSize(size);
          key = Math.max(size.x, size.z) > block * 1.5 ? 'long' : `${Math.floor((box.min.x + box.max.x) / 2 / block)},${Math.floor((box.min.z + box.max.z) / 2 / block)}`;
        }
        const cell = cells.get(key); if (cell) cell.push(g); else cells.set(key, [g]);
      }
      for (const cell of cells.values()) {
        const mesh = new THREE.Mesh(mergeGeometries(cell, false), mat);
        cell.forEach((g) => g.dispose());
        mesh.matrixAutoUpdate = false;
        out.add(mesh);
      }
    }
    this.groups.clear();
    return out;
  }
}
