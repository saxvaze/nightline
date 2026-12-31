import * as THREE from 'three';
import { pageSize } from './device';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Blocks, DETAIL } from '../world/detail';
import { FIELD } from '../world/LampField';
import { FLAT, LAMPS, SHADOWS, shadowed } from '../world/LightPool';
import type { WetMirror } from '../world/WetGround';
import { SceneDepth } from './SoftEdge';
import { Glow } from './Glow';
import { OcclusionPass } from './Occlusion';
import { ourLight } from './lampReach';
import { Pace } from './Pace';
import { FINE, PHONE_SHARP, fineness } from './tuning';
import type { Quality } from './Save';

/** Sharpness at each level of `Pace`, as a share of what the picture quality asks for. */
const SHARP = [1, 0.86, 0.74, 0.62, 0.54];
/** A phone goes further (`PHONE_SHARP`). From `LEAN` on both give up more than sharpness: see `View.level`. */
const LEAN = 3;

/**
 * `ratio` is the least and the most sharpness, whatever the screen: on an ordinary screen `high` draws finer than it shows,
 * which calms small shiny things far better than smoothing their edges. `pixels` is the most the picture may have,
 * `smooth` rounds off the steps in slanted edges, `field` lets all lamps light their surroundings, `shade` is the darkening of corners, `every` how many frames a shadow is kept.
 */
interface Level { ratio: [number, number]; pixels: number; mirror: number; smooth: boolean; shadows: boolean; field: boolean; shade: number; every: number; /** Real lamps at once. */ lamps: number }
const QUALITY: Record<Quality, Level> = {
  low: { ratio: [1, 1], pixels: 9e9, mirror: 0.25, smooth: true, shadows: false, field: true, shade: 0, every: 1, lamps: 6 },
  medium: { ratio: [1, 1.25], pixels: 9e9, mirror: 0.34, smooth: true, shadows: true, field: true, shade: 0.9, every: 2, lamps: 7 },
  high: { ratio: [1.5, 1.75], pixels: 9e9, mirror: 0.42, smooth: true, shadows: true, field: true, shade: 1, every: 1, lamps: 8 },
};
/** How near things on a computer show their coarser version: a share of the usual distance. See `DETAIL.reach`. */
const REACH: Record<Quality, number> = { low: 0.45, medium: 0.75, high: 1 };
/** The same names on a phone or tablet. */
const PHONE: Record<Quality, Level> = {
  low: { ...FINE.low, mirror: 0.25, smooth: true, shadows: false, field: false, shade: 0, every: 1, lamps: 99 },
  medium: { ...FINE.medium, mirror: 0.3, smooth: true, shadows: false, field: false, shade: 0, every: 1, lamps: 99 },
  high: { ...FINE.high, mirror: 0.4, smooth: true, shadows: true, field: false, shade: 0.9, every: 2, lamps: 99 },
};

