import * as THREE from 'three';
import { DETAIL, reachNow } from './detail';
import { seeded, smooth } from './random';
import { GUST, INTO_MODEL, ON } from './wind';

/**
 * Grass that stands: every blade is a bent strip of its own, dark at the root and thin at the tip. Tufts of blades are
 * put down once, in blocks, and drawn with one material. The wind lays them over as it passes, and they make way for
 * whoever walks through. Far tufts sink into the ground one after another, so nothing appears or vanishes at once.
 */
export const BLADES = [
  { name: 'short', per: 7.5, blades: 17, tall: [0.09, 0.27], wide: 0.0095, round: 0.27, lean: 0.75 },
  { name: 'long', per: 2.6, blades: 17, tall: [0.30, 0.68], wide: 0.0105, round: 0.17, lean: 0.8 },
  { name: 'bamboo', per: 1.7, blades: 4, tall: [0.26, 0.56], wide: 0.034, round: 0.24, lean: 0.35 },
] as const;
type RGB = readonly [number, number, number];

/** `far` is the same tuft with a third of the blades, each as much wider: from ten metres on nobody can tell. */
export function tuftShape(kind: number, far = false): THREE.BufferGeometry {
  const o = BLADES[kind], r = seeded(900 + kind), pos: number[] = [], nor: number[] = [], col: number[] = [], bend: number[] = [], idx: number[] = [];
  const vert = (x: number, y: number, z: number, n: RGB, c: RGB, k: number, b: number) => { const l = Math.hypot(...n) || 1; pos.push(x, y, z); nor.push(n[0] / l, n[1] / l, n[2] / l); col.push(c[0] * k, c[1] * k, c[2] * k); bend.push(b); return pos.length / 3 - 1; };
  /** A strip from the root outwards: it rises, then bends over. `shape` is its width along the way. */
  const blade = (x: number, y: number, z: number, a: number, long: number, wide: number, up: number, down: number, low: RGB, high: RGB, shape: readonly number[], b0: number, b1: number) => {
    const n = shape.length - 1, dx = Math.cos(a), dz = Math.sin(a); let q = 0, h = 0, last: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = up + (down - up) * t, c = [0, 1, 2].map((e) => low[e] + (high[e] - low[e]) * t) as unknown as RGB, w = wide * shape[i], nn = (e: number): RGB => [-Math.sin(p) * dx * 0.7 - dz * e * 0.5, 0.85 + Math.cos(p) * 0.3, -Math.sin(p) * dz * 0.7 + dx * e * 0.5], b = b0 + (b1 - b0) * t;
      const row = w > 1e-4 ? [vert(x + dx * q + dz * w, y + h, z + dz * q - dx * w, nn(-1), c, 1, b), vert(x + dx * q - dz * w, y + h, z + dz * q + dx * w, nn(1), c, 1, b)] : [vert(x + dx * q, y + h, z + dz * q, nn(0), c, 1, b)];
      if (i) { if (row.length === 2) idx.push(last[0], last[1], row[0], last[1], row[1], row[0]); else idx.push(last[0], last[1], row[0]); } last = row; q += (Math.cos(p) * long) / n; h += (Math.sin(p) * long) / n;
    }
    return [x + dx * q, y + h, z + dz * q] as const;
  };
  const n = far ? Math.ceil(o.blades * 0.42) : DETAIL.lite ? Math.ceil(o.blades * 0.5) : o.blades, fat = far ? 2.4 : DETAIL.lite ? 1.9 : 1, thin = <T,>(l: readonly T[]) => (far ? [l[0], l[l.length >> 1], l[l.length - 1]] : l);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.8, q = Math.sqrt((i + 0.3) / n) * o.round, x = Math.cos(a) * q, z = Math.sin(a) * q, long = o.tall[0] + (o.tall[1] - o.tall[0]) * r(), out = a + (r() - 0.5) * 2.2, tone = 0.75 + r() * 0.5, dry = r() < 0.14;
    if (kind < 2) {
      const high: RGB = dry ? [0.23 * tone, 0.19 * tone, 0.085 * tone] : kind ? [0.125 * tone, 0.185 * tone, 0.060 * tone] : [0.115 * tone, 0.185 * tone, 0.050 * tone];
      const tip = blade(x, -0.03, z, out, long * 1.12, o.wide * fat * (0.8 + r() * 0.5), 1.5 - r() * 0.3, 1.05 - o.lean * (0.5 + r()), [0.014, 0.024, 0.009], high, thin(kind ? [1, 1, 0.75, 0.42, 0] : [1, 0.95, 0.6, 0]), 0, 1);
      // Now and then a stalk with its seeds
      if (kind && !far && i % 5 === 0) for (const e of [0, 1.57]) blade(tip[0], tip[1] - 0.02, tip[2], out + e, 0.11, 0.0085 * fat, 0.7, -0.5, [0.20, 0.16, 0.085], [0.30, 0.25, 0.14], [0.2, 1, 0.8, 0], 1, 1);
    } else {
      const top = blade(x, -0.03, z, out, long, 0.0032 * fat, 1.5, 1.05, [0.035, 0.04, 0.018], [0.10, 0.12, 0.05], [1, 0.8, 0.6], 0, 0.6), leaves = far ? 3 : DETAIL.lite ? 4 : 5;
      // A fan of broad leaves, each with the pale dry edge it gets in winter
      for (let j = 0; j < leaves; j++) { const w = out + (j - (leaves - 1) / 2) * 0.95 + (r() - 0.5) * 0.4, y = top[1] - 0.02 - (j % 2) * 0.055, l = 0.15 + r() * 0.09, k = 0.8 + r() * 0.4; blade(top[0], y, top[2], w, l, o.wide * 0.5 * (l / 0.18) * 1.25, 0.75 - r() * 0.3, -0.75, [0.155 * k, 0.165 * k, 0.075 * k], [0.12 * k, 0.15 * k, 0.06 * k], thin([0.25, 1, 0.75, 0]), 0.6, 1); if (!far) blade(top[0], y + 0.0025, top[2], w, l * 0.93, o.wide * 0.5 * (l / 0.18), 0.75 - r() * 0.3, -0.72, [0.030 * k, 0.062 * k, 0.020 * k], [0.052 * k, 0.098 * k, 0.030 * k], [0.25, 1, 0.72, 0], 0.6, 1); }
    }
  }
  return packed(pos, nor, col, bend, idx);
}

