import * as THREE from 'three';

/**
 * Smoke and dust are flat cards. Where one passes through a car, a crate or somebody's shoulder it used to end in a hard line.
 * So it fades by how close the thing behind it is, read from the depth of the picture. That depth cannot be read while the
 * picture is still being drawn into it: it is copied once, just before the smoke, and only in frames that have any.
 */
export const SOFT = { tScene: { value: null as THREE.Texture | null }, uNear: { value: 0.04 }, uFar: { value: 900 }, /** 1 while the copy belongs to the picture being drawn. */ uSoft: { value: 0 } };

/** Metres in front of the camera, from a depth between 0 and 1. */
export const ahead = (z: number, near: number, far: number) => (near * far) / (far - z * (far - near));
/** How much of the smoke is left: 0 where it touches, 1 from `soft` metres on. */
export const softly = (gap: number, soft: number) => { const k = Math.max(0, Math.min(1, gap / soft)); return k * k * (3 - 2 * k); };
/** The same two for a shader: `softly(metres)` for the pixel being drawn. */
export const AHEAD = `
  uniform highp sampler2D tScene; uniform float uNear, uFar, uSoft;
  float ahead(float z) { return uNear * uFar / (uFar - z * (uFar - uNear)); }
  float softly(float soft) { return uSoft < 0.5 ? 1.0 : smoothstep(0.0, soft, ahead(texelFetch(tScene, ivec2(gl_FragCoord.xy), 0).r) - ahead(gl_FragCoord.z)); }`;

/** Keeps the copy. `world` is what the picture is drawn into. */
export class SceneDepth {
  /** Off on phones: they draw the picture in tiles, and stopping half way to copy one makes them put it all away and fetch it back. */
  on = true;
  private copy: THREE.WebGLRenderTarget | null = null;
  constructor(private world: THREE.WebGLRenderTarget) {}

  /** Called as the smoke is about to be drawn, by whatever draws it: the puddles and the small pictures while loading have another size and get none. */
  readonly take = (renderer: THREE.WebGLRenderer, _scene: unknown, camera: THREE.Camera) => {
    const { world } = this; if (!this.on || renderer.getRenderTarget() !== world) { SOFT.uSoft.value = 0; return; }
    if (!this.copy) this.copy = new THREE.WebGLRenderTarget(world.width, world.height, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: new THREE.DepthTexture(world.width, world.height, THREE.UnsignedIntType) });
    else if (this.copy.width !== world.width || this.copy.height !== world.height) this.copy.setSize(world.width, world.height);
    renderer.initRenderTarget(this.copy); renderer.copyTextureToTexture(world.depthTexture!, this.copy.depthTexture!); renderer.setRenderTarget(world);
    const { near, far } = camera as THREE.PerspectiveCamera; SOFT.tScene.value = this.copy.depthTexture; SOFT.uNear.value = near; SOFT.uFar.value = far; SOFT.uSoft.value = 1;
  };
}
