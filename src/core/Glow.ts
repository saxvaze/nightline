import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** The most that anything adds to the glow, however bright it is. Without a limit a strip of light a few pixels wide hides a whole wall. */
export const CEILING = 2.4;
/** How much each of the five blurs adds, from the narrowest to the widest, for a picture `PICTURE` pixels high. The widest is a third of the screen: a veil over everything. */
const SHARES = [0.74, 0.66, 0.54, 0.34, 0.16], PICTURE = 1350;

/** What of a brightness goes into the glow: all of it at first, then less and less, never more than `CEILING`. Nothing below white glows. */
export const glowOf = (light: number) => (light <= 1 ? 0 : light / Math.hypot(1, light / CEILING));

/**
 * The blurs are so many pixels wide, whatever the size of the picture. On a phone, with a quarter of the pixels, each would
 * cover four times as much of the screen. So a smaller picture leaves the wide ones out and the glow is as wide on every
 * screen. What is finer than its pixels is lost: given to the next wider blur, it made a round bead of every small lamp.
 */
export function glowShares(height: number): number[] {
  const by = Math.log2(PICTURE / Math.max(1, height)), last = SHARES.length - 1;
  return SHARES.map((_, i) => { const at = i + by, low = Math.floor(at), part = at - low; return low < 0 ? 0 : low >= last ? (low === last ? SHARES[last] * (1 - part) : 0) : SHARES[low] * (1 - part) + SHARES[low + 1] * part; });
}

/** Takes what is brighter than white. Looks at four places for each point and limits each of them, so a speck neither flickers nor counts for more than it covers. */
const BRIGHT = `
  uniform sampler2D tDiffuse; uniform vec2 uStep; varying vec2 vUv;
  vec3 part(vec2 at) {
    vec3 c = clamp(texture2D(tDiffuse, at).rgb, 0.0, 65504.0); float v = luminance(c);
    return c * smoothstep(1.0, 1.01, v) / length(vec2(1.0, v / ${CEILING.toFixed(2)}));
  }
  void main() { gl_FragColor = vec4(0.25 * (part(vUv + uStep) + part(vUv - uStep) + part(vUv + uStep * vec2(1.0, -1.0)) + part(vUv + uStep * vec2(-1.0, 1.0))), 1.0); }`;

/** The glow round whatever is brighter than white. It may show that something is bright, never hide what stands beside it. */
export class Glow extends UnrealBloomPass {
  private apart = new THREE.Vector2();
  /** `share`: size of the picture it is worked out from. On a small screen nobody can tell half. */
  constructor(strength: number, private share = 1) {
    super(new THREE.Vector2(1, 1), strength, 0, 1); // A radius of 0 takes the shares as they are
    this.materialHighPassFilter.fragmentShader = BRIGHT; this.materialHighPassFilter.uniforms.uStep = { value: this.apart };
  }
  override setSize(w: number, h: number) {
    super.setSize(w * this.share, h * this.share);
    this.apart.set(0.5 / (w * this.share), 0.5 / (h * this.share)); // The middles of the four quarters of a point
    this.compositeMaterial.uniforms.bloomFactors.value = glowShares(h * this.share);
  }
}
