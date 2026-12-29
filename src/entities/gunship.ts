import * as THREE from 'three';
import type { CollisionWorld, P3 } from '../world/Collision';
import { rayBox } from '../world/Collision';
import { hdr, type Materials } from '../world/materials';
import { clamp, damp } from '../world/random';
import { SURF, Sculpt, grid, outward, tube, type Ring, type V3 } from '../world/sculpt';
import type { Effects } from './Effects';
import { ENGINE_HEALTH, GunshipMind, PHASES } from './gunshipMind';

const WHITE = 0xdfe4ec, BLUE = 0x1b4fa8, GREY = 0x59606c, DARK = 0x23262d, BLACK = 0x0a0b0e;
const HOT = new THREE.Color();
/** Middle of each engine, nose towards -z. The hit boxes and the model share it. */
const ENGINE: [number, number, number] = [3.1, 0.25, 1.9], REACH = 1.25, GUN: [number, number, number] = [0, -1.5, -3.6], LAMP: [number, number, number] = [0, -1.35, -1.6];
const RADIUS = 28, HEIGHT = 8.2, SWING = 1.35, BEAM = 2.7, GAP = 0.11;

/** What the gunship needs from the fight. */
export interface Hunt {
  eye: THREE.Vector3; pos: THREE.Vector3; alive: boolean; easy: boolean; world: CollisionWorld; fx: Effects;
  shoot(from: THREE.Vector3, end: THREE.Vector3, hit: boolean): void;
  sound(name: 'charge' | 'blast', at: THREE.Vector3): void;
}

