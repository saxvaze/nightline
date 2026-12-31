import * as THREE from 'three';
import type { CollisionWorld } from './Collision';
import { DETAIL, weld } from './detail';
import { FIELD, LampField } from './LampField';
import { damp } from './random';

export interface Lamp {
  x: number; y: number; z: number;
  color: THREE.ColorRepresentation;
  power: number;
  range: number;
  /** 0 is steady, 1 is a dying tube. */
  flicker?: number;
  on?: boolean;
  /** Lights somebody the player has to find: stays real from further away. 1 is an ordinary lamp. */
  matters?: number;
}

interface Slot { light: THREE.PointLight; lamp: Lamp | null; level: number }
/** The lamp whose light casts shadows. `level` is how far it has taken over from the shadowless light in the same place. */
interface Key { light: THREE.SpotLight; lamp: Lamp | null; level: number; dir: THREE.Vector3 }

/** Set by the picture quality. Without shadows every lamp shines evenly in all directions. */
export const SHADOWS = { on: true, size: 1024, /** The still shadow of the moon wants to be drawn again. */ stale: false };
/** The most lamps that are real lights at once, by the picture quality. The others go on shining softly through `LampField`. */
export const LAMPS = { most: 99 };
/** Without shadows the moon would shine through every roof. So its shadow stays, coarser, and is drawn again only after this many metres or seconds. */
export const STILL = { metres: 6, seconds: 2, size: 1024, wider: 1.4 };
/** Whether the still shadow has to be drawn again. */
export const worn = (moved: number, age: number) => moved > STILL.metres || age > STILL.seconds;
/** On a phone, small and dull things live on this layer: the player sees them, the puddles do not. */
export const FLAT = 1;
/** How much of a lamp's light comes from the part that casts shadows. */
const KEY_SHARE = 0.8;
const DOWN = new THREE.Vector3(0, -1, 0), T = new THREE.Vector3();

/**
 * A map may hold a hundred lamps, but only the few nearest the player are real lights.
 * Lamps fade in and out as they change hands, so the swap is never seen.
 */
export class LightPool {
  readonly group = new THREE.Group();
  readonly lamps: Lamp[] = [];
  /** Scales every lamp: used for blackouts. */
  master = 1;
  /** Lamps change hands in the player's time, also while the world is slowed down. */
  haste = 1;
  private slots: Slot[] = [];
  private wanted = new Set<Lamp>();
  private timer = 0;
  private t = 0;
  /** One is enough: it fades out at the old lamp and in at the new one, and the ordinary light of each lamp fills the difference. */
  private key: Key;
  private lead: Lamp | null = null;
  private odd = false;
  private moon: { light: THREE.DirectionalLight; from: THREE.Vector3; reach: number; still: boolean; kept: boolean | null; at: THREE.Vector3; age: number } | null = null;

  constructor(count = 10) {
    for (let i = 0; i < Math.min(count, DETAIL.lamps); i++) {
      const light = new THREE.PointLight(0xffffff, 0, 10, 1.8);
      this.group.add(light);
      this.slots.push({ light, lamp: null, level: 0 });
    }
    const light = new THREE.SpotLight(0xffffff, 0, 10, 1.22, 0.55, 1.8), s = light.shadow;
    s.mapSize.set(1024, 1024); s.camera.near = 0.12; s.bias = -0.0006; s.normalBias = 0.022; s.radius = 2.2;
    this.group.add(light, light.target); this.key = { light, lamp: null, level: 0, dir: new THREE.Vector3(0, -1, 0) };
  }

  /**
   * Lets the moon cast shadows within `reach` metres of the player. Its position is taken as a direction.
   * Call once, when the map is built. `still`: nothing big moves here, so at low quality its shadow may stand still for a while.
   */
  castMoon(light: THREE.DirectionalLight, reach = 32, still = true) {
    const s = light.shadow, c = s.camera;
    s.radius = 1.6; c.near = 1; c.far = 190;
    this.moon = { light, from: light.position.clone().normalize(), reach, still, kept: null, at: new THREE.Vector3(1e6, 0, 0), age: 0 }; this.group.add(light.target); this.frame(!SHADOWS.on);
  }