/** A fern: fronds that rise and hang over, each with its rows of leaflets, which shrink towards the tip. `far` keeps the fronds as plain strips. */
export function fernShape(kind: 0 | 1, far = false): THREE.BufferGeometry {
  const r = seeded(950 + kind), pos: number[] = [], nor: number[] = [], col: number[] = [], bend: number[] = [], idx: number[] = [], lite = DETAIL.lite, fronds = lite ? 6 : kind ? 7 : 9, size = kind ? 0.55 : 0.86;
  const vert = (p: RGB, n: RGB, c: RGB, k: number, b: number) => { const l = Math.hypot(...n) || 1; pos.push(...p); nor.push(n[0] / l, n[1] / l, n[2] / l); col.push(c[0] * k, c[1] * k, c[2] * k); bend.push(b); return pos.length / 3 - 1; };
  for (let i = 0; i < fronds; i++) {
    let a = (i / fronds) * 6.283 + r() * 0.5; const long = size * (0.75 + r() * 0.45), up = 1.2 - r() * 0.35, down = -0.35 - r() * 0.55, turn = (r() - 0.5) * 0.7, n = far ? 3 : lite ? 7 : 16, tone = 0.8 + r() * 0.45, old = r() < 0.12, leaf: RGB = old ? [0.20, 0.125, 0.05] : [0.070, 0.150, 0.042], tip: RGB = old ? [0.25, 0.16, 0.07] : [0.120, 0.215, 0.062];
    const line: { p: RGB; a: number; e: number }[] = []; let x = Math.cos(a) * 0.03, y = -0.03, z = Math.sin(a) * 0.03; for (let j = 0; j <= n; j++) { const t = j / n, e = up + (down - up) * t ** 0.8; line.push({ p: [x, y, z], a, e }); x += (Math.cos(a) * Math.cos(e) * long) / n; y += (Math.sin(e) * long) / n; z += (Math.sin(a) * Math.cos(e) * long) / n; a += turn / n; }
    /** Half the width of the frond: nothing on the stalk, widest at a third. */
    const wide = (t: number) => long * 0.23 * Math.min(1, Math.max(0, (t - 0.1) / 0.2)) * (1 - t) ** 0.75 + 0.004, of = (t: number): RGB => [0, 1, 2].map((c) => leaf[c] + (tip[c] - leaf[c]) * t) as unknown as RGB;
    const side = (q: (typeof line)[0], e: number, out: number, along: number, drop: number): RGB => [q.p[0] - Math.sin(q.a) * e * out + Math.cos(q.a) * Math.cos(q.e) * along, q.p[1] - drop + Math.sin(q.e) * along, q.p[2] + Math.cos(q.a) * e * out + Math.sin(q.a) * Math.cos(q.e) * along], flat = (q: (typeof line)[0], e: number): RGB => [-Math.sin(q.e) * Math.cos(q.a) - Math.sin(q.a) * e * 0.35, Math.cos(q.e) + 0.25, -Math.sin(q.e) * Math.sin(q.a) + Math.cos(q.a) * e * 0.35];
    if (far) { let last: number[] = []; line.forEach((q, j) => { const t = j / n, w = wide(Math.max(t, 0.18)) * 0.72, row = [-1, 1].map((e) => vert(side(q, e, w, 0, w * 0.25), flat(q, e), of(t), tone * (0.35 + t * 0.65), t)); if (j) idx.push(last[0], last[1], row[0], last[1], row[1], row[0]); last = row; }); continue; }
    { let last: number[] = []; line.forEach((q, j) => { const t = j / n, row = [-1, 1].map((e) => vert(side(q, e, 0.0045 * (1 - t) + 0.001, 0, 0), flat(q, e), [0.10, 0.10, 0.045], tone * (0.4 + t * 0.6), t)); if (j) idx.push(last[0], last[1], row[0], last[1], row[1], row[0]); last = row; }); }
    for (let j = 1; j < n; j++) for (const e of [-1, 1]) { const t = j / n, w = wide(t) * (0.9 + r() * 0.2), gap = (long / n) * 0.5, q = line[j]; if (w < 0.01) continue; const c = of(t), k = tone * (0.4 + 0.6 * smooth(0, 0.4, t)), m = [vert(side(q, e, 0, 0, 0), flat(q, e), c, k * 0.7, t), vert(side(q, e, w * 0.36, gap * 0.95, w * 0.04), flat(q, e), c, k, t), vert(side(q, e, w, gap * 0.95, w * 0.30), flat(q, e), c, k * 1.12, t), vert(side(q, e, w * 0.36, -gap * 0.62, w * 0.04), flat(q, e), c, k * 0.9, t)]; idx.push(m[0], m[1], m[3], m[3], m[1], m[2]); }
  }
  return packed(pos, nor, col, bend, idx);
}
function packed(pos: number[], nor: number[], col: number[], bend: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); for (const [k, v, m] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['bend', bend, 1]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, m)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

