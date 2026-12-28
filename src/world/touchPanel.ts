import * as THREE from 'three';
import { damp } from './random';
import { inside } from './forge';
import { hdr } from './materials';
import { SURF, type Sculpt } from './sculpt';
import { JP, LATIN, canvas, texture } from './textures';

export type PanelLook = 'bars' | 'wave' | 'alarm' | 'grid';
export interface PanelSpec {
  w: number; h: number; look: PanelLook;
  /** What it says before and after somebody has used it: a big line and a small one each. */
  before: [string, string]; after: [string, string];
  /** What it is, in the head line. */
  name: string;
  /** Nothing to press on it: it only shows something. */
  plain?: boolean;
}

const TONES: Record<PanelLook, string> = { bars: '#ffb23e', wave: '#6fc4ff', alarm: '#ff4632', grid: '#ffb23e' };
/** Where the button is on the glass, as a share of its width and height from the middle: beside the words, or under them on an upright one. */
const BESIDE = [0.29, -0.06], UNDER = [0, -0.16];
const LOOKS: PanelLook[] = ['bars', 'wave', 'alarm', 'grid'];

/**
 * A sheet of black glass that answers: it says what state its machine is in, a ring round the button fills while a finger
 * stays on it, and then the whole panel changes over. One mesh and one draw call. The words are in the three colours of
 * one small picture: red before, green after, blue always.
 */