  /** Sets the shadow of the moon up for one of its two ways: sharp and new every frame, or coarse and kept. */
  private frame(kept: boolean) {
    const m = this.moon!; if (m.kept === kept) return; m.kept = kept; m.age = 1e6;
    const s = m.light.shadow, c = s.camera, r = m.reach * (kept ? STILL.wider : 1), size = kept ? STILL.size : 2048;
    s.map?.dispose(); s.map = null; s.mapSize.set(size, size); s.bias = kept ? -0.001 : -0.0004; s.normalBias = kept ? 0.1 : 0.05;
    c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix();
  }

  /** Lets all the lamps light their surroundings, not only the nearest. Call once, when every lamp is in its place. */
  async fill(world: CollisionWorld, pause: () => Promise<boolean>) { if (!FIELD.on || !FIELD.fits || this.field || this.wide) return; const f = new LampField(world, this.lamps); await f.build(pause); this.field = f; this.group.add(f); }
  field: LampField | null = null;
  /** A map much larger than its lit places does without the soft light: its cells would be as big as rooms. */
  wide = false;
  private real = new Map<Lamp, number>();

  add(lamp: Lamp): Lamp { this.lamps.push(lamp); return lamp; }

  /** The view is suddenly somewhere else: the lamps there are on at once. */
  jump(eye: THREE.Vector3) {
    this.timer = 0; this.update(0.001, eye);
    const held = new Set(this.slots.map((s) => s.lamp)), waiting = [...this.wanted].filter((l) => !held.has(l));
    for (const [i, s] of this.slots.entries()) { if (i >= LAMPS.most) continue; if (!s.lamp || !this.wanted.has(s.lamp)) s.lamp = waiting.shift() ?? null; s.level = s.lamp ? 1 : 0; }
    if (this.key.lamp !== this.lead) { this.key.lamp = this.lead; this.key.dir.copy(DOWN); } this.key.level = 1;
    this.update(0.001, eye);
  }