/** Shared by all plants of a map: the clock of the wind, where the player stands, how far plants are drawn. */
export interface Meadow { uWindTime: { value: number }; uFeet: { value: THREE.Vector3 }; uReach: { value: number } }
/** `metres`: from there on nothing stands any more; a telescope moves it out. */
export const meadowAir = (time: { value: number }, metres: number): Meadow & { metres: number } => ({ metres, uWindTime: time, uFeet: { value: new THREE.Vector3(0, -99, 0) }, uReach: { value: metres } });

/** Lit like everything else; light shines through thin leaves. The colour of an instance holds its lot (how early it sinks), its tone and how yellow it is. */
export function plantMaterial({ uWindTime, uFeet, uReach }: Meadow): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.45 }); mat.userData.noCast = true;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uWindTime, uFeet, uReach, uWindOn: ON });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float bend; uniform float uWindTime, uWindOn, uReach; uniform vec3 uFeet; varying float vThin; ${GUST} ${INTO_MODEL}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = color.rgb * instanceColor.g * mix(vec3(1.0), vec3(1.5, 1.05, 0.7), instanceColor.b);\n#endif\nvThin = bend;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec4 root = instanceMatrix[3]; float lot = 1.0;
          #ifdef USE_INSTANCING_COLOR
          lot = instanceColor.r;
          #endif
          float ends = uReach * (0.35 + 0.65 * lot), stand = 1.0 - smoothstep(ends * 0.80, ends, distance(cameraPosition.xz, root.xz)); transformed *= stand;
          float who = lot * 6.283, g = gustAt(root.xz + position.xz, uWindTime) * uWindOn, tall = max(position.y, 0.0), soft = bend * bend;
          vec3 go = vec3(WINDWARD.x, 0.0, WINDWARD.y) * soft * (tall + 0.05) * (0.10 * uWindOn + 0.62 * g + 0.16 * uWindOn * (0.3 + g) * sin(uWindTime * 3.4 + who + position.x * 3.0)); go += vec3(-WINDWARD.y, 0.0, WINDWARD.x) * soft * tall * 0.12 * (0.2 + g) * uWindOn * sin(uWindTime * 5.3 + who * 2.0);
          vec2 from = root.xz - uFeet.xz; float near = length(from), aside = (1.0 - smoothstep(0.12, 0.72, near)) * (1.0 - smoothstep(0.5, 1.4, abs(root.y - uFeet.y))); go.xz += from / max(near, 0.05) * aside * bend * (0.10 + tall * 0.7); go.y -= dot(go.xz, go.xz) * 0.75 / (tall + 0.1) + aside * bend * tall * 0.45;
          transformed += into(go) * stand;
        }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
        { float through = pow(max(0.0, dot(-normalize(vViewPosition), directionalLights[0].direction)), 3.0); outgoingLight += diffuseColor.rgb * vec3(1.1, 1.25, 0.6) * directionalLights[0].color * vThin * (0.05 + 0.30 * through); }
        #endif
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'grass'; return mat;
}

