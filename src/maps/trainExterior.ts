import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp, seeded, smooth } from '../world/random';
import { CHUNK, bridgeFactor, sectionAt, tunnelFactor } from './trainRoute';

const BEHIND = 3, COUNT = 13, RAIL_Y = -1.55;
export const SNOW_FOG = 0x101a2e;

// ---- Terrain shape ---------------------------------------------------------
const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), u), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}
const ridge = (x: number, y: number) => {
  let a = 0, k = 0.55, f = 1;
  for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1); a += n * n * k; k *= 0.48; f *= 2.1; }
  return a;
};

/** Ground height beside the track. `s` is distance along the route. */
export function groundHeight(x: number, s: number): number {
  const d = Math.abs(x), n = ridge(x * 0.0085 + 7, s * 0.0085);
  const small = noise(x * 0.11, s * 0.11) * 1.5 * smooth(5, 14, d);
  // One side climbs at once; the other drops to a valley before the far peaks.
  const h = x > 0
    ? RAIL_Y - 0.25 + small + smooth(7, 210, d) * (24 + n * 165)
    : RAIL_Y - 0.25 + small - smooth(8, 70, d) * 20 + smooth(80, 330, d) * (20 + n * 210);
  const b = bridgeFactor(s), t = tunnelFactor(s);
  if (b > 0) return lerp(h, -88 + n * 34 + smooth(120, 330, d) * 150 * n, smooth(0, 1, b));
  if (t > 0 && d > 5.6) return lerp(h, Math.max(h, 24 + n * 40), t);
  return h;
}

const MOON = new THREE.Vector3(-0.55, 0.62, -0.35).normalize();

/** Everything outside shares this look: moonlight, fog, and the warm spill from the carriage windows. */
function outside(moon: number, spill: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFog: { value: new THREE.Color(SNOW_FOG) }, uMoon: { value: moon }, uSpill: { value: spill }, uDir: { value: MOON }, uDensity: { value: 0.0036 } },
    vertexShader: `
      attribute vec3 color; varying vec3 vC, vN, vW; varying float vD;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vC = color;
        vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uFog, uDir; uniform float uMoon, uSpill, uDensity; varying vec3 vC, vN, vW; varying float vD;
      void main() {
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        float lit = max(max(vC.r, vC.g), vC.b);
        vec3 c = vC;
        if (lit <= 1.0) {
          vec3 l = vec3(0.60, 0.74, 1.0) * max(dot(n, uDir), 0.0) * 0.40 * uMoon + vec3(0.075, 0.11, 0.20) * (0.6 + 0.4 * n.y) * (0.25 + 0.75 * uMoon);
          float side = abs(vW.x) - 2.5, windows = 0.55 + 0.45 * smoothstep(-0.2, 0.5, sin(vW.z * 2.6));
          float along = smoothstep(26.0, 6.0, vW.z) * smoothstep(-160.0, -140.0, vW.z);
          l += vec3(1.0, 0.62, 0.30) * uSpill * windows * along * exp(-max(side, 0.0) * 0.30) * exp(-abs(vW.y - 0.5) * 0.18);
          c *= l;
        }
        float f = 1.0 - exp(-uDensity * uDensity * vD * vD);
        gl_FragColor = vec4(mix(c, uFog, f * (lit > 1.0 ? 0.7 : 1.0)), 1.0);
      }`,
  });
}

const tint = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation, k = 1) => {
  const f = g.index ? g.toNonIndexed() : g, col = new THREE.Color(c).multiplyScalar(k), n = f.attributes.position.count;
  f.deleteAttribute('uv');
  f.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [col.r, col.g, col.b][i % 3]), 3));
  return f;
};
const block = (x: number, y: number, z: number, w: number, h: number, d: number, c: THREE.ColorRepresentation, k = 1, rx = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z);
  return tint(g, c, k);
};

