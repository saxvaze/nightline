import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SHADOWS, shadowed } from '../world/LightPool';
import type { WetMirror } from '../world/WetGround';
import { OcclusionPass } from './Occlusion';
import { Pace } from './Pace';
import type { Quality } from './Save';

/** Sharpness at each level of `Pace`, as a share of what the picture quality asks for. */
const SHARP = [1, 0.86, 0.74, 0.62];

/** `shade` is the darkening of corners, `every` how many frames a shadow is kept. */
const QUALITY: Record<Quality, { ratio: number; mirror: number; samples: number; shadows: boolean; shade: number; every: number }> = {
  low: { ratio: 1, mirror: 0.25, samples: 0, shadows: false, shade: 0, every: 1 },
  medium: { ratio: 1.25, mirror: 0.4, samples: 2, shadows: true, shade: 0.9, every: 2 },
  high: { ratio: 1.75, mirror: 0.5, samples: 4, shadows: true, shade: 1, every: 1 },
};

const GRADE = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uFade: { value: 0 },
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uJolt: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uHurt, uLow, uFade, uJolt; uniform vec3 uTint; varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      vec2 ab = c * r2 * (0.010 + uHurt * 0.05 + uJolt * 0.06);
      vec3 col = vec3(texture2D(tDiffuse, vUv + ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ab).b);
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, 1.12 - uLow * 0.75) * mix(vec3(1.0), uTint, 1.0 - l);
      col *= 1.0 - r2 * 0.75;
      col = mix(col, vec3(0.62, 0.02, 0.04), clamp(uHurt * smoothstep(0.06, 0.5, r2), 0.0, 0.85));
      float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * 0.030;
      gl_FragColor = vec4(col * (1.0 - uFade), 1.0);
    }`,
};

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
  private bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.6, 1.0);
  private renderPass = new RenderPass(this.scene, this.camera);
  private occlusion = new OcclusionPass(this.camera);
  private frame = 0;
  private pace = new Pace(SHARP.length);
  private quality: Quality = 'high';
  private time = 0;

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.info.autoReset = false;
    // Drawn once a frame by hand, or the picture in the puddles would draw them all again
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.autoUpdate = false;
    host.append(this.renderer.domElement);
    this.grade = new ShaderPass(GRADE);
    this.camera.rotation.order = 'YXZ';
    this.setQuality('high');
    addEventListener('resize', () => this.resize());
  }

  setQuality(q: Quality) {
    this.quality = q; this.pace.reset();
    this.composer?.dispose();
    const { samples, shadows, shade } = QUALITY[q];
    SHADOWS.on = shadows; this.renderer.shadowMap.needsUpdate = true;
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    if (shade) target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.composer = new EffectComposer(this.renderer, target);
    this.occlusion.strength = shade;
    for (const p of [this.renderPass, ...(shade ? [this.occlusion] : []), this.bloom, new OutputPass(), this.grade]) this.composer.addPass(p);
    this.resize();
  }

  setScene(scene: THREE.Scene, mirror: WetMirror | null, unmirrored: THREE.Object3D[]) {
    this.scene = scene;
    this.renderPass.scene = scene;
    this.mirror = mirror;
    this.unmirrored = unmirrored;
    shadowed(scene);
    this.resize();
  }

  resize() {
    const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), q = QUALITY[this.quality];
    const ratio = Math.min(devicePixelRatio, q.ratio) * SHARP[this.pace.level];
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.mirror?.setSize(w * ratio, h * ratio, q.mirror);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Told how long the last frame took while somebody is playing. Lowers the resolution when the computer cannot keep up. */
  keepPace(ms: number) { if (this.pace.note(ms)) this.resize(); }

  render(dt: number) {
    this.time += dt;
    this.grade.uniforms.uTime.value = this.time % 100;
    this.renderer.info.reset();
    if (SHADOWS.on && this.frame++ % QUALITY[this.quality].every === 0) this.renderer.shadowMap.needsUpdate = true;
    this.mirror?.render(this.renderer, this.scene, this.camera, this.time, this.unmirrored);
    this.composer.render(dt);
  }
}
