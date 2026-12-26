import * as THREE from 'three';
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

/**
 * A map may hold a hundred lamps, but only the few nearest the player are real lights.
 * Lamps fade in and out as they change hands, so the swap is never seen.
 */
export class LightPool {
  readonly group = new THREE.Group();
  readonly lamps: Lamp[] = [];
  /** Scales every lamp: used for blackouts. */
  master = 1;
  private slots: Slot[] = [];
  private wanted = new Set<Lamp>();
  private timer = 0;
  private t = 0;

  constructor(count = 10) {
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 10, 1.8);
      this.group.add(light);
      this.slots.push({ light, lamp: null, level: 0 });
    }
  }

  add(lamp: Lamp): Lamp { this.lamps.push(lamp); return lamp; }

  update(dt: number, eye: THREE.Vector3) {
    this.t += dt;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.15;
      const score = (l: Lamp) => {
        const d = Math.hypot(l.x - eye.x, l.y - eye.y, l.z - eye.z);
        return l.on === false ? -1 : ((l.matters ?? 1) * l.power * l.range) / (4 + d * d);
      };
      this.wanted = new Set(this.lamps.map((l) => [score(l), l] as const).filter(([s]) => s > 0)
        .sort((a, b) => b[0] - a[0]).slice(0, this.slots.length).map(([, l]) => l));
    }
    const held = new Set(this.slots.map((s) => s.lamp));
    const waiting = [...this.wanted].filter((l) => !held.has(l));
    for (const s of this.slots) {
      if (s.level < 0.02 && (!s.lamp || !this.wanted.has(s.lamp))) { s.lamp = waiting.shift() ?? null; s.level = 0; }
      const l = s.lamp;
      if (!l) { s.light.intensity = 0; continue; }
      s.level = damp(s.level, this.wanted.has(l) && l.on !== false ? 1 : 0, 9, dt);
      const f = l.flicker ? 1 - l.flicker * (Math.sin(this.t * 37 + l.x) * Math.sin(this.t * 13.3 + l.z) > 0.25 ? 0.85 : 0) : 1;
      s.light.position.set(l.x, l.y, l.z);
      s.light.color.set(l.color);
      s.light.distance = l.range;
      s.light.intensity = l.power * s.level * f * this.master;
    }
  }
}