function pine(): THREE.BufferGeometry {
  const parts = [tint(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 5).translate(0, 0.5, 0), 0x241c1a)];
  for (let i = 0; i < 4; i++) {
    const r = 1.75 - i * 0.4, y = 1.5 + i * 1.25;
    parts.push(tint(new THREE.ConeGeometry(r, 2.0, 7).translate(0, y + 0.55, 0), 0x16302c), tint(new THREE.ConeGeometry(r * 0.86, 1.5, 7).translate(0.05, y + 0.92, 0.03), 0xc9d8ee));
  }
  return mergeGeometries(parts);
}

/** 80 m of truss bridge. Chunk space: z runs from 0 back to -80. */
function bridgePiece(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [], steel = 0x6a3a33, dark = 0x3a3f4c;
  p.push(block(0, RAIL_Y - 0.9, -40, 8.4, 0.55, 80, dark));
  for (const s of [-1, 1]) {
    p.push(block(s * 4.3, RAIL_Y - 0.5, -40, 0.45, 0.9, 80, steel), block(s * 4.3, 6.2, -40, 0.4, 0.5, 80, steel));
    for (let i = 0; i < 10; i++) {
      const z = -4 - i * 8;
      p.push(block(s * 4.3, 2.3, z, 0.34, 7.8, 0.34, steel), block(s * 4.3, 2.3, z - 4, 0.2, 10.6, 0.2, steel, 1, (i % 2 ? 1 : -1) * 0.8));
      if (i % 2) p.push(block(s * 4.1, 3.2, z, 0.12, 0.3, 0.3, '#ff3a2a', 4));
    }
  }
  for (let i = 0; i < 5; i++) p.push(block(0, 6.2, -4 - i * 16, 8.8, 0.35, 0.35, steel));
  for (const z of [-20, -60]) { p.push(block(0, -50, z, 6, 97, 3.4, 0x4b505e), block(0, -4.2, z, 10, 2.6, 4.4, 0x5b6070)); }
  return mergeGeometries(p);
}

function tunnelPiece(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const arch = (r: number, depth: number, z: number, c: number) => {
    const g = new THREE.CylinderGeometry(r, r, depth, 18, 1, true, Math.PI / 2, Math.PI);
    g.rotateX(Math.PI / 2); g.translate(0, 1.1, z);
    return tint(g, c);
  };
  p.push(arch(4.9, 80, -40, 0x4a4c55));
  for (let i = 0; i < 16; i++) p.push(arch(4.72, 0.7, -2.5 - i * 5, 0x6a6c76));
  for (const s of [-1, 1]) {
    p.push(block(s * 4.9, -0.7, -40, 0.4, 3.8, 80, 0x4a4c55), block(s * 4.3, -1.45, -40, 1.1, 0.5, 80, 0x3a3c44), block(s * 4.66, 2.7, -40, 0.1, 0.1, 80, 0x17181c), block(s * 4.66, 2.4, -40, 0.07, 0.07, 80, 0x17181c));
    for (let i = 0; i < 4; i++) p.push(block(s * 4.58, 1.75, -5 - i * 20 - (s > 0 ? 10 : 0), 0.14, 0.24, 1.5, '#ffb35a', 5));
  }
  return mergeGeometries(p);
}

function portalPiece(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-26, -3); s.lineTo(26, -3); s.lineTo(22, 21); s.lineTo(-22, 21); s.closePath();
  const hole = new THREE.Path(); hole.moveTo(-4.75, -3); hole.lineTo(-4.75, 1.1); hole.absarc(0, 1.1, 4.75, Math.PI, 0, true); hole.lineTo(4.75, -3); hole.closePath(); s.holes.push(hole);
  const face = tint(new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false, curveSegments: 16 }), 0x737888);
  const trim = tint(new THREE.TorusGeometry(5.0, 0.32, 6, 26, Math.PI).translate(0, 1.1, 1.65), 0xa2a7b6);
  const lamps = [-1, 1].map((k) => block(k * 6.1, 3.4, 1.9, 0.3, 0.6, 0.3, '#ff3a2a', 5));
  return mergeGeometries([face, trim, block(0, 21.4, 0.8, 46, 0.9, 2.6, 0xdce6f5), ...lamps]);
}

