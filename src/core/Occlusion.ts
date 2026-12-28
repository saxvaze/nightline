import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Distance in front of the camera, from the depth picture. */
const DEPTH = `
  uniform sampler2D tDepth; uniform vec2 uNearFar;
  float ahead(vec2 uv) { float z = texture2D(tDepth, uv).r; return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x)); }`;

/**
 * Darkens corners, seams and the ground under things, worked out from the depth of the picture.
 * This is what makes furniture stand on a floor instead of floating over it.
 * Measured at half size, smoothed without crossing edges, then multiplied into the picture before the glow is added.
 */
export class OcclusionPass extends Pass {
  /** 0 is off, 1 is full. */
  strength = 1;
  private half = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
  private quad = new FullScreenQuad();
  private shared = { tDepth: { value: null as THREE.Texture | null }, uNearFar: { value: new THREE.Vector2(0.04, 900) } };
  private measure: THREE.ShaderMaterial;
  private smoothing: THREE.ShaderMaterial;
  private apply: THREE.ShaderMaterial;

  /** `world` is the picture to darken, with its depth. */
  constructor(private camera: THREE.PerspectiveCamera, private world: THREE.WebGLRenderTarget) {
    super();
    const make = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms: { ...this.shared, ...uniforms }, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
    this.measure = make({ uTan: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2(1, 1) } }, `
      varying vec2 vUv; uniform vec2 uTan, uTexel, uFull; ${DEPTH}
      // At half size every sample falls on the border between two pixels of the depth, and rounding took one in some rows and the other in others:
      // a dark band across a flat floor. So the middle of a real pixel is measured, and the place worked out from there.
      vec3 at(vec2 uv) { uv = (floor(uv * uFull + 0.25) + 0.5) / uFull; float d = ahead(uv); return vec3((uv * 2.0 - 1.0) * uTan * d, -d); }
      void main() {
        vec3 p = at(vUv); float d = -p.z;
        // The gun in your hands and the far distance are left alone.
        if (d > 90.0 || d < 0.05) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
        vec3 l = p - at(vUv - vec2(uTexel.x, 0.0)), r = at(vUv + vec2(uTexel.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, uTexel.y)), t = at(vUv + vec2(0.0, uTexel.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float reach = mix(0.2, 1.15, smoothstep(0.7, 6.0, d)), turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, sum = 0.0;
        vec2 size = clamp(reach / (uTan * d) * 0.5, uTexel * 2.0, vec2(0.2));
        for (int i = 0; i < 14; i++) {
          float k = (float(i) + 0.5) / 14.0, a = turn + float(i) * 2.39996; vec3 v = at(vUv + vec2(cos(a), sin(a)) * k * size) - p;
          float vv = dot(v, v), f = max(0.0, 1.0 - vv / (reach * reach));
          sum += f * f * max(0.0, (dot(v, n) - 0.012 - d * 0.0016) / sqrt(vv + 1e-4));
        }
        gl_FragColor = vec4(clamp(1.0 - sum / 14.0 * 5.4, 0.0, 1.0), clamp(d / 90.0, 0.0, 1.0), 0.0, 1.0);
      }`);
    this.smoothing = make({ tMap: { value: null }, uStep: { value: new THREE.Vector2() } }, `
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep; ${DEPTH}
      void main() {
        float d = ahead(vUv), sum = 0.0, all = 0.0;
        for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uStep * float(i) * 1.3; float w = (1.0 - abs(float(i)) * 0.22) * max(0.0, 1.0 - abs(ahead(uv) - d) * 12.0 / (0.6 + d * 0.5)); sum += texture2D(tMap, uv).r * w; all += w; }
        gl_FragColor = vec4(all > 0.0 ? sum / all : texture2D(tMap, vUv).r, 0.0, 0.0, 1.0);
      }`);
    this.apply = make({ tMap: { value: null }, tDiffuse: { value: null }, uAmount: { value: 1 } }, `
      varying vec2 vUv; uniform sampler2D tDiffuse, tMap; uniform float uAmount;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv); float o = mix(1.0, texture2D(tMap, vUv).r, uAmount), l = max(c.r, max(c.g, c.b));
        // Lamps and signs stay bright; the shade keeps a little of the colour of what it falls on.
        o = mix(o, 1.0, smoothstep(0.7, 1.8, l)); vec3 tone = c.rgb / max(l, 1e-4);
        gl_FragColor = vec4(c.rgb * pow(vec3(o), 1.35 - 0.35 * tone), c.a);
      }`);
  }

  setSize(w: number, h: number) { for (const t of this.half) t.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); }

  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) {
    const [a, b] = this.half, cam = this.camera, tan = Math.tan((cam.fov * Math.PI) / 360), draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { this.quad.material = m; renderer.setRenderTarget(to); this.quad.render(renderer); };
    this.apply.uniforms.tDiffuse.value = this.world.texture; this.apply.uniforms.uAmount.value = this.strength;
    if (!this.strength) { this.apply.uniforms.tMap.value = a.texture; draw(this.apply, write); return; }
    this.shared.tDepth.value = this.world.depthTexture; this.shared.uNearFar.value.set(cam.near, cam.far);
    this.measure.uniforms.uTan.value.set(tan * cam.aspect, tan); this.measure.uniforms.uTexel.value.set(1 / a.width, 1 / a.height); this.measure.uniforms.uFull.value.set(this.world.width, this.world.height); draw(this.measure, a);
    for (const [from, to, x, y] of [[a, b, 1 / a.width, 0], [b, a, 0, 1 / a.height]] as const) { this.smoothing.uniforms.tMap.value = from.texture; this.smoothing.uniforms.uStep.value.set(x, y); draw(this.smoothing, to); }
    this.apply.uniforms.tMap.value = a.texture; draw(this.apply, this.renderToScreen ? null : write);
  }

  dispose() { this.half.forEach((t) => t.dispose()); this.measure.dispose(); this.smoothing.dispose(); this.apply.dispose(); this.quad.dispose(); }
}
