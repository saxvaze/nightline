import * as THREE from 'three';
import type { CollisionWorld } from './Collision';
import type { Lamp } from './LightPool';

/** What one lamp does to the cells round it, as shares of its power: straight from the lamp, and thrown back by walls and ground. */
interface Reach { x: number; y: number; z: number; range: number; cells: Uint32Array; straight: Float32Array; back: Float32Array }
/** What the volume holds of a lamp right now. */
interface Held { reach: Reach; straight: number; back: number; color: THREE.Color }

/** `fits`: this version of three.js can read the grid. `on`: the picture quality wants it. */
export const FIELD = { fits: false, on: false };
/** How much of the light walls and ground throw back. */
const BACK = 0.6;
/** Changes smaller than this are not worth sending to the graphics card. */
const STEP = 0.03;
const C = new THREE.Color();

/**
 * The light of all lamps of a map, kept in a coarse grid of the air. The ten real lights are only for the lamps near the
 * player; from here every other lamp still lights its surroundings, and every lamp throws a little colour back off the
 * walls. A lamp that becomes a real light leaves the grid as it fades in, so it is never counted twice.
 *
 * three.js picks up any light with `isLightProbeGrid` in all its lit materials. Here each cell holds only how much light
 * there is and where it mostly comes from (four numbers a colour, `LEAN_PROBES` in the shader), which is all that a lamp
 * needs and costs three texture reads instead of seven.
 */
export class LampField extends THREE.Light {
  readonly isLightProbeGrid = true;
  readonly boundingBox = new THREE.Box3();
  readonly resolution = new THREE.Vector3(1, 1, 1);
  readonly priority = 0;
  texture: THREE.Data3DTexture | null = null;
  private size = new THREE.Vector3(1, 1, 1);
  /** Light in each cell: four numbers for each of three colours. */
  private sum = new Float32Array(0);
  private held = new Map<Lamp, Held>();
  private still = new Map<Lamp, { x: number; y: number; z: number; for: number }>();
  /** Cells inside something solid. They take their light from next door, or walls would have dark edges. */
  private solid = new Uint8Array(0);
  private stale = false;
  private n = [0, 0, 0];

  constructor(private world: CollisionWorld, private lamps: Lamp[]) { super(0xffffff, 1); }

  /** Lays the grid over all the lamps there are, and works out where their light goes. `pause` lets the page breathe. */
  async build(pause: () => Promise<boolean>) {
    const fixed = this.lamps.filter((l) => l.power > 0); if (!fixed.length) return;
    const box = this.boundingBox.makeEmpty(), P = new THREE.Vector3();
    for (const l of fixed) for (const s of [-1, 1]) box.expandByPoint(P.set(l.x + s * l.range, l.y + s * l.range, l.z + s * l.range));
    box.min.y = Math.max(box.min.y, this.world.level - 1); box.max.y = Math.min(box.max.y, this.world.level + 13);
    const span = box.getSize(new THREE.Vector3()), flat = Math.max(1.5, Math.sqrt((span.x * span.z) / 5200)), n = [Math.ceil(span.x / flat), Math.max(2, Math.ceil(span.y / 1.75)), Math.ceil(span.z / flat)];
    this.n = n; this.resolution.set(n[0], n[1], n[2]); this.size.set(span.x / n[0], span.y / n[1], span.z / n[2]);
    const count = n[0] * n[1] * n[2]; this.sum = new Float32Array(count * 12); this.solid = new Uint8Array(count);
    for (const b of this.world.boxes) if (b.enabled && b.bulletproof) this.within(b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, (i) => { this.solid[i] = 1; });
    let since = performance.now();
    for (const l of fixed) { this.take(l); if (performance.now() - since > 25) { if (await pause()) return; since = performance.now(); } }
    // One layer more at each end of each part, so the filter never mixes two of them
    const t = new THREE.Data3DTexture(new Uint16Array(n[0] * n[1] * (n[2] + 2) * 3 * 4), n[0], n[1], (n[2] + 2) * 3);
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; this.texture = t; this.send();
  }