  update(dt: number, eye: THREE.Vector3) {
    this.t += dt; dt *= this.haste;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.15;
      const score = (l: Lamp) => {
        const d = Math.hypot(l.x - eye.x, l.y - eye.y, l.z - eye.z);
        return l.on === false ? -1 : ((l.matters ?? 1) * l.power * l.range) / (4 + d * d);
      };
      this.wanted = new Set(this.lamps.map((l) => [score(l), l] as const).filter(([s]) => s > 0)
        .sort((a, b) => b[0] - a[0]).slice(0, Math.min(this.slots.length, LAMPS.most)).map(([, l]) => l));
    }
    this.shade(dt, eye);
    const held = new Set(this.slots.map((s) => s.lamp));
    const waiting = [...this.wanted].filter((l) => !held.has(l));
    for (const [i, s] of this.slots.entries()) {
      s.light.visible = i < LAMPS.most; if (!s.light.visible) { s.lamp = null; s.level = 0; continue; }
      if (s.level < 0.02 && (!s.lamp || !this.wanted.has(s.lamp))) { s.lamp = waiting.shift() ?? null; s.level = 0; }
      const l = s.lamp;
      if (!l) { s.light.intensity = 0; continue; }
      s.level = damp(s.level, this.wanted.has(l) && l.on !== false ? 1 : 0, 9, dt);
      s.light.position.set(l.x, l.y, l.z);
      s.light.color.set(l.color);
      s.light.distance = l.range;
      s.light.intensity = l.power * s.level * this.waver(l) * this.master * (this.key.lamp === l ? 1 - KEY_SHARE * this.key.level : 1);
    }
    if (this.field) { this.field.visible = FIELD.on; this.real.clear(); for (const s of this.slots) if (s.lamp) this.real.set(s.lamp, s.level); this.field.update(dt, this.real, this.master); }
  }

  private waver(l: Lamp) { return l.flicker ? 1 - l.flicker * (Math.sin(this.t * 37 + l.x) * Math.sin(this.t * 13.3 + l.z) > 0.25 ? 0.85 : 0) : 1; }

  private shade(dt: number, eye: THREE.Vector3) {
    const on = SHADOWS.on;
    if (this.moon) {
      // Moves in whole texels, so edges do not crawl while walking
      const m = this.moon, { light, from, reach } = m, kept = !on, s = light.shadow; this.frame(kept); m.age += dt;
      // In play every second picture is enough. While a place is prepared (tiny steps) every one counts, or shaders would be missing
      s.autoUpdate = kept || dt < 0.002; if (!s.autoUpdate) s.needsUpdate ||= (this.odd = !this.odd);
      if (kept) {
        light.castShadow = m.still;
        if (m.still && worn(m.at.distanceTo(eye), m.age)) { m.at.copy(eye); m.age = 0; light.target.position.copy(eye); light.position.copy(from).multiplyScalar(90).add(eye); SHADOWS.stale = true; }
      } else {
      const step = (reach * 2) / light.shadow.mapSize.x * 8, snap = (v: number) => Math.round(v / step) * step;
      light.castShadow = true; light.target.position.set(snap(eye.x), snap(eye.y), snap(eye.z)); light.position.copy(from).multiplyScalar(90).add(light.target.position);
      }
    }
    if (on && this.timer === 0.15) { // Chosen together with the lamps, and only changed for one that is clearly better
      const worth = (l: Lamp | null) => { if (!l || l.on === false || l.y < 1.9) return 0; const d2 = (l.x - eye.x) ** 2 + (l.z - eye.z) ** 2 + (l.y - eye.y + 1.4) ** 2; return d2 > l.range * l.range * 1.7 ? 0 : (l.power * (l.matters ? 2 : 1)) / (3 + d2); };
      let best: Lamp | null = null; for (const l of this.wanted) if (worth(l) > worth(best)) best = l;
      if (worth(best) > worth(this.lead) * 1.35) this.lead = best;
      if (!worth(this.lead)) this.lead = null;
    }
    const k = this.key; k.light.visible = on; k.light.castShadow = on;
    if (k.level < 0.05 && k.lamp !== this.lead) { k.lamp = this.lead; k.level = 0; k.dir.copy(DOWN); }
    if (!k.lamp || !on) { k.level = 0; k.light.intensity = 0; if (!on) k.lamp = null; return; }
    const l = k.lamp, slot = this.slots.find((s) => s.lamp === l);
    k.level = damp(k.level, l === this.lead ? 1 : 0, l === this.lead ? 6 : 12, dt);
    // Mostly straight down, leaning towards where the player is
    T.set(eye.x - l.x, eye.y - 1.5 - l.y, eye.z - l.z).normalize().multiplyScalar(0.55).add(DOWN).normalize(); k.dir.lerp(T, Math.min(1, dt * 3)).normalize();
    k.light.position.set(l.x, l.y, l.z); k.light.target.position.copy(k.light.position).add(k.dir);
    k.light.color.set(l.color); k.light.distance = l.range; k.light.intensity = l.power * KEY_SHARE * k.level * (slot?.level ?? 0) * this.waver(l) * this.master;
  }
}

/**
 * three.js draws the shadows of all solid things with one shared material and leaves on it the picture of whoever came
 * last. Which shader that asks for then depends on the order of drawing, and a new one could be needed in the middle of play.
 */
const solid: THREE.Object3D['onBeforeShadow'] = (_r, _o, _c, _s, _g, depth) => { const d = depth as THREE.MeshDepthMaterial; if (!d.alphaTest) d.map = d.alphaMap = null; };

/** Lets a model cast and receive shadows. Glass, light and anything see-through casts none. */
export function shadowed(o: THREE.Object3D, cast = true) {
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (mat?.transparent) mat.forceSinglePass = true; // Or everything see-through with two sides would be drawn twice, back and front
    if (DETAIL.lite) {
      if (mat?.userData.dull) m.layers.set(FLAT);
      const g = m.geometry; if (!g.index && g.attributes.color && !(g instanceof THREE.InstancedBufferGeometry) && !Object.keys(g.morphAttributes).length && (g.attributes.position as THREE.BufferAttribute).usage === THREE.StaticDrawUsage) weld(g);
    }
    if (!(mat instanceof THREE.MeshStandardMaterial) || m.userData.noShadow) return;
    m.receiveShadow = true; m.castShadow = cast && !mat.transparent && !mat.userData.noCast; // Leaves leave their shadow to the core inside them
    if (!Object.hasOwn(m, 'onBeforeShadow')) m.onBeforeShadow = solid;
  });
}
