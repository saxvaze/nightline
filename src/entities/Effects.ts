import * as THREE from 'three';
import type { P3 } from '../world/Collision';

const MAX = 900, BEAMS = 72, GLYPHS = 72, HOLES = 90, UP = new THREE.Vector3(0, 1, 0);
const rnd = (k: number) => (Math.random() - 0.5) * 2 * k;

const NOISE = 'float hash(float n) { return fract(sin(n) * 43758.5453); }';

/** Light drawn between two points: shots and electric arcs. A flat strip that always turns to the viewer. */
const BEAM_VERTEX = `
  attribute vec3 aFrom, aTo, aTint; attribute vec4 aState; uniform float uTime;
  varying vec3 vTint; varying vec4 vState; varying vec2 vAt; varying float vLen; ${NOISE}
  void main() {
    vec3 axis = aTo - aFrom; float len = max(0.001, length(axis)); axis /= len;
    float u = position.y, step24 = floor(u * 24.0 + 0.5);
    vec3 p = aFrom + axis * len * u, side = normalize(cross(axis, cameraPosition - p) + 1e-5), lift = cross(axis, side);
    float frame = floor(uTime * 45.0), env = sin(3.14159 * u) * aState.z;
    p += side * (hash(step24 * 7.1 + aState.y + frame) - 0.5) * 2.0 * env + lift * (hash(step24 * 3.7 + aState.y * 2.0 + frame) - 0.5) * 2.0 * env;
    // Thin next to the eye, and never thinner than about a pixel far away.
    float d = distance(cameraPosition, p), w = aState.w * mix(0.3, 1.0, smoothstep(0.4, 5.0, d)) + d * 0.0022;
    vTint = aTint; vState = aState; vAt = vec2(position.x * 2.0, u); vLen = len;
    gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * w, 1.0);
  }`;
const BEAM_FRAGMENT = `
  varying vec3 vTint; varying vec4 vState; varying vec2 vAt; varying float vLen; uniform float uTime; ${NOISE}
  void main() {
    float k = vState.x, x = abs(vAt.x), core = smoothstep(0.24, 0.04, x), halo = pow(1.0 - x, 3.0);
    if (vState.z > 0.0) { gl_FragColor = vec4((vTint * (core * 3.0 + halo * 0.8) + core * 1.2) * k, 1.0); return; }
    // The bolt burns out first and leaves a broken trail that thins away.
    float cell = floor(vAt.y * vLen * 5.0), gone = step(hash(cell + vState.y), smoothstep(0.75, 0.0, k) * 1.05);
    float head = exp(-abs(vAt.y - (1.0 - k) * 4.0) * vLen * 0.35);
    float hot = pow(k, 5.0);
    vec3 c = vTint * (core * (hot * 4.0 + 0.55 * k) + halo * (hot * 0.9 + 0.22 * k)) + vec3(core * (hot * 2.2 + head * 2.5));
    gl_FragColor = vec4(c * (1.0 - gone * (1.0 - hot)), 1.0);
  }`;

/** Flat shapes of light: 0 gun flash, 1 shock ring, 2 hexagon ripple on armour, 3 hot mark on a wall. */
const GLYPH_VERTEX = `
  attribute vec3 aPos, aDir, aTint; attribute vec4 aState; varying vec3 vTint; varying vec4 vState; varying vec2 vAt;
  void main() {
    float age = 1.0 - aState.x, open = 1.0 - pow(1.0 - age, 3.0);
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    if (dot(aDir, aDir) > 0.5) { r = normalize(cross(abs(aDir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), aDir)); u = cross(aDir, r); }
    float size = aState.w * (aState.z == 1.0 ? 0.15 + 0.85 * open : aState.z == 0.0 ? 0.75 + 0.25 * open : 1.0);
    vTint = aTint; vState = aState; vAt = position.xy * 2.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPos + (r * position.x + u * position.y) * size, 1.0);
  }`;
