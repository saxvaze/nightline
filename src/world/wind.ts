import type * as THREE from 'three';
import { clamp, smooth } from './random';

/**
 * A light wind over a wood. One formula for everything that moves in it, on the graphics card and here: a gust bends the
 * grass, then the ferns beside it, then the tree behind them, because it travels. 0 is still air, 1 the strongest gust.
 */
export const WIND = { /** Where it blows to, one metre long. */ x: 0.80, z: 0.60, /** Metres a second. */ speed: 4.6 };

export function gust(x: number, z: number, t: number): number {
  const d = x * WIND.x + z * WIND.z - t * WIND.speed, s = -x * WIND.z + z * WIND.x;
  const a = Math.sin(d * 0.23 + 1.6 * Math.sin(s * 0.071 + d * 0.031)), b = Math.sin(d * 0.083 + s * 0.043 + 2);
  return clamp(0.12 + 0.88 * smooth(-0.9, 1.15, a * 0.62 + b * 0.62) * (0.8 + 0.2 * Math.sin(t * 0.13)), 0, 1);
}
/** GLSL: the same as `gust`. */
export const GUST = `
  const vec2 WINDWARD = vec2(${WIND.x.toFixed(3)}, ${WIND.z.toFixed(3)});
  float gustAt(vec2 p, float t) {
    float d = dot(p, WINDWARD) - t * ${WIND.speed.toFixed(3)}, s = dot(p, vec2(-WINDWARD.y, WINDWARD.x));
    float a = sin(d * 0.23 + 1.6 * sin(s * 0.071 + d * 0.031)), b = sin(d * 0.083 + s * 0.043 + 2.0);
    return clamp(0.12 + 0.88 * smoothstep(-0.9, 1.15, a * 0.62 + b * 0.62) * (0.8 + 0.2 * sin(t * 0.13)), 0.0, 1.0);
  }`;

/** GLSL for something that stands on `foot` (instances only): a shift in metres of the world, turned into the space of the model. */
const INTO = 'vec3 into(vec3 v) { return vec3(dot(instanceMatrix[0].xyz, v), dot(instanceMatrix[1].xyz, v), dot(instanceMatrix[2].xyz, v)) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz); }';
/**
 * Trees in the wind: the whole stem leans with a gust and swings back, limbs dip, needles tremble at their ends.
 * `time` is the clock everything in this wood shares. Shapes need the number `flex` at each point; without it only the stem moves.
 */
export function rustle(mat: THREE.Material, time: { value: number }, key: string) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r); s.uniforms.uWindTime = time; s.uniforms.uWindOn = ON;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float flex; uniform float uWindTime, uWindOn; ${GUST}\n#ifdef USE_INSTANCING\n${INTO}\n#endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        vec2 foot = instanceMatrix[3].xz; float who = fract(sin(dot(foot, vec2(12.99, 78.23))) * 437.58) * 6.283, t = uWindTime, g = gustAt(foot, t) * uWindOn, h = position.y * 0.1, turn = atan(position.z, position.x);
        vec3 go = vec3(WINDWARD.x, 0.0, WINDWARD.y) * (h * h * (0.13 * g + 0.055 * uWindOn * sin(t * 1.05 + who) * (0.35 + g)) + flex * 0.12 * g);
        go.y += flex * flex * uWindOn * (0.035 + 0.13 * g) * sin(t * 1.75 + who + turn * 2.0 + position.y * 0.6); go += normal * flex * uWindOn * 0.022 * (0.25 + g) * sin(t * 6.1 + position.x * 5.0 + position.y * 6.0 + who);
        transformed += into(go);
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => key;
}
/** 1 is on. For a picture with and one without, and for measuring. */
export const ON = { value: 1 };
/** The trees one can only see from far away, for the material of `farTreeMaterial`: their tops lean as the gust passes over the valley. */
export function rustleFar(mat: THREE.Material, time: { value: number }, key: string) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r); s.uniforms.uWindTime = time; s.uniforms.uWindOn = ON; const at = 'vec3 transformed = (inverse(modelMatrix) * vec4(farTree(position, modelMatrix), 1.0)).xyz;';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uWindTime, uWindOn; ${GUST}`).replace(at, `${at}\n{ float g = gustAt(aAt.xz, uWindTime); transformed.xz += WINDWARD * uWindOn * position.y * position.y * aAt.w * (0.30 * g + 0.10 * sin(uWindTime * 1.05 + aLook.z * 40.0) * (0.35 + g)); }`);
  };
  mat.customProgramCacheKey = () => key;
}
export { INTO as INTO_MODEL };