export class TouchPanel {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Somebody could use it now: the button breathes. */
  wanted = false;
  /** How far along it is, 0 to 1. */
  held = 0;
  done = false;
  /** Without power it stays dark. */
  live = true;
  private u = { uTime: { value: 0 }, uHeld: { value: 0 }, uDone: { value: 0 }, uWant: { value: 0 }, uLive: { value: 1 }, uTone: { value: new THREE.Color() }, uText: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2() }, uLook: { value: 0 }, uPlain: { value: 0 }, uButton: { value: new THREE.Vector2() }, uFoot: { value: new THREE.Vector4() } };
  private drawn: number;

  constructor(readonly spec: PanelSpec) {
    const { w, h, look, plain } = spec, W = 512, H = Math.round((512 * h) / w), [c, g] = canvas(W, H), tall = h > w, [bx, by] = tall ? UNDER : BESIDE, left = 26, room = plain || tall ? W - 52 : W * (0.5 + bx) - H * 0.3 - left;
    this.u.uButton.value.set(bx, by); if (tall) this.u.uFoot.value.set(0.08, 0.84, 0.035, 0.045); else this.u.uFoot.value.set(0.05, plain ? 0.9 : 0.52, 0.09, 0.24);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.textBaseline = 'alphabetic';
    const line = (t: string, y: number, size: number, fill: string, max = room) => { g.font = `700 ${size}px ${/[^\x00-\x7f]/.test(t) ? JP : LATIN}`; g.fillStyle = fill; g.fillText(t, left, y, max); };
    line(spec.name, H * 0.125, H * 0.075, '#00f', W - 52);
    for (const [[big, small], fill] of [[spec.before, '#f00'], [spec.after, '#0f0']] as const) { line(big, H * (tall ? 0.3 : 0.43), H * (tall ? 0.14 : 0.2), fill); line(small, H * (tall ? 0.375 : 0.55), H * (tall ? 0.062 : 0.083), fill); }
    const map = texture(c, false, false); map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 4;
    this.u.uText.value = map; this.u.uTone.value.set(TONES[look]); this.u.uSize.value.set(w, h); this.u.uLook.value = LOOKS.indexOf(look); this.u.uPlain.value = plain ? 1 : 0;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERTEX, fragmentShader: FRAGMENT })); this.mesh.userData.noShadow = true; this.mesh.name = 'panel'; this.drawn = 1;
  }

  /** Puts the glass where it belongs. `ry` 0 looks towards +z, `lean` tips it back. */
  place(x: number, y: number, z: number, ry = 0, lean = 0) { const m = this.mesh; m.rotation.set(-lean, ry, 0, 'YXZ'); m.position.set(x, y, z); m.updateMatrixWorld(); return this; }
  /** The middle of the button, in the world. */
  get spot() { this.mesh.updateWorldMatrix(true, false); const { w, h } = this.spec; return new THREE.Vector3(this.u.uButton.value.x * w, this.u.uButton.value.y * h, 0).applyMatrix4(this.mesh.matrixWorld); }
  /** Has been used. `atOnce` for a mission that goes on from later. */
  finish(atOnce = false) { this.done = true; this.wanted = false; this.held = 0; if (atOnce) this.u.uDone.value = 1; }

  update(dt: number, time: number) {
    const u = this.u; u.uTime.value = time % 600;
    u.uHeld.value = this.held > u.uHeld.value ? this.held : damp(u.uHeld.value, this.held, 14, dt); u.uDone.value = damp(u.uDone.value, this.done ? 1 : 0, 5, dt); u.uWant.value = damp(u.uWant.value, this.wanted && !this.done ? 1 : 0, 6, dt); this.drawn = damp(this.drawn, this.live ? 1 : 0, 4, dt); u.uLive.value = this.drawn;
  }
  dispose() { this.u.uText.value?.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** The body round a panel: a light shell with a dark rim, a hood against snow and a strip of light under the glass. `deep` is how far it reaches back. */
export function panelCase(s: Sculpt, panel: TouchPanel, o: { deep?: number; hood?: boolean; shell?: number } = {}) {
  const { w, h, look } = panel.spec, d = o.deep ?? 0.11, shell = o.shell ?? 0xc3cad4, e = 0.034;
  inside(s, panel.mesh.matrixWorld, () => {
    s.box(SURF.armour, shell, 0, 0, -d / 2 - 0.012, w + e * 3.4, h + e * 3.6, d, { r: 0.028 }); s.box(SURF.satin, 0x101319, 0, 0, -0.012, w + e * 1.7, h + e * 1.7, 0.02, { r: 0.008 });
    for (const k of [-1, 1]) { s.box(SURF.satin, 0x171b22, k * (w / 2 + e * 0.45), 0, 0.002, e * 0.8, h + e * 1.6, 0.018, { r: 0.007 }); s.box(SURF.satin, 0x171b22, 0, k * (h / 2 + e * 0.45), 0.002, w + e * 1.6, e * 0.8, 0.018, { r: 0.007 }); }
    s.box(SURF.glow, hdr(TONES[look], 1.5), 0, -h / 2 - e * 1.32, 0.001, w * 0.42, 0.007, 0.006, { r: 0.002 });
    for (const x of [-1, 1]) for (const y of [-1, 1]) s.rod(SURF.metal, 0x8b929c, x * (w / 2 + e * 1.35), y * (h / 2 + e * 1.4), -0.008, 0.0085, 0.008, { axis: 'z', seg: 8 });
    for (const x of [-1, 1]) for (let i = 0; i < 5; i++) s.box(SURF.satin, 0x2b313b, x * (w / 2 + e * 1.71), (i - 2) * 0.034, -d * 0.55, 0.006, 0.014, d * 0.55, { r: 0.002 });
    if (o.hood) { s.box(SURF.armour, shell, 0, h / 2 + e * 1.95, 0.035, w + e * 3.6, 0.018, d + 0.1, { r: 0.007, rx: 0.12 }); for (const x of [-1, 1]) s.box(SURF.armour, shell, x * (w / 2 + e * 1.74), h * 0.22, 0.028, 0.014, h * 0.62, 0.075, { r: 0.006 }); }
  });
}

const VERTEX = 'varying vec2 vUv; varying vec3 vEye; varying vec3 vTurn; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vEye = -mv.xyz; vTurn = normalMatrix * normal; gl_Position = projectionMatrix * mv; }';
const FRAGMENT = `
  uniform float uTime, uHeld, uDone, uWant, uLive, uLook, uPlain; uniform vec3 uTone; uniform vec2 uSize, uButton; uniform vec4 uFoot; uniform sampler2D uText; varying vec2 vUv; varying vec3 vEye, vTurn;
  float hash(float n) { return fract(sin(n * 91.345) * 47453.545); }
  float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
  void main() {
    vec2 p = (vUv - 0.5) * uSize, q = p / uSize.y; float edge = min(min(vUv.x, 1.0 - vUv.x) * uSize.x, min(vUv.y, 1.0 - vUv.y) * uSize.y) / uSize.y;
    vec3 good = vec3(0.32, 1.0, 0.62), tone = mix(uTone, good, uDone), words = texture2D(uText, vUv).rgb;
    float sweep = smoothstep(0.0, 0.5, uDone) * (1.0 - smoothstep(0.5, 1.0, uDone));
    // Glass: nearly black, a little lighter towards the middle, a fine grid under it
    vec3 c = tone * (0.018 + 0.035 * (1.0 - length(q) * 0.8)); vec2 cell = abs(fract(q * 14.0) - 0.5); c += tone * 0.018 * (1.0 - smoothstep(0.0, 0.05, min(cell.x, cell.y)));
    // A frame with open corners, and a rule under the name
    float corner = step(uSize.x * 0.5 / uSize.y - 0.16, abs(q.x)) * step(0.34, abs(q.y)); c += tone * line(edge - 0.035, 0.0045) * (0.25 + 0.75 * corner);
    c += tone * line(vUv.y - 0.835, 0.0035) * step(0.05, vUv.x) * step(vUv.x, 0.95) * 0.4;
    c += words.b * tone * 0.75 + (words.r * (1.0 - uDone) + words.g * uDone) * mix(vec3(1.0), tone, 0.45) * 1.25;
    // What the machine is doing, along the foot
    vec2 f = (vUv - uFoot.xz) / uFoot.yw;
    if (f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0) {
      float busy = mix(0.25, 1.0, max(uDone, uHeld)), t = uTime;
      if (uLook < 0.5) { float n = 22.0, i = floor(f.x * n), v = 0.12 + busy * (0.35 + 0.5 * hash(i)) * (0.8 + 0.2 * sin(t * (2.0 + 3.0 * hash(i + 3.0)) + i)); c += tone * step(0.22, fract(f.x * n)) * step(f.y, v) * (0.3 + 0.7 * step(v - 0.07, f.y)); }
      else if (uLook < 1.5) { float a = busy * 0.42, y = 0.5 + a * sin(f.x * 26.0 - t * 5.0) * sin(f.x * 7.0 + t * 1.7) * (0.6 + 0.4 * sin(f.x * 61.0 - t * 9.0)); c += tone * (line(f.y - y, 0.03) + 0.16 * step(min(y, 0.5), f.y) * step(f.y, max(y, 0.5)) + 0.25 * line(f.y - 0.5, 0.008)); }
      else if (uLook < 2.5) { float s = fract(f.x * 7.0 + f.y * 0.8 - t * 0.7); c += tone * step(0.5, s) * mix(0.35 + 0.5 * step(0.5, fract(t * 1.4)), 0.12, uDone); }
      else { vec2 g = f * vec2(9.0, 3.0), i = floor(g), m = fract(g) - 0.5; float k = hash(i.x + i.y * 13.0), on = step(k, 0.35 + 0.65 * busy); c += tone * step(max(abs(m.x) * 1.0, abs(m.y)), 0.36) * (0.12 + on * (0.45 + 0.4 * step(0.6, fract(t * (0.2 + k) + k * 7.0)))); }
    }
    // The button: a ring that fills, a sign inside
    if (uPlain < 0.5) {
      vec2 b = (p - uButton * uSize) / uSize.y; float r = length(b), a = atan(b.x, b.y) / 6.2832; a = a < 0.0 ? a + 1.0 : a; float breath = 0.55 + 0.45 * sin(uTime * 4.2);
      c = mix(c, tone * 0.05, 1.0 - smoothstep(0.25, 0.262, r));
      c += tone * line(r - 0.255, 0.006) * (0.4 + uWant * breath * 0.9); c += tone * line(r - 0.215, 0.022) * (0.14 + 1.5 * step(a, max(uHeld, uDone)));
      c += tone * exp(-r * 11.0) * (0.10 + uWant * breath * 0.22 + uHeld * 1.1);
      float power = line(length(b) - 0.085, 0.012) * (1.0 - step(abs(b.x), 0.034) * step(0.0, b.y)) + line(b.x, 0.012) * step(0.02, b.y) * step(b.y, 0.115);
      vec2 k = b - vec2(-0.018, -0.045); float tick = max(line((k.x + k.y) * 0.707, 0.013) * step(-0.07, k.x) * step(k.x, 0.004), line((k.x - k.y) * 0.707, 0.013) * step(-0.004, k.x) * step(k.x, 0.115));
      c += mix(vec3(1.0), tone, 0.5) * mix(power, tick, step(0.5, uDone)) * (0.9 + 0.7 * uWant * breath);
    }
    c += good * sweep * 0.35 * (1.0 - smoothstep(0.0, 0.25, abs(vUv.x - uDone * 1.3 + 0.1)));
    c *= uLive * (0.94 + 0.06 * sin(vUv.y * uSize.y * 1900.0)) * (0.97 + 0.03 * sin(uTime * 50.0));
    // The room in the glass, seen from the side
    float graze = pow(1.0 - clamp(dot(normalize(vEye), normalize(vTurn)), 0.0, 1.0), 4.0); c += vec3(0.05, 0.065, 0.09) * (0.12 + graze) + vec3(0.02, 0.026, 0.034) * smoothstep(0.02, 0.0, abs(q.x * 0.6 + q.y - 0.35) - 0.09);
    gl_FragColor = vec4(c * 1.15, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