const GLYPH_FRAGMENT = `
  varying vec3 vTint; varying vec4 vState; varying vec2 vAt; ${NOISE}
  float hexDist(vec2 p) { p = abs(p); return max(p.x * 0.866 + p.y * 0.5, p.y); }
  void main() {
    vec2 p = vAt; float k = vState.x, age = 1.0 - k, r = length(p), a = atan(p.y, p.x), edge = smoothstep(1.0, 0.7, r); vec3 c;
    if (vState.z < 0.5) {
      float core = exp(-r * r * 38.0), rays = pow(abs(cos(a * 2.0 + vState.y)), 46.0) * exp(-r * 4.2) + pow(abs(cos(a * 3.0 - vState.y * 2.0)), 70.0) * exp(-r * 6.5) * 0.7;
      float streak = exp(-abs(p.y) * 46.0) * exp(-abs(p.x) * 2.6), hex = smoothstep(0.045, 0.0, abs(hexDist(p) - 0.2 - age * 0.5)) * (0.35 + k);
      c = vTint * (core * 1.5 + rays * 1.5 + streak * 1.0 + hex * 0.8 + exp(-r * 5.0) * 0.12) + vec3(core * 0.9 + streak * 0.15); c *= k * edge;
    } else if (vState.z < 1.5) {
      float line = smoothstep(0.07, 0.0, abs(r - 0.86)), gaps = 0.25 + 0.75 * step(0.3, fract(a * 1.9099 + vState.y));
      c = vTint * (line * gaps * 2.6 + smoothstep(0.4, 0.86, r) * step(r, 0.86) * 0.18) * k * k;
    } else if (vState.z < 2.5) {
      vec2 g = p * 4.2, s = vec2(1.0, 1.732), h1 = mod(g, s) - s * 0.5, h2 = mod(g - s * 0.5, s) - s * 0.5, h = dot(h1, h1) < dot(h2, h2) ? h1 : h2, id = g - h;
      float cell = max(abs(h.x), abs(h.x) * 0.5 + abs(h.y) * 0.866), rim = smoothstep(0.38, 0.48, cell), far = length(id) / 4.2;
      float wave = exp(-pow((far - age * 1.1) * 4.5, 2.0)), blink = step(0.35, hash(dot(id, vec2(3.1, 7.7)) + vState.y));
      c = vTint * (rim * (wave * 2.6 + 0.25 * k) + (1.0 - rim) * wave * blink * 0.7) * k + (vTint * 1.2 + 0.5) * exp(-r * r * 70.0) * k * k; c *= edge;
    } else {
      float d = hexDist(p), rim = smoothstep(0.09, 0.0, abs(d - 0.6)), heat = exp(-r * r * 9.0);
      c = mix(vec3(1.0, 0.16, 0.02), vTint, smoothstep(0.35, 0.9, k)) * (heat * 2.6 * k * k + rim * 1.1 * pow(k, 4.0)) + vec3(heat * 2.0 * pow(k, 8.0)); c *= edge;
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

/**
 * A pool of short-lived shapes drawn in one call. `state` is: life left 1..0, a random seed, and two values
 * whose meaning the shader decides.
 */
class Pool {
  readonly mesh: THREE.Mesh;
  private left: Float32Array;
  private span: Float32Array;
  private at = 0;
  private geo = new THREE.InstancedBufferGeometry();
  private state: THREE.InstancedBufferAttribute;
  private busy = true;

  constructor(private count: number, shape: THREE.BufferGeometry, private vectors: string[], vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
    this.left = new Float32Array(count); this.span = new Float32Array(count).fill(1);
    this.geo.index = shape.index; this.geo.setAttribute('position', shape.attributes.position); this.geo.instanceCount = count;
    for (const n of vectors) this.geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    this.geo.setAttribute('aState', (this.state = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)));
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader }));
    this.mesh.frustumCulled = false;
  }

  add(life: number, z: number, w: number, ...values: P3[]) {
    const i = this.at; this.at = (i + 1) % this.count;
    this.left[i] = this.span[i] = life;
    this.vectors.forEach((n, k) => { const v = values[k], a = this.geo.attributes[n]; a.setXYZ(i, v.x, v.y, v.z); a.needsUpdate = true; });
    this.state.setXYZW(i, 1, Math.random() * 100, z, w); this.busy = true;
  }

  update(dt: number) {
    if (!this.busy) return;
    this.busy = false;
    for (let i = 0; i < this.count; i++) {
      if (this.left[i] > 0) { this.left[i] -= dt; this.busy = true; }
      const k = Math.max(0, this.left[i] / this.span[i]);
      this.state.setX(i, k); if (!k) this.state.setW(i, 0);
    }
    this.state.needsUpdate = true; this.mesh.visible = this.busy;
  }
}

/** Pools for everything short-lived: flashes, beams, arcs, sparks, smoke and bullet holes. */
export class Effects {
  readonly group = new THREE.Group();
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private square = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private fall = new Float32Array(MAX);
  private base = new Float32Array(MAX * 3);
  private cursor = 0;
  private points: THREE.Points;
  private time = { value: 0 };
  private beams: Pool;
  private glyphs: Pool;
  private holes: THREE.InstancedMesh;
  private holeAt = 0;
  private flashes: { light: THREE.PointLight; life: number; power: number }[] = [];

  constructor(dot: THREE.Texture) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aSquare', new THREE.BufferAttribute(this.square, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uDot: { value: dot } },
      vertexShader: 'attribute vec4 aColor; attribute float aSize, aSquare; varying vec4 vC; varying float vS; void main() { vC = aColor; vS = aSquare; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(300.0, aSize * 900.0 / max(0.1, -mv.z)); }',
      fragmentShader: 'uniform sampler2D uDot; varying vec4 vC; varying float vS; void main() { vec2 q = abs(gl_PointCoord - 0.5); float m = vS > 0.5 ? step(max(q.x, q.y), 0.3) : texture2D(uDot, gl_PointCoord).a; gl_FragColor = vec4(vC.rgb * vC.a * m, 1.0); }',
    }));
    this.points.frustumCulled = false;
    const strip = new THREE.PlaneGeometry(1, 1, 1, 24).translate(0, 0.5, 0);
    this.beams = new Pool(BEAMS, strip, ['aFrom', 'aTo', 'aTint'], BEAM_VERTEX, BEAM_FRAGMENT, { uTime: this.time });
    this.glyphs = new Pool(GLYPHS, new THREE.PlaneGeometry(1, 1), ['aPos', 'aDir', 'aTint'], GLYPH_VERTEX, GLYPH_FRAGMENT, {});
    this.holes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.045, 6), new THREE.MeshBasicMaterial({ color: 0x050506, polygonOffset: true, polygonOffsetFactor: -2 }), HOLES);
    this.holes.frustumCulled = false;
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < HOLES; i++) this.holes.setMatrixAt(i, none);
    this.group.add(this.points, this.beams.mesh, this.glyphs.mesh, this.holes);
    for (let i = 0; i < 3; i++) { const light = new THREE.PointLight(0xffffff, 0, 15, 1.8); this.group.add(light); this.flashes.push({ light, life: 0, power: 0 }); }
  }

  particle(p: P3, vx: number, vy: number, vz: number, color: THREE.Color, size: number, life: number, gravity: number, square = false) {
    const i = this.cursor; this.cursor = (i + 1) % MAX;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.base.set([color.r, color.g, color.b], i * 3);
    this.size[i] = size; this.life[i] = this.span[i] = life; this.fall[i] = gravity; this.square[i] = Number(square);
  }

  private glyph(kind: 0 | 1 | 2 | 3, p: P3, color: THREE.Color, size: number, life: number, dir: P3 = { x: 0, y: 0, z: 0 }) {
    this.glyphs.add(life, kind, size, p, dir, { x: color.r, y: color.g, z: color.b });
  }

  /** Electricity between two points. */
  arc(a: P3, b: P3, color: THREE.Color, life = 0.16, wild = 0.07) {
    this.beams.add(life, wild, 0.03, a, b, { x: color.r, y: color.g, z: color.b });
  }

  private shards(p: P3, dir: P3, color: THREE.Color, count: number, speed: number) {
    for (let i = 0; i < count; i++) { const s = speed * (0.3 + Math.random()); this.particle(p, (dir.x + rnd(0.7)) * s, (dir.y + rnd(0.6) + 0.25) * s, (dir.z + rnd(0.7)) * s, color, 0.012 + Math.random() * 0.02, 0.18 + Math.random() * 0.34, 7, true); }
  }

  sparks(p: P3, n: P3, kind: string, count = 9, tint = '#ffb45a') {
    const c = new THREE.Color(kind === 'metal' ? '#ffb45a' : '#b9c4d6').multiplyScalar(kind === 'concrete' ? 0.7 : 3.2), t = new THREE.Color(tint);
    for (let i = 0; i < count; i++) {
      const s = 1.4 + Math.random() * 4.2, own = i % 3 === 0;
      this.particle(p, (n.x + rnd(0.75)) * s, (n.y + (Math.random() - 0.2) * 1.1) * s, (n.z + rnd(0.75)) * s, own ? t.clone().multiplyScalar(2.6) : c, 0.012 + Math.random() * 0.016, 0.16 + Math.random() * 0.36, 11, own);
    }
    this.glyph(3, { x: p.x + n.x * 0.02, y: p.y + n.y * 0.02, z: p.z + n.z * 0.02 }, t, 0.3, 0.9, n);
    this.particle(p, n.x * 0.5, 0.35, n.z * 0.5, new THREE.Color('#8d97ad').multiplyScalar(0.16), 0.3, 0.6, -0.3);
  }

  /** A shot landing on somebody: their armour lights up in hexagons and current runs over the body. */
  bodyHit(p: P3, back: P3, middle: P3, tint: string, head: boolean, full = true) {
    const c = new THREE.Color(tint), at = { x: p.x + back.x * 0.06, y: p.y + back.y * 0.06, z: p.z + back.z * 0.06 };
    this.glyph(2, at, c, head ? 0.62 : 0.5, 0.26);
    this.shards(p, back, c.clone().multiplyScalar(3), full ? 7 : 3, 3.4);
    if (!full) return;
    if (head) this.glyph(1, at, new THREE.Color('#ffffff'), 0.75, 0.22);
    for (let i = 0; i < 2; i++) this.arc(at, { x: middle.x + rnd(0.3), y: middle.y + rnd(0.55), z: middle.z + rnd(0.3) }, c, 0.14);
    this.flash({ x: p.x + back.x * 0.7, y: p.y + back.y * 0.7 + 0.2, z: p.z + back.z * 0.7 }, tint, 5);
  }

  /** Somebody goes down: their gear shorts out. */
  shutdown(middle: P3, tint: string) {
    const c = new THREE.Color(tint), ground = { x: middle.x, y: Math.max(0.05, middle.y - 1), z: middle.z };
    this.glyph(1, middle, c, 2.2, 0.38); this.glyph(1, ground, c, 2.8, 0.55, UP);
    for (let i = 0; i < 5; i++) this.arc({ x: middle.x + rnd(0.25), y: middle.y + 0.6, z: middle.z + rnd(0.25) }, { x: middle.x + rnd(0.6), y: ground.y + Math.random() * 0.5, z: middle.z + rnd(0.6) }, c, 0.18 + Math.random() * 0.26, 0.13);
    for (let i = 0; i < 22; i++) this.particle({ x: middle.x + rnd(0.3), y: middle.y + rnd(0.7), z: middle.z + rnd(0.3) }, rnd(0.5), 0.4 + Math.random() * 1.6, rnd(0.5), c.clone().multiplyScalar(2.4), 0.012 + Math.random() * 0.02, 0.5 + Math.random() * 0.7, -0.6, true);
    this.flash(middle, tint, 40);
  }

  hole(p: P3, n: P3) {
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(n.x, n.y, n.z), new THREE.Vector3(), Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP);
    m.setPosition(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012);
    this.holes.setMatrixAt(this.holeAt, m); this.holeAt = (this.holeAt + 1) % HOLES;
    this.holes.instanceMatrix.needsUpdate = true;
  }

  tracer(a: P3, b: P3, color: string, width = 0.09) {
    if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.5) return;
    const c = new THREE.Color(color);
    this.beams.add(0.24, 0, width, a, b, { x: c.r, y: c.g, z: c.b });
  }

  /** Takes over the dimmest light, so a small hit never cuts off a gun flash. */
  flash(p: P3, color: string, power: number) {
    const f = this.flashes.reduce((a, b) => (b.power * b.life < a.power * a.life ? b : a));
    if (f.power * f.life > power) return;
    f.light.position.set(p.x, p.y, p.z); f.light.color.set(color); f.power = power; f.life = 1;
  }

  /** `size` is the width of the flash in metres. */
  muzzle(p: P3, d: P3, color: string, size = 0.6, power = 34) {
    const c = new THREE.Color(color), front = { x: p.x + d.x * 0.05, y: p.y + d.y * 0.05, z: p.z + d.z * 0.05 };
    this.glyph(0, front, c, size, 0.075);
    this.glyph(1, front, c, size * 0.42, 0.11, d);
    for (let i = 0; i < 5; i++) { const s = 4 + Math.random() * 8; this.particle(p, d.x * s + rnd(1), d.y * s + rnd(1), d.z * s + rnd(1), c.clone().multiplyScalar(3), 0.008 + Math.random() * 0.01, 0.1, 0, true); }
    this.particle(p, d.x * 0.6, 0.35, d.z * 0.6, c.clone().multiplyScalar(0.05), 0.16, 0.4, -0.5);
    // The light sits ahead of the barrel, so it falls on the street and not all on the gun.
    this.flash({ x: p.x + d.x * 0.9, y: p.y + d.y * 0.9 + 0.1, z: p.z + d.z * 0.9 }, color, power);
  }

  burst(p: P3) {
    const blue = new THREE.Color('#58d8ff');
    this.flash(p, '#9fdcff', 170);
    this.particle(p, 0, 0, 0, new THREE.Color('#ffc27a').multiplyScalar(5), 1.1, 0.13, 0);
    this.glyph(0, p, blue, 3.2, 0.16); this.glyph(1, p, blue, 4.4, 0.42); this.glyph(1, p, blue, 5.2, 0.5, UP);
    for (let i = 0; i < 8; i++) this.arc(p, { x: p.x + rnd(1.3), y: p.y + rnd(1), z: p.z + rnd(1.3) }, blue, 0.15 + Math.random() * 0.3, 0.16);
    for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, e = Math.random() * 2 - 0.7, s = 2 + Math.random() * 8, cold = i % 2 === 0; this.particle(p, Math.cos(a) * s, e * s * 0.7, Math.sin(a) * s, new THREE.Color(cold ? '#58d8ff' : i % 3 ? '#ff8a3a' : '#ffe0a0').multiplyScalar(3), 0.02 + Math.random() * 0.03, 0.35 + Math.random() * 0.6, 9, cold); }
    for (let i = 0; i < 9; i++) this.particle(p, rnd(1), Math.random() * 1.4, rnd(1), new THREE.Color('#5d6478').multiplyScalar(0.22), 0.8, 1.1, -0.4);
  }

  /** A boost pad throwing somebody upwards. It happens under the player, so most of it goes outwards. */
  launch(p: P3, tint: string) {
    const c = new THREE.Color(tint), low = { x: p.x, y: p.y + 0.12, z: p.z };
    this.glyph(1, low, c, 5.5, 0.5, UP); this.glyph(1, low, c, 3, 0.32, UP);
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28; this.arc(low, { x: p.x + Math.cos(a) * 1.5, y: p.y + 0.1 + Math.random() * 0.5, z: p.z + Math.sin(a) * 1.5 }, c, 0.14 + Math.random() * 0.2, 0.12); }
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, s = 1.5 + Math.random() * 4; this.particle(low, Math.cos(a) * s, 0.6 + Math.random() * 3.4, Math.sin(a) * s, c.clone().multiplyScalar(2.6), 0.014 + Math.random() * 0.024, 0.4 + Math.random() * 0.5, 5, true); }
    this.flash({ x: p.x, y: p.y + 0.8, z: p.z }, tint, 60);
  }

  /** Light left behind in the air by somebody flying from a pad. */
  trail(p: P3, tint: string) { const c = new THREE.Color(tint).multiplyScalar(1.6); for (const s of [-0.16, 0.16]) this.particle({ x: p.x + s, y: p.y + 0.05, z: p.z + rnd(0.08) }, rnd(0.2), 0.1, rnd(0.2), c, 0.035, 0.55, 0.6); }

  update(dt: number) {
    this.time.value = (this.time.value + dt) % 100;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3, a = Math.max(0, this.life[i] / this.span[i]);
      this.vel[k + 1] -= this.fall[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] = Math.max(0.02, this.pos[k + 1] + this.vel[k + 1] * dt); this.pos[k + 2] += this.vel[k + 2] * dt;
      this.col.set([this.base[k], this.base[k + 1], this.base[k + 2], a * a], i * 4);
    }
    for (const n of ['position', 'aColor', 'aSize', 'aSquare']) this.points.geometry.attributes[n].needsUpdate = true;
    this.beams.update(dt); this.glyphs.update(dt);
    for (const f of this.flashes) { f.life = Math.max(0, f.life - dt * 12); f.light.intensity = f.power * f.life * f.life; }
  }
}