/** Two shapes of one mesh: whoever frees the one that is drawn frees the other as well. */
export function together(a: THREE.BufferGeometry, b: THREE.BufferGeometry) { let gone = false; const both = () => { if (gone) return; gone = true; a.dispose(); b.dispose(); }; a.addEventListener('dispose', both); b.addEventListener('dispose', both); }

/** One tuft: where, how big, which way it is turned. */
export interface Tuft { kind: number; x: number; y: number; z: number; size: number; turn: number; tiltX: number; tiltZ: number }
const BLOCK = 11, COARSE = 5;
/** Plants in blocks. `see` once a frame: what lies behind the reach of a block is not even sent. */
export class Plants {
  readonly group = new THREE.Group(); private blocks: { mesh: THREE.InstancedMesh; ball: THREE.Sphere; lots: Float32Array; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];
  constructor(shapes: readonly THREE.BufferGeometry[], mat: THREE.Material, list: readonly Tuft[], private air: ReturnType<typeof meadowAir>, coarse = shapes) {
    shapes.forEach((g, i) => { if (coarse[i] !== g) together(g, coarse[i]); });
    const cells = new Map<string, Tuft[]>(), r = seeded(3), q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), c = new THREE.Color();
    for (const t of list) { const k = `${t.kind},${Math.floor(t.x / BLOCK)},${Math.floor(t.z / BLOCK)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(t); }
    for (const l of cells.values()) {
      const lots = Float32Array.from(l, () => r()).sort().reverse(), mesh = new THREE.InstancedMesh(shapes[l[0].kind], mat, l.length);
      l.forEach((t, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromEuler(e.set(t.tiltX, t.turn, t.tiltZ)), new THREE.Vector3(t.size, t.size, t.size))); mesh.setColorAt(i, c.setRGB(lots[i], 0.72 + r() * 0.5, r() * r())); });
      mesh.computeBoundingSphere(); mesh.receiveShadow = true; mesh.userData.noShadow = true; this.blocks.push({ mesh, ball: mesh.boundingSphere!, lots, near: shapes[l[0].kind], far: coarse[l[0].kind] }); this.group.add(mesh);
    }
  }
  see(eye: THREE.Vector3, feet: number) {
    this.air.uFeet.value.set(eye.x, feet, eye.z); const reach = (this.air.uReach.value = this.air.metres * (DETAIL.lite ? 0.6 : 1) * reachNow());
    for (const { mesh, ball, lots, near, far } of this.blocks) {
      const d = Math.max(0, Math.hypot(ball.center.x - eye.x, ball.center.z - eye.z) - ball.radius), least = (d / reach - 0.35) / 0.65; if (!(mesh.visible = least < 1)) continue;
      let lo = 0, hi = lots.length; while (lo < hi) { const i = (lo + hi) >> 1; if (lots[i] >= least) lo = i + 1; else hi = i; } mesh.count = lo; mesh.visible = lo > 0; mesh.geometry = d > COARSE * reachNow() ? far : near;
    }
  }
}