const GRADE = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uFade: { value: 0 },
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uJolt: { value: 0 }, /** The eye is behind a telescope, and the shape of the picture. */ uScope: { value: 0 }, uWide: { value: 1 },
    /** One point of the picture that was drawn, and how much its edges are sharpened. Phones only. */ uDot: { value: new THREE.Vector2() }, uCrisp: { value: 0.8 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uHurt, uLow, uFade, uJolt, uScope, uWide, uCrisp; uniform vec2 uDot; uniform vec3 uTint; varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      #ifdef CRISP
        const float FRINGE = 0.003; // On a small screen the coloured edges only look like blur
      #else
        const float FRINGE = 0.010;
      #endif
      vec2 ab = c * r2 * (FRINGE + uHurt * 0.05 + uJolt * 0.06);
      vec3 col = vec3(texture2D(tDiffuse, vUv + ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ab).b);
      #ifdef CRISP
        // Pushes a point away from its neighbours, most where they differ a little and least at a hard edge, and never past the brightest or darkest of them
        vec3 k = vec3(0.299, 0.587, 0.114); float me = dot(texture2D(tDiffuse, vUv).rgb, k),
          a = dot(texture2D(tDiffuse, vUv + vec2(uDot.x, 0.0)).rgb, k), b = dot(texture2D(tDiffuse, vUv - vec2(uDot.x, 0.0)).rgb, k),
          d = dot(texture2D(tDiffuse, vUv + vec2(0.0, uDot.y)).rgb, k), e = dot(texture2D(tDiffuse, vUv - vec2(0.0, uDot.y)).rgb, k);
        float low = min(me, min(min(a, b), min(d, e))), top = max(me, max(max(a, b), max(d, e)));
        float w = -0.19 * uCrisp * sqrt(clamp(min(low, 1.0 - top) / max(top, 1e-4), 0.0, 1.0));
        col = max(col + clamp((me + (a + b + d + e) * w) / (1.0 + 4.0 * w), low, top) - me, 0.0);
      #endif
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, 1.12 - uLow * 0.75) * mix(vec3(1.0), uTint, 1.0 - l);
      col *= 1.0 - r2 * 0.75;
      if (uScope > 0.0) {
        // One round glass: bright in the middle, a violet edge from its coating, and nothing at all beside it
        float r = length(c * vec2(uWide, 1.0) * max(1.0, 1.0 / uWide)) / 0.462, in1 = smoothstep(1.0, 0.985, r);
        vec3 glass = col * (1.06 - 0.5 * smoothstep(0.6, 1.0, r)) + vec3(0.05, 0.035, 0.09) * smoothstep(0.9, 1.0, r);
        col = mix(col, mix(vec3(0.004, 0.004, 0.006) + vec3(0.05, 0.045, 0.06) * smoothstep(1.03, 1.0, r), glass, in1), uScope);
      }
      col = mix(col, vec3(0.62, 0.02, 0.04), clamp(uHurt * smoothstep(0.06, 0.5, r2), 0.0, 0.85));
      float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * 0.030;
      gl_FragColor = vec4(col * (1.0 - uFade), 1.0);
    }`,
};

/**
 * Draws the world into a buffer of its own, the only one with a depth. The effects after it take turns in two plain ones.
 * There is no multisampling: with triangles of two or three pixels nearly every pixel lies on an edge and was lit up to
 * four times over, which took three quarters of the whole frame and smoothed little.
 */
class WorldPass extends Pass {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  constructor(public scene: THREE.Scene, private camera: THREE.Camera) { super(); this.needsSwap = false; }
  setSize(w: number, h: number) { this.target.setSize(w, h); }
  render(renderer: THREE.WebGLRenderer) { renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(this.scene, this.camera); }
  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); }
}

/** Owns the canvas, the camera and the picture finish: glow, tone, grain, damage tint. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(78, 1, 0.04, 900);
  scene = new THREE.Scene();
  mirror: WetMirror | null = null;
  /** Hidden while the mirror is drawn: rain, the gun in your hands, sparks. */
  unmirrored: THREE.Object3D[] = [];
  readonly grade: ShaderPass;
  private composer!: EffectComposer;
  private bloom = new Glow(0.34, DETAIL.lite ? 0.5 : 1);
  private world = new WorldPass(this.scene, this.camera);
  /** What smoke reads to fade where it meets something. */
  readonly depth = new SceneDepth(this.world.target);
  /** Also hands the picture of the world on to the effects, so it stays in the chain when it darkens nothing. */
  private occlusion = new OcclusionPass(this.camera, this.world.target);
  /** Works on the finished picture. In the light of the world itself its measure of an edge misses everything in the dark. */
  private smoothing = new SMAAPass();
  private frame = 0;
  private eye = new THREE.Vector3();
  private blocks: Blocks | null = null;
  private sharp = DETAIL.lite ? PHONE_SHARP : SHARP;
  private pace = new Pace(this.sharp.length, DETAIL.lite);
  private quality: Quality = 'high';
  private time = 0;

  constructor(host: HTMLElement) {
    ourLight();
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.info.autoReset = false;
    // Drawn once a frame by hand, or the picture in the puddles would draw them all again
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.autoUpdate = false;
    host.append(this.renderer.domElement);
    this.grade = new ShaderPass(GRADE); if (DETAIL.lite) this.grade.material.defines.CRISP = '';
    this.camera.rotation.order = 'YXZ'; this.camera.layers.enable(FLAT);
    this.depth.on = !DETAIL.lite; this.setQuality('high');
    addEventListener('resize', () => this.resize());
  }

  /** The numbers in force: those of the chosen quality, less what a struggling phone has given up. */
  private get level(): Level {
    const q = (DETAIL.lite ? PHONE : QUALITY)[this.quality];
    if (!this.lean) return q;
    // A computer gives up only what needs no new shaders: building those would hold up the picture in the middle of a fight
    return DETAIL.lite ? { ...q, smooth: false, shadows: false, shade: 0 } : { ...q, shade: 0, every: 4, mirror: 0.25 };
  }
  private get lean() { return this.pace.level >= LEAN; }

  /** What the browser calls the graphics card. Empty where it keeps that to itself. */
  get card(): string { const gl = this.renderer.getContext(), more = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); }
  /** Late frames whatever is given up: the next mission should start with a plainer picture. */
  get beaten() { return this.pace.beaten; }

  setQuality(q: Quality) { this.quality = q; this.pace.reset(); this.assemble(); }

  private assemble() {
    const { smooth, shadows, field, shade, lamps } = this.level; LAMPS.most = lamps;
    if (!DETAIL.lite) DETAIL.reach = REACH[this.quality];
    SHADOWS.on = shadows; FIELD.on = field; this.renderer.shadowMap.needsUpdate = true;
    this.bloom.share = DETAIL.lite || this.quality !== 'high' ? 0.5 : 1; this.occlusion.strength = shade; this.smoothing.enabled = smooth;
    if (!this.composer) {
      this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
      for (const p of [this.world, this.occlusion, this.bloom, new OutputPass(), this.smoothing, this.grade]) this.composer.addPass(p);
    }
    this.resize();
  }

  setScene(scene: THREE.Scene, mirror: WetMirror | null, unmirrored: THREE.Object3D[]) {
    this.scene = scene;
    this.world.scene = scene;
    this.mirror = mirror;
    this.unmirrored = unmirrored;
    shadowed(scene); this.blocks = new Blocks(scene);
    this.resize();
  }

  /**
   * Has the graphics card prepare every shader of the scene, side by side and without holding up the page.
   * The lamps and what casts shadows must already be as they will be in play: they are part of every shader.
   */
  async prepare() {
    const r = this.renderer; r.compile(this.scene, this.camera);
    while (r.info.programs?.some((p) => !(p as unknown as { isReady(): boolean }).isReady())) await new Promise((next) => setTimeout(next, 12));
  }

  /**
   * Draws everything there is once, very small: shapes and pictures reach the card now, and the last part of every shader is
   * made on its first use, not at the moment somebody walks into view. One kind of thing at a time, so the page stays alive.
   */
  async warm(tell: (share: number) => void = () => {}, stop: () => boolean = () => false) {
    const r = this.renderer, small = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }), px = new Uint16Array(4);
    const was: [THREE.Object3D, boolean, boolean, number][] = [], kinds = new Map<string, THREE.Object3D[]>();
    this.scene.traverse((o) => {
      if ((o as THREE.Light).isLight) return; was.push([o, o.visible, o.frustumCulled, o.layers.mask]); o.visible = true; o.frustumCulled = false;
      const m = o as THREE.InstancedMesh; if (!m.geometry || !m.material) return;
      const kind = [[m.material].flat().map((q) => q.uuid), o.type, m.isInstancedMesh && !!m.instanceColor, o.castShadow, o.receiveShadow, Object.keys(m.geometry.attributes)].join();
      const like = kinds.get(kind); if (like) like.push(o); else kinds.set(kind, [o]);
    });
    const masks = new Map(was.map(([o, , , mask]) => [o, mask])); for (const list of kinds.values()) for (const o of list) o.layers.mask = 0;
    let since = performance.now(), done = 0;
    for (const list of kinds.values()) {
      for (const o of list) o.layers.mask = masks.get(o)!;
      r.shadowMap.needsUpdate = true; r.setRenderTarget(small); r.render(this.scene, this.camera);
      r.readRenderTargetPixels(small, 0, 0, 1, 1, px); // Waits for the card, or all of it would pile up and hold up the page at the end
      for (const o of list) o.layers.mask = 0;
      tell(++done / kinds.size);
      if (performance.now() - since > 30) { r.setRenderTarget(null); await new Promise((next) => setTimeout(next, 0)); if (stop()) break; since = performance.now(); }
    }
    r.setRenderTarget(null); small.dispose(); for (const [o, visible, culled, mask] of was) { o.visible = visible; o.frustumCulled = culled; o.layers.mask = mask; }
  }

  private wide = 0;
  private high = 0;

  resize() {
    const page = pageSize(); this.wide = page.w; this.high = page.h;
    const w = Math.max(2, this.wide), h = Math.max(2, this.high), q = this.level;
    const { draw: ratio, show } = fineness(w, h, devicePixelRatio, q, this.sharp[this.pace.level], DETAIL.lite);
    this.renderer.setPixelRatio(show); this.renderer.setSize(w, h); // On a phone only the last step works at this size
    this.grade.uniforms.uDot.value.set(1 / (w * ratio), 1 / (h * ratio));
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.mirror?.setSize(w * ratio, h * ratio, q.mirror);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Told how long the last frame took while somebody is playing. Lowers the resolution when the computer cannot keep up. */
  keepPace(ms: number) { const was = this.lean; if (!this.pace.note(ms)) return; if (this.lean !== was) this.assemble(); else this.resize(); }

  render(dt: number) {
    const page = pageSize(); if (page.w !== this.wide || page.h !== this.high) this.resize(); // iPhones report a turn before the new size is known
    this.time += dt;
    this.grade.uniforms.uTime.value = this.time % 100;
    this.renderer.info.reset();
    if (SHADOWS.on && this.frame++ % this.level.every === 0) this.renderer.shadowMap.needsUpdate = true;
    this.blocks?.update(this.camera.getWorldPosition(this.eye));
    const moving = !SHADOWS.on && SHADOWS.stale ? this.holdStill() : null;
    this.mirror?.render(this.renderer, this.scene, this.camera, this.time, this.unmirrored);
    this.composer.render(dt);
    if (moving) for (const o of moving) o.castShadow = true;
  }

  /** Has the shadow of the moon drawn once, without whatever will have moved on before it is drawn again. */
  private holdStill() {
    const out: THREE.Object3D[] = []; SHADOWS.stale = false; this.renderer.shadowMap.needsUpdate = true;
    const look = (o: THREE.Object3D, moves: boolean) => { moves ||= !!o.userData.moves || (o as THREE.SkinnedMesh).isSkinnedMesh || (o as THREE.InstancedMesh).isInstancedMesh; if (moves && o.castShadow && !(o as THREE.Light).isLight) { o.castShadow = false; out.push(o); } for (const c of o.children) look(c, moves); };
    look(this.scene, false); return out;
  }
}