const COLUMNS = [330, 250, 185, 140, 105, 78, 57, 41, 29, 20, 14, 10, 7.6, 6.2, 5.4, 3.4];
const XS = [...COLUMNS.map((x) => -x), 0, ...[...COLUMNS].reverse()], ROWS = 17, TREES = 64;

class Chunk {
  readonly group = new THREE.Group();
  index = NaN;
  private geo = new THREE.BufferGeometry();
  private trees: THREE.InstancedMesh;

  constructor(land: THREE.Material, tree: THREE.BufferGeometry, private bridge: THREE.Mesh, private tunnel: THREE.Mesh, private mouthIn: THREE.Mesh, private mouthOut: THREE.Mesh, private poles: THREE.Mesh) {
    const n = XS.length * ROWS, idx: number[] = [];
    for (const k of ['position', 'normal', 'color']) this.geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < XS.length - 1; c++) { const a = r * XS.length + c, b = a + XS.length; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    this.geo.setIndex(idx);
    const mesh = new THREE.Mesh(this.geo, land); mesh.frustumCulled = false;
    this.trees = new THREE.InstancedMesh(tree, land, TREES); this.trees.frustumCulled = false;
    mouthOut.rotation.y = Math.PI; mouthOut.position.z = -CHUNK;
    this.group.add(mesh, this.trees, bridge, tunnel, mouthIn, mouthOut, poles);
  }

  fill(index: number) {
    if (index === this.index) return;
    this.index = index;
    const s0 = index * CHUNK, here = sectionAt(s0 + 1).surface;
    const pos = this.geo.attributes.position, nor = this.geo.attributes.normal, col = this.geo.attributes.color;
    const snow = new THREE.Color(0xdfe9f8), rock = new THREE.Color(0x3c4150), c = new THREE.Color(), n = new THREE.Vector3();
    for (let r = 0, i = 0; r < ROWS; r++) for (const x of XS) {
      // Nudged off the seam so both neighbours agree on which section they belong to.
      const z = (r / (ROWS - 1)) * CHUNK, s = s0 + Math.min(CHUNK - 0.01, Math.max(0.01, z)), h = groundHeight(x, s);
      const e = Math.max(1.2, Math.abs(x) * 0.05);
      n.set(-(groundHeight(x + e, s) - h) / e, 1, (groundHeight(x, s + 2) - h) / 2).normalize();
      pos.setXYZ(i, x, h, -z); nor.setXYZ(i, n.x, n.y, n.z);
      c.copy(rock).lerp(snow, smooth(0.42, 0.68, n.y + (noise(x * 0.09, s * 0.09) - 0.5) * 0.24)); col.setXYZ(i, c.r, c.g, c.b); i++;
    }
    for (const a of [pos, nor, col]) a.needsUpdate = true;
    const r = seeded(index * 7919 + 13), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < TREES; i++) {
      const x = (r() < 0.5 ? -1 : 1) * (8.5 + Math.pow(r(), 1.7) * 105), z = r() * CHUNK, k = here === 'snow' ? 0.8 + r() * 1.15 : 0, h = groundHeight(x, s0 + z);
      const steep = Math.abs(groundHeight(x + 2, s0 + z) - h) > 2.6;
      m.compose(new THREE.Vector3(x, h - 0.4, -z), q.setFromAxisAngle(up, r() * 6.28), new THREE.Vector3().setScalar(steep ? 0 : k)); this.trees.setMatrixAt(i, m);
    }
    this.trees.instanceMatrix.needsUpdate = true;
    this.bridge.visible = here === 'bridge'; this.tunnel.visible = here === 'tunnel'; this.poles.visible = here === 'snow';
    this.mouthIn.visible = here === 'tunnel' && sectionAt(s0 - 1).surface !== 'tunnel';
    this.mouthOut.visible = here === 'tunnel' && sectionAt(s0 + CHUNK + 1).surface !== 'tunnel';
  }
}