function body(): Sculpt {
  const s = new Sculpt(), hull = (rings: Ring[], square = 3.4) => tube(rings, { seg: 26, square, smooth: 3 }).rotateX(-Math.PI / 2);
  s.add(hull([[-5.6, 0.3, 0.22, 0, 0.6], [-4.4, 0.5, 0.42, 0, 0.5], [-2.2, 0.95, 0.85, 0, 0.2], [0.4, 1.3, 1.12, 0, 0], [2.4, 1.22, 1.02, 0, -0.08], [4.2, 0.92, 0.74, 0, -0.25], [5.4, 0.5, 0.36, 0, -0.45], [5.8, 0.2, 0.12, 0, -0.52]]), SURF.paint, WHITE, {}, 40);
  s.add(hull([[1.0, 0.78, 0.2, 0, 0.92], [1.9, 0.86, 0.5, 0, 0.72], [3.4, 0.74, 0.5, 0, 0.42], [4.7, 0.46, 0.3, 0, 0.05], [5.2, 0.2, 0.08, 0, -0.18]], 2.6), SURF.glass, 0x080b12, {}, 60);
  s.box(SURF.glow, hdr('#ff2a22', 3), 0, -0.02, -5.18, 0.85, 0.05, 0.12); for (const e of [-1, 1]) s.box(SURF.glow, hdr('#ff2a22', 3), e * 0.55, 0.04, -4.86, 0.36, 0.05, 0.1, { ry: e * -0.8 });
  // Belly, spine, panels
  s.box(SURF.polymer, DARK, 0, -1.08, 0.2, 1.5, 0.3, 5.2, { r: 0.08 }); s.box(SURF.armour, GREY, 0, 1.12, 1.0, 0.7, 0.34, 3.6, { r: 0.1 }); for (let i = 0; i < 7; i++) s.box(SURF.rubber, BLACK, 0, 1.3, -0.4 + i * 0.4, 0.44, 0.02, 0.18);
  for (const z of [-2.6, -0.9, 0.9, 2.3]) for (const e of [-1, 1]) s.box(SURF.rubber, 0x3a3f49, e * (z < -2 ? 1.17 : z > 2 ? 0.94 : 1.27), 0.0, z, 0.05, 1.3, 0.035);
  for (const e of [-1, 1]) { s.box(SURF.paint, BLUE, e * 1.22, 0.34, -0.2, 0.18, 0.3, 3.4, { r: 0.05 }); s.box(SURF.armour, GREY, e * 1.24, -0.5, -0.6, 0.24, 0.34, 2.6, { r: 0.06 }); s.box(SURF.polymer, BLACK, e * 1.31, -0.05, -1.6, 0.05, 0.62, 1.0, { r: 0.02 }); }
  // Fans in the shoulders, wings, engines
  for (const e of [-1, 1]) {
    s.box(SURF.paint, WHITE, e * 2.1, 0.32, 1.7, 2.0, 0.28, 2.0, { rz: e * -0.05, ry: e * 0.18, r: 0.1 }); s.box(SURF.paint, BLUE, e * 2.0, 0.47, 1.0, 1.7, 0.04, 0.2, { ry: e * 0.18, r: 0.01 });
    s.box(SURF.alu, GREY, e * 1.75, 0.0, -2.0, 1.0, 0.22, 0.8, { r: 0.06 }); s.rod(SURF.paint, WHITE, e * 2.65, 0.0, -2.0, 0.92, 0.42, { seg: 32 }); s.rod(SURF.rubber, BLACK, e * 2.65, 0.215, -2.0, 0.76, 0.02, { seg: 28 }); s.rod(SURF.rubber, BLACK, e * 2.65, -0.215, -2.0, 0.76, 0.02, { seg: 28 }); s.rod(SURF.glow, hdr('#7fc8ff', 2.2), e * 2.65, -0.235, -2.0, 0.5, 0.015, { seg: 24 }); for (let i = 0; i < 6; i++) for (const y of [0.235, -0.25]) s.box(SURF.alu, GREY, e * 2.65, y, -2.0, 1.48, 0.02, 0.12, { ry: (i * Math.PI) / 6 });
    const [x, y, z] = ENGINE;
    s.rod(SURF.paint, WHITE, e * x, y, z - 0.35, 0.94, 2.5, { axis: 'z', seg: 32, top: 0.98 }); s.rod(SURF.armour, GREY, e * x, y, z - 1.75, 0.98, 0.4, { axis: 'z', seg: 32, top: 0.9 }); s.rod(SURF.rubber, BLACK, e * x, y, z - 1.96, 0.72, 0.03, { axis: 'z', seg: 28 }); for (let i = 0; i < 8; i++) s.box(SURF.alu, GREY, e * x, y, z - 1.98, 1.4, 0.05, 0.03, { rz: (i * Math.PI) / 8 });
    s.rod(SURF.steel, 0x54565c, e * x, y, z + 0.98, 0.94, 0.26, { axis: 'z', seg: 40, top: 0.9 }); for (const q of [-1.0, -0.2, 0.55]) s.rod(SURF.steel, DARK, e * x, y, z + q, 0.99, 0.06, { axis: 'z', seg: 32 }); s.box(SURF.paint, BLUE, e * (x + 0.93), y + 0.1, z - 0.4, 0.12, 0.5, 1.2, { r: 0.04 });
    // The nozzle: leaves that lap over one another and close towards the end, heat colours running back along them, and a dark throat inside
    for (let i = 0; i < 18; i++) for (const lap of [0, 1]) {
      const a = ((i + lap * 0.5) / 18) * 6.283, half = lap ? 0.1 : 0.165, out = lap ? 0.022 : 0, rows = [0, 0.25, 0.5, 0.75, 1].map((t): V3[] => { const rad = 0.915 + out - 0.21 * t ** 1.6, wide = half * (1 - 0.16 * t); return [-1, -0.5, 0, 0.5, 1].map((u): V3 => [e * x + Math.cos(a + u * wide) * rad, y + Math.sin(a + u * wide) * rad, z + 1.08 + t * 0.5]); }), back = rows.map((q) => q.map(([px, py, pz]): V3 => { const l = Math.hypot(px - e * x, py - y), k = (l - 0.024) / l; return [e * x + (px - e * x) * k, y + (py - y) * k, pz]; }));
      s.add(outward(grid(rows.map((q, j) => [...q, ...[...back[j]].reverse()]), { ring: true, caps: true }), [e * x + Math.cos(a) * 0.8, y + Math.sin(a) * 0.8, z + 1.33]), SURF.steel, 0x7a7c82, {}, 35);
      s.tint((_x, _y, pz, c) => { const t = (pz - z - 1.08) / 0.5; c.lerp(HOT.set(t > 0.62 ? 0x3c4a6e : 0x7d6046), Math.min(0.75, Math.max(0, t * 1.3 - 0.1))).multiplyScalar(lap ? 1 : 0.72); });
    }
    s.add(outward(grid([[1.02, 0.86], [1.3, 0.8], [1.5, 0.7]].map(([dz, rad]) => Array.from({ length: 36 }, (_, i): V3 => [e * x + Math.cos((i / 36) * 6.283) * rad, y + Math.sin((i / 36) * 6.283) * rad, z + dz])), { ring: true }), [e * x, y, z + 9]), SURF.rubber, 0x17130f, {}, 80);
    // In front of the fire: the cone in the middle, two rings and the struts that hold them
    s.rod(SURF.steel, 0x3c3a3c, e * x, y, z + 1.42, 0.17, 0.2, { axis: 'z', seg: 24, top: 0.05 }); for (const q of [0.33, 0.54]) s.add(new THREE.TorusGeometry(q, 0.022, 6, 36), SURF.steel, 0x35332f, { x: e * x, y, z: z + 1.385 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; s.box(SURF.steel, 0x35332f, e * x + Math.cos(a) * 0.42, y + Math.sin(a) * 0.42, z + 1.38, 0.54, 0.028, 0.03, { rz: a, r: 0.006 }); }
    // Tail fins and lamps
    s.box(SURF.paint, WHITE, e * 0.75, 1.35, 4.7, 0.13, 1.7, 1.3, { rz: e * -0.42, rx: 0.3, r: 0.05 }); s.box(SURF.paint, BLUE, e * 1.04, 2.0, 4.95, 0.15, 0.42, 1.05, { rz: e * -0.42, rx: 0.3, r: 0.04 }); s.box(SURF.glow, hdr(e < 0 ? '#ff2a2a' : '#4dff9d', 4), e * 4.08, y, z - 0.6, 0.06, 0.1, 0.3); s.box(SURF.alu, GREY, e * 1.6, -0.5, 0.4, 0.9, 0.16, 0.4, { rz: e * 0.3 });
    s.box(SURF.polymer, DARK, e * 1.75, -0.72, 0.2, 0.52, 0.42, 1.5, { r: 0.05 }); for (const a of [-0.12, 0.12]) for (const b of [-0.1, 0.1]) s.rod(SURF.rubber, BLACK, e * 1.75 + a, -0.72 + b, -0.56, 0.075, 0.03, { axis: 'z', seg: 12 });
  }
  // Chin gun and searchlight housing
  s.ball(SURF.polymer, DARK, 0, -1.05, -3.0, 0.42, 0.4, 0.42, 18); s.box(SURF.alu, GREY, 0, -1.42, -3.1, 0.36, 0.3, 0.8, { r: 0.05 }); for (const e of [-0.1, 0.1]) { s.rod(SURF.steel, 0x4a505b, e, -1.5, -3.75, 0.045, 1.0, { axis: 'z', seg: 12 }); s.rod(SURF.steel, BLACK, e, -1.5, -4.2, 0.065, 0.2, { axis: 'z', seg: 12 }); }
  s.rod(SURF.polymer, DARK, 0, -1.24, -1.6, 0.42, 0.36, { seg: 24 }); s.rod(SURF.glow, hdr('#eaf4ff', 6), 0, -1.43, -1.6, 0.33, 0.02, { seg: 24 });
  return s;
}

const glow = (fragment: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color('#dcecff') }, uK: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform vec3 uColor; uniform float uK; varying vec2 vUv; void main() { float a; ${fragment} gl_FragColor = vec4(uColor * a * uK, 1.0); }` });

/** The machine over the helipad. What it decides is in `gunshipMind.ts`; this flies it, draws it and aims it. */
export class Gunship {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  readonly mind = new GunshipMind();
  /** Everything drawn that is not the ship itself: hide it from puddles. */
  readonly lights = new THREE.Group();
  gone = false;
  private frame: THREE.Group;
  private yaw = 0;
  private bank = 0;
  private angle = -Math.PI / 2;
  private swing = 1;
  private vel = new THREE.Vector3();
  private last = new THREE.Vector3();
  private spot = new THREE.Vector3();
  private aim = new THREE.Vector3();
  private gap = 0;
  private clock = 0;
  private burst = 0;
  private seen = false;
  private fires: { core: THREE.MeshBasicMaterial; heat: number }[] = [];
  private cone = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 1, 1, 32, 1, true).translate(0, -0.5, 0), glow('a = 0.085 * pow(vUv.y, 3.0) + 0.016 * vUv.y;'));
  private pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glow('float r = length(vUv - 0.5) * 2.0; a = smoothstep(1.0, 0.8, r) * 0.16 * (0.6 + 0.4 * r) + smoothstep(0.07, 0.0, abs(r - 0.9)) * 0.55;'));
  private line = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: hdr('#ff1a22', 5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));

  constructor(mats: Materials, private centre: THREE.Vector3) {
    this.frame = body().build(mats.model); this.root.add(this.frame);
    for (const e of [-1, 1]) {
      const core = new THREE.MeshBasicMaterial({ color: 0xffffff }), [x, y, z] = ENGINE;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.7, 28), core); disc.position.set(e * x, y, z + 1.34); this.frame.add(disc);
      for (let i = 0; i < 5; i++) for (const side of [-1, 1]) { const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.13), core); slot.position.set(e * x + side * 0.985, y, z - 0.75 + i * 0.26); this.frame.add(slot); }
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 1.1), core); lid.position.set(e * x, y - 0.985, z - 0.2); this.frame.add(lid);
      this.fires.push({ core, heat: 0 });
    }
    this.lights.add(this.cone, this.pool, this.line); for (const m of this.lights.children) { m.frustumCulled = false; m.renderOrder = 3; }
    this.pos.set(centre.x + 60, 26, centre.z - 70); this.last.copy(this.pos); this.spot.copy(centre);
    this.root.position.copy(this.pos);
  }

  get down() { return this.mind.phase === 'down'; }
  /** Share of each engine left, 0 to 1. */
  get engines() { return this.mind.engines.map((e) => e / ENGINE_HEALTH); }
  part(p: readonly [number, number, number], out = new THREE.Vector3()) { return this.frame.localToWorld(out.set(...p)); }
  engineAt(i: 0 | 1) { return this.part([ENGINE[0] * (i ? 1 : -1), ENGINE[1], ENGINE[2]]); }

  /** Where a shot meets it. */
  hitTest(o: P3, d: P3, max: number): { dist: number; part: 'hull' | 0 | 1 } | null {
    if (this.gone || this.down) return null;
    const inv = this.frame.matrixWorld.clone().invert(), lo = new THREE.Vector3(o.x, o.y, o.z).applyMatrix4(inv), ld = new THREE.Vector3(d.x, d.y, d.z).transformDirection(inv);
    let best: { dist: number; part: 'hull' | 0 | 1 } | null = null, limit = max;
    const box = (x: number, y: number, z: number, w: number, h: number, l: number, part: 'hull' | 0 | 1) => { const h0 = rayBox(lo, ld, { minX: x - w, maxX: x + w, minY: y - h, maxY: y + h, minZ: z - l, maxZ: z + l }, limit); if (h0) { limit = h0.dist; best = { dist: h0.dist, part }; } };
    for (const i of [0, 1] as const) box(ENGINE[0] * (i ? 1 : -1), ENGINE[1], ENGINE[2], REACH, REACH, 1.9, i);
    box(0, 0, 0, 1.3, 1.2, 5.4, 'hull'); for (const e of [-1, 1]) box(e * 2.6, 0, -2, 0.95, 0.25, 0.95, 'hull');
    return best;
  }

  update(dt: number, h: Hunt) {
    if (this.gone) return;
    this.clock += dt;
    const { mind, centre } = this, was = mind.phase, lamp = this.part(LAMP);
    if (was === 'search') {
      // The light wanders over the roof, more and more towards where you were last seen moving
      const k = 0.3 + 0.5 * Math.min(1, mind.t / PHASES.search), t = this.clock, tx = centre.x + Math.sin(t * 0.8) * 13, tz = centre.z + Math.sin(t * 1.13 + 1) * 13;
      const goal = new THREE.Vector3(tx + (h.pos.x - tx) * k, 0, tz + (h.pos.z - tz) * k).sub(this.spot), d = goal.length(); if (d > 0.01) this.spot.addScaledVector(goal, Math.min(1, ((mind.angry ? 9.5 : 7.5) * dt) / d));
      this.seen = h.alive && Math.hypot(this.spot.x - h.pos.x, this.spot.z - h.pos.z) < BEAM && h.world.clear(lamp, h.eye);
    } else { this.seen = false; const c = was === 'aim' || was === 'fire' ? this.aim : h.pos; this.spot.x = damp(this.spot.x, c.x, 3, dt); this.spot.z = damp(this.spot.z, c.z, 3, dt); }
    mind.update(dt, this.seen);
    if (mind.phase !== was) {
      if (mind.phase === 'aim') { this.aim.copy(h.eye); h.sound('charge', this.pos); }
      if (mind.phase === 'turn') this.swing = Math.random() < 0.5 ? -1 : 1;
    }
    if (mind.phase === 'down') this.fall(dt, h); else this.fly(dt, h);
    this.weapons(dt, h); this.draw(dt, h);
  }

  private fly(dt: number, h: Hunt) {
    const { mind, centre, clock } = this, p = mind.phase, turning = p === 'turn';
    // Round the roof: a slow drift while it hunts, a quick swing to another side afterwards
    this.angle += (turning ? (SWING / PHASES.turn) * this.swing * Math.min(1, mind.t * 1.6, (PHASES.turn - mind.t) * 1.6) * 1.25 : p === 'search' ? 0.075 * this.swing : 0) * dt;
    const want = new THREE.Vector3(centre.x + Math.cos(this.angle) * RADIUS, HEIGHT + Math.sin(clock * 0.8) * 0.5 - (turning ? 1.6 : 0), centre.z + Math.sin(this.angle) * RADIUS), k = p === 'arrive' ? 1.5 : 3.2;
    this.pos.set(damp(this.pos.x, want.x, k, dt), damp(this.pos.y, want.y, k, dt), damp(this.pos.z, want.z, k, dt));
    // It shows you its back while it turns away
    const look = p === 'aim' || p === 'fire' ? this.aim : turning ? h.pos : this.spot, face = Math.atan2(this.pos.x - look.x, this.pos.z - look.z) + (turning ? Math.PI + this.swing * 0.35 : 0), off = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw));
    this.yaw += clamp(off, -3.4 * dt, 3.4 * dt); this.bank = damp(this.bank, clamp(off, -1, 1) * 0.3, 4, dt);
    this.vel.copy(this.pos).sub(this.last).divideScalar(Math.max(dt, 1e-4)); this.last.copy(this.pos);
    for (const i of [0, 1] as const) if (mind.engines[i] <= 0 && Math.random() < dt * 26) { const at = this.engineAt(i); h.fx.particle(at, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2, hdr(Math.random() < 0.5 ? '#ff7a2a' : '#3a4048', Math.random() < 0.5 ? 1.8 : 0.35), 0.45, 1.1, -1.2); }
  }

  private fall(dt: number, h: Hunt) {
    if (this.mind.t <= dt * 1.5) { this.vel.set(this.pos.x - this.centre.x, 0, this.pos.z - this.centre.z).normalize().multiplyScalar(7); this.vel.y = 3; }
    this.vel.y -= 7 * dt; this.pos.addScaledVector(this.vel, dt); this.yaw += dt * (1.4 + this.mind.t * 1.2) * this.swing; this.bank = damp(this.bank, 0.7 * this.swing, 1.2, dt);
    if ((this.burst -= dt) <= 0) { this.burst = 0.22 + Math.random() * 0.2; const at = this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5)); h.fx.burst(at); h.sound('blast', at); }
    if (this.pos.y < -34) { this.gone = true; this.root.visible = this.lights.visible = false; }
  }

  private weapons(dt: number, h: Hunt) {
    const p = this.mind.phase; if (p !== 'aim' && p !== 'fire') return;
    // Its aim follows you slower than you can run: keep moving, or put something in between
    const to = h.eye.clone().add(new THREE.Vector3(0, -0.3, 0)).sub(this.aim), d = to.length(); if (d > 0.001) this.aim.addScaledVector(to, Math.min(1, ((p === 'aim' ? 6.5 : this.mind.angry ? 4.9 : 4.2) * dt) / d));
    if (p !== 'fire') return;
    this.gap -= dt; if (this.gap > 0) return; this.gap = GAP;
    const from = this.part(GUN), wide = 0.55, end = this.aim.clone().add(new THREE.Vector3((Math.random() - 0.5) * wide, (Math.random() - 0.5) * wide, (Math.random() - 0.5) * wide)), dir = end.clone().sub(from).normalize();
    const len = h.eye.distanceTo(from), near = from.clone().addScaledVector(dir, len), wall = h.world.raycast(from, dir, 120), hit = h.alive && near.distanceTo(h.eye.clone().add(new THREE.Vector3(0, -0.35, 0))) < 0.62 && (!wall || wall.dist > len - 0.3);
    h.shoot(from, from.clone().addScaledVector(dir, wall ? wall.dist : 120), hit);
  }

  private draw(dt: number, h: Hunt) {
    const { root, mind } = this, open = mind.open, p = mind.phase;
    root.position.copy(this.pos); root.rotation.set(clamp((Math.sin(this.yaw) * this.vel.x + Math.cos(this.yaw) * this.vel.z) * 0.012, -0.25, 0.25) - (p === 'turn' ? 0 : 0.14), this.yaw, this.bank + Math.sin(this.clock * 1.1) * 0.02, 'YXZ'); root.updateMatrixWorld(true);
    this.fires.forEach((f, i) => { const dead = mind.engines[i] <= 0; f.heat = damp(f.heat, dead ? 0 : open ? 1 : 0.12, 7, dt); const beat = 0.85 + 0.15 * Math.sin(this.clock * 22 + i); f.core.color.copy(dead ? new THREE.Color(0.02, 0.018, 0.018) : new THREE.Color('#7fc8ff').lerp(new THREE.Color('#ff9a1a'), smoothHeat(f.heat)).multiplyScalar((0.9 + f.heat * 5.5) * beat)); });
    const lit = p === 'search' || p === 'aim' || p === 'fire'; this.cone.visible = this.pool.visible = lit; this.line.visible = p === 'aim';
    if (lit) {
      const from = this.part(LAMP), to = this.spot, axis = from.clone().sub(to), len = axis.length(), warm = p === 'search' ? mind.found : 1;
      for (const m of [this.cone, this.pool]) (m.material as THREE.ShaderMaterial).uniforms.uColor.value.set('#dcecff').lerp(new THREE.Color('#ff3a2a'), warm);
      this.cone.position.copy(from); this.cone.scale.set(BEAM, len, BEAM); this.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()); this.pool.position.set(to.x, 0.09, to.z); this.pool.scale.setScalar(BEAM);
    }
    if (p === 'aim') { const from = this.part(GUN), dir = this.aim.clone().sub(from).normalize(), wall = h.world.raycast(from, dir, 120); this.line.position.copy(from); this.line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); this.line.scale.set(1, wall?.dist ?? 120, 1); }
  }
}
const smoothHeat = (h: number) => clamp((h - 0.15) / 0.4, 0, 1);
