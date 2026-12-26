import * as THREE from 'three';
import { noiseTexture } from './textures';

/**
 * Real mirrored ground. The scene is drawn a second time from below the floor, then the
 * ground material blends that picture in: sharp in puddles, long smeared streaks on wet asphalt.
 */
export class WetMirror {
  readonly target: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane();
  private clip = new THREE.Vector4();
  private q = new THREE.Vector4();
  private uniforms = {
    uMirror: { value: null as THREE.Texture | null },
    uMirrorMatrix: { value: new THREE.Matrix4() },
    uNoise: { value: noiseTexture() },
    uTime: { value: 0 },
    uRain: { value: 1 },
    uTexel: { value: new THREE.Vector2() },
  };

  private wet = new Set<THREE.Material>();
  private own: THREE.Object3D[] | null = null;

  constructor(private height = 0, private scale = 0.5) {
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    this.uniforms.uMirror.value = this.target.texture;
  }

  setSize(w: number, h: number, scale = this.scale) {
    this.scale = scale;
    this.target.setSize(Math.max(4, Math.floor(w * scale)), Math.max(4, Math.floor(h * scale)));
    this.uniforms.uTexel.value.set(1 / this.target.width, 1 / this.target.height);
  }

  /** `wet` is how strongly the surface mirrors: 1 for the road, less for raised kerbs. */
  patch<T extends THREE.MeshStandardMaterial>(mat: T, wet = 1): T {
    this.wet.add(mat);
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms, { uWet: { value: wet } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          uniform mat4 uMirrorMatrix; varying vec4 vMirror; varying vec3 vGround;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 gw = modelMatrix * vec4(transformed, 1.0); vGround = gw.xyz; vMirror = uMirrorMatrix * gw; }`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uMirror, uNoise; uniform float uTime, uRain, uWet; uniform vec2 uTexel;
          varying vec4 vMirror; varying vec3 vGround;
          vec2 dropRing(vec2 p, float t) {
            vec2 cell = floor(p), f = fract(p) - 0.5;
            float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
            float age = fract(t * (0.7 + h * 0.5) + h * 7.0);
            vec2 c = f - (vec2(h, fract(h * 17.3)) - 0.5) * 0.5;
            float d = length(c), r = age * 0.42;
            float ring = sin((d - r) * 70.0) * smoothstep(0.07, 0.0, abs(d - r)) * (1.0 - age);
            return c / max(d, 0.001) * ring;
          }`)
        .replace('#include <opaque_fragment>', `
          {
            vec2 g = vGround.xz;
            float big = texture2D(uNoise, g * 0.031).r, mid = texture2D(uNoise, g * 0.11 + 0.37).r;
            float fine = texture2D(uNoise, g * 0.7).g;
            float puddle = smoothstep(0.50, 0.60, big * 0.65 + mid * 0.42 + fine * 0.03);
            float dist = length(cameraPosition - vGround);
            float near = 1.0 - smoothstep(8.0, 26.0, dist);
            vec2 rip = (dropRing(g * 2.3, uTime) + dropRing(g * 3.1 + 5.2, uTime * 1.15)) * near * uRain;
            vec2 rough = vec2(fine - 0.5, texture2D(uNoise, g * 0.7 + 0.5).g - 0.5);
            vec2 wob = rough * mix(0.050, 0.004, puddle) + rip * mix(0.004, 0.012, puddle);
            vec2 uv = vMirror.xy / vMirror.w + wob;
            float lod = mix(3.1, 0.35, puddle);
            float smear = mix(0.052, 0.004, puddle);
            vec3 refl = vec3(0.0); float sum = 0.0;
            for (int i = -3; i <= 3; i++) {
              float k = float(i) / 3.0, w = 1.0 - abs(k) * 0.7;
              refl += min(textureLod(uMirror, uv + vec2(0.0, k * smear), lod).rgb, vec3(9.0)) * w; sum += w;
            }
            refl /= sum;
            vec3 eye = normalize(cameraPosition - vGround);
            float graze = pow(1.0 - clamp(eye.y, 0.0, 1.0), 3.0);
            float k = mix(0.16 + 0.62 * graze, 0.42 + 0.55 * graze, puddle) * uWet;
            outgoingLight = outgoingLight * mix(1.0, 0.35, puddle * uWet) * (1.0 - 0.5 * k) + refl * k;
          }
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'wet';
    return mat;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, time: number, hide: THREE.Object3D[]) {
    this.uniforms.uTime.value = time;
    const { cam, height } = this;
    eye.updateMatrixWorld();
    const pos = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld);
    if (pos.y <= height) return;
    const rot = new THREE.Matrix4().extractRotation(eye.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(pos);
    const flip = (v: THREE.Vector3) => { v.y = 2 * height - v.y; return v; };
    // Mirror the whole basis: position, target and up are reflected across the ground plane.
    cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y = -cam.up.y;
    cam.position.copy(flip(pos.clone()));
    cam.lookAt(flip(look));
    cam.near = eye.near; cam.far = eye.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(eye.projectionMatrix);
    this.uniforms.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Slanted near plane: nothing below the ground may leak into the mirror.
    this.plane.set(new THREE.Vector3(0, 1, 0), -height).applyMatrix4(cam.matrixWorldInverse);
    const { clip, q, plane } = this, pm = cam.projectionMatrix, e = pm.elements;
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;

    // The ground cannot appear in its own mirror: it would read the picture while drawing it.
    if (!this.own) {
      this.own = [];
      scene.traverse((o) => { if (o instanceof THREE.Mesh && this.wet.has(o.material)) this.own!.push(o); });
    }
    hide = [...hide, ...this.own];
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(old);
    hide.forEach((o, i) => { o.visible = was[i]; });
  }

  dispose() { this.target.dispose(); this.uniforms.uNoise.value.dispose(); }
}