  /** Every cell whose middle lies in a box. */
  private within(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, f: (i: number, x: number, y: number, z: number) => void) {
    const { min } = this.boundingBox, s = this.size, [nx, ny, nz] = this.n, lo = (v: number, m: number, d: number) => Math.max(0, Math.ceil((v - m) / d - 0.5)), hi = (v: number, m: number, d: number, n: number) => Math.min(n - 1, Math.floor((v - m) / d - 0.5));
    for (let k = lo(z0, min.z, s.z), kn = hi(z1, min.z, s.z, nz); k <= kn; k++) for (let j = lo(y0, min.y, s.y), jn = hi(y1, min.y, s.y, ny); j <= jn; j++) for (let i = lo(x0, min.x, s.x), n = hi(x1, min.x, s.x, nx); i <= n; i++)
      f((k * ny + j) * nx + i, min.x + (i + 0.5) * s.x, min.y + (j + 0.5) * s.y, min.z + (k + 0.5) * s.z);
  }

  /** Works out where the light of a lamp goes. */
  private measure(l: Lamp): Reach {
    const cells: number[] = [], straight: number[] = [], back: number[] = [], at = new Map<number, number>(), [nx, ny] = this.n, r = l.range, p = { x: 0, y: 0, z: 0 }, solid: number[] = [];
    this.within(l.x - r, l.x + r, l.y - r, l.y + r, l.z - r, l.z + r, (i, x, y, z) => {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz); if (d >= r) return;
      let k = 0;
      if (!this.solid[i]) {
        p.x = x; p.y = y; p.z = z;
        // The same falling off as the real lights, but never nearer than half a cell: the lamp fills its cell, it does not sit in one corner
        if (this.world.clear(l, p)) k = Math.pow(Math.max(d, this.size.x * 0.6), -1.8) * (1 - (d / r) ** 4) ** 2;
      } else solid.push(cells.length);
      at.set(i, cells.length); cells.push(i);
      const q = d > 0.01 ? 1 / d : 0, a = 0.282095 * k, b = 0.488603 * k; straight.push(a, b * dy * q, b * dz * q, b * dx * q);
    });
    const near = (i: number) => [1, -1, nx, -nx, nx * ny, -nx * ny].map((s) => at.get(i + s)).filter((c): c is number => c !== undefined);
    for (const c of solid) { const open = near(cells[c]).filter((o) => !this.solid[cells[o]]); for (let q = 0; q < 4; q++) straight[c * 4 + q] = open.length ? open.reduce((a, o) => a + straight[o * 4 + q], 0) / open.length : 0; }
    // What is thrown back comes from all round: the light of the cells about, spread out twice, without a direction
    let now = cells.map((_, c) => straight[c * 4]);
    for (let turn = 0; turn < 3; turn++) now = now.map((v, c) => { const o = near(cells[c]); return (v * 2 + o.reduce((a, q) => a + now[q], 0)) / (o.length + 2); });
    for (const v of now) back.push(v * BACK);
    return { x: l.x, y: l.y, z: l.z, range: r, cells: Uint32Array.from(cells), straight: Float32Array.from(straight), back: Float32Array.from(back) };
  }

  private take(l: Lamp) { this.held.set(l, { reach: this.measure(l), straight: 0, back: 0, color: new THREE.Color() }); }

  private put(h: Held, straight: number, back: number, c: THREE.Color) {
    const { cells, straight: s, back: b } = h.reach, sum = this.sum, r = c.r * straight, g = c.g * straight, u = c.b * straight;
    for (let i = 0; i < cells.length; i++) {
      const o = cells[i] * 12, q = i * 4, k = b[i] * back;
      sum[o] += s[q] * r + k * c.r; sum[o + 1] += s[q] * g + k * c.g; sum[o + 2] += s[q] * u + k * c.b;
      for (let j = 1; j < 4; j++) { const v = s[q + j]; sum[o + j * 3] += v * r; sum[o + j * 3 + 1] += v * g; sum[o + j * 3 + 2] += v * u; }
    }
    this.stale = true;
  }

  /** `real(lamp)` is how far a lamp is one of the real lights just now, 0 to 1. */
  update(dt: number, real: Map<Lamp, number>, master: number) {
    if (!this.texture || !this.visible) return;
    this.intensity = master;
    for (const [l, h] of this.held) {
      const r = h.reach, moved = l.x !== r.x || l.y !== r.y || l.z !== r.z, on = l.on !== false && !moved ? l.power : 0;
      const straight = on * (1 - (real.get(l) ?? 0)), scale = Math.max(l.power, 1) * STEP, end = straight === 0 || straight === on;
      C.set(l.color);
      if (Math.abs(straight - h.straight) > scale || Math.abs(on - h.back) > scale || (end && straight !== h.straight) || on !== h.back && end || !C.equals(h.color)) {
        this.put(h, -h.straight, -h.back, h.color); h.color.copy(C); h.straight = straight; h.back = on; this.put(h, straight, on, C);
      }
      if (moved) this.settle(l, dt);
    }
    if (this.stale) this.send();
  }

  /** A lamp that has been moved is worked out again once it has stood still for a second. */
  private settle(l: Lamp, dt: number) {
    const s = this.still.get(l);
    if (!s || s.x !== l.x || s.y !== l.y || s.z !== l.z) { this.still.set(l, { x: l.x, y: l.y, z: l.z, for: 0 }); return; }
    if ((s.for += dt) < 1) return;
    this.still.delete(l); this.take(l);
  }

  /** Writes the cells into the picture the shaders read. */
  private send() {
    const [nx, ny, nz] = this.n, to = this.texture!.image.data as unknown as Uint16Array, sum = this.sum, layer = nx * ny, half = THREE.DataUtils.toHalfFloat;
    for (let part = 0; part < 3; part++) for (let k = -1; k <= nz; k++) {
      const from = Math.min(nz - 1, Math.max(0, k)) * layer; let o = (part * (nz + 2) + k + 1) * layer * 4;
      for (let i = 0; i < layer; i++) { const c = (from + i) * 12 + part * 4; to[o++] = half(sum[c]); to[o++] = half(sum[c + 1]); to[o++] = half(sum[c + 2]); to[o++] = half(sum[c + 3]); }
    }
    this.texture!.needsUpdate = true; this.stale = false;
  }

  dispose() { this.texture?.dispose(); this.texture = null; this.held.clear(); super.dispose(); }
}

/** The part of the shader of three.js that reads the grid, for four numbers a colour instead of nine. */
export const LEAN_PROBES = `
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
  vec3 res = probesResolution, range = probesMax - probesMin, uvw = clamp( ( worldPos + worldNormal * range / res * 0.5 - probesMin ) / range, 0.5 / res, 1.0 - 0.5 / res );
  float part = res.z + 2.0, z = uvw.z * res.z + 1.0, depth = 3.0 * part;
  vec4 a = textureLod( probesSH, vec3( uvw.xy, z / depth ), 0.0 ), b = textureLod( probesSH, vec3( uvw.xy, ( z + part ) / depth ), 0.0 ), c = textureLod( probesSH, vec3( uvw.xy, ( z + 2.0 * part ) / depth ), 0.0 );
  vec3 all = a.xyz, up = vec3( a.w, b.xy ), ahead = vec3( b.zw, c.x ), side = c.yzw;
  return max( all * 0.886227 + 1.023328 * ( up * worldNormal.y + ahead * worldNormal.z + side * worldNormal.x ), vec3( 0.0 ) );
}
`;