function nightSky(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTime: { value: 0 }, uMoon: { value: MOON }, uFog: { value: new THREE.Color(SNOW_FOG) } },
    vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vP; uniform float uTime; uniform vec3 uMoon, uFog;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 d = normalize(vP); float y = d.y;
        vec3 col = mix(vec3(0.075, 0.125, 0.23), vec3(0.008, 0.013, 0.036), smoothstep(0.0, 0.6, y));
        vec2 g = d.xz / (abs(y) + 0.35) * 90.0; float st = h(floor(g)); col += step(0.9955, st) * smoothstep(0.5, 0.1, length(fract(g) - 0.5)) * smoothstep(0.1, 0.4, y) * (0.5 + 0.5 * sin(uTime * 2.0 + st * 900.0));
        float m = dot(d, uMoon); col += vec3(0.9, 0.95, 1.0) * smoothstep(0.9992, 0.9995, m) * 1.7 + vec3(0.25, 0.36, 0.6) * pow(max(m, 0.0), 90.0) * 0.5;
        float a = atan(d.x, -d.z), w = n(vec2(a * 2.2 + uTime * 0.02, uTime * 0.04)), band = 0.30 + w * 0.22;
        float cur = smoothstep(band - 0.035, band, y) * exp(-(y - band) * 7.5) * n(vec2(a * 26.0 + uTime * 0.25, y * 2.0)) * smoothstep(0.25, 0.7, n(vec2(a * 1.6 - uTime * 0.015, 3.0)));
        col += mix(vec3(0.10, 0.95, 0.55), vec3(0.45, 0.25, 0.95), smoothstep(band, band + 0.26, y)) * cur * 0.62;
        float r1 = 0.035 + n(vec2(a * 5.0, 1.0)) * 0.085 + n(vec2(a * 17.0, 2.0)) * 0.03;
        col = mix(col, vec3(0.055, 0.085, 0.155) * (0.7 + n(vec2(a * 40.0, y * 60.0)) * 0.6), smoothstep(r1 + 0.003, r1 - 0.003, y));
        col = mix(col, uFog, smoothstep(0.035, -0.02, y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  m.frustumCulled = false;
  return m;
}

/** The moving world outside the train. */
export class TrainExterior {
  readonly group = new THREE.Group();
  readonly sky = nightSky();
  private chunks: Chunk[] = [];
  private sleepers: THREE.InstancedMesh;

  constructor() {
    const open = outside(1, 0.7), inside = outside(0.12, 1.4), tree = pine();
    const bridge = bridgePiece(), tunnel = tunnelPiece(), portal = portalPiece();
    const poles = mergeGeometries([-20, -60].flatMap((z) => [block(3.7, 1.9, z, 0.2, 7.4, 0.2, 0x4b5160), block(2.2, 5.3, z, 3.2, 0.12, 0.12, 0x4b5160)]).concat([block(1.0, 5.0, -40, 0.03, 0.03, 80, 0x15171c)]));
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
    for (let i = 0; i < COUNT; i++) {
      const c = new Chunk(open, tree, mesh(bridge, open), mesh(tunnel, inside), mesh(portal, open), mesh(portal, open), mesh(poles, open));
      this.chunks.push(c); this.group.add(c.group);
    }
    for (const s of [-1, 1]) { const rail = mesh(block(s * 0.75, RAIL_Y + 0.08, -300, 0.08, 0.16, 1000, 0x9aa6bd), open); rail.frustumCulled = false; this.group.add(rail); }
    this.sleepers = new THREE.InstancedMesh(block(0, RAIL_Y - 0.05, 0, 2.6, 0.14, 0.28, 0x55504e), open, 260);
    this.sleepers.frustumCulled = false;
    for (let i = 0; i < 260; i++) this.sleepers.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, 60 - i * 1.25));
    this.group.add(this.sleepers);
  }

  update(s: number, time: number, eye: THREE.Vector3) {
    const first = Math.floor(s / CHUNK) - BEHIND;
    for (const c of this.chunks) {
      // Each chunk owns the indices equal to its slot modulo COUNT, so only one rebuilds at a time.
      const slot = this.chunks.indexOf(c), index = first + ((((slot - first) % COUNT) + COUNT) % COUNT);
      c.fill(index);
      c.group.position.z = s - index * CHUNK;
    }
    this.sleepers.position.z = s % 1.25;
    this.sky.position.copy(eye);
    this.sky.material.uniforms.uTime.value = time;
  }
}
