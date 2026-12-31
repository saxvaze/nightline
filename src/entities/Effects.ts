import * as THREE from 'three';
import { AHEAD, SOFT } from '../core/SoftEdge';
import type { P3 } from '../world/Collision';
import { noiseTexture } from '../world/textures';

const MAX = 900, BEAMS = 72, GLYPHS = 72, STREAKS = 520, PUFFS = 150, CHIPS = 560, UP = new THREE.Vector3(0, 1, 0);
/** How many marks stay in the world. The oldest fade before their place is taken. */
export const MARKS = 260;
const rnd = (k: number) => (Math.random() - 0.5) * 2 * k;
const SIDE = new THREE.Vector3(), ALONG = new THREE.Vector3(), SHADE = new THREE.Color(), SHADE2 = new THREE.Color(), TONE = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);

const NOISE = 'float hash(float n) { return fract(sin(n) * 43758.5453); }';

/** Light drawn between two points: shots and electric arcs. A flat strip that always turns to the viewer. */
const BEAM_VERTEX = `
  attribute vec3 aFrom, aTo, aTint; attribute vec4 aState; uniform float uTime;
  varying vec3 vTint; varying vec4 vState; varying vec2 vAt; varying float vLen; ${NOISE}
  void main() {
    vec3 axis = aTo - aFrom; float len = max(0.001, length(axis)); axis /= len;
    float u = position.y, step24 = floor(u * 24.0 + 0.5);
    vec3 p = aFrom + axis * len * u, side = normalize(cross(axis, cameraPosition - p) + 1e-5), lift = cross(axis, side);
    float frame = floor(uTime * 45.0), env = sin(3.14159 * u) * aState.z;
    p += side * (hash(step24 * 7.1 + aState.y + frame) - 0.5) * 2.0 * env + lift * (hash(step24 * 3.7 + aState.y * 2.0 + frame) - 0.5) * 2.0 * env;
    // Thin next to the eye, and never thinner than about a pixel far away.
    float d = distance(cameraPosition, p), w = aState.w * mix(0.3, 1.0, smoothstep(0.4, 5.0, d)) + d * 0.0022;
    vTint = aTint; vState = aState; vAt = vec2(position.x * 2.0, u); vLen = len;
    gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * w, 1.0);
  }`;
const BEAM_FRAGMENT = `
  varying vec3 vTint; varying vec4 vState; varying vec2 vAt; varying float vLen; uniform float uTime; ${NOISE}
  void main() {
    float k = vState.x, x = abs(vAt.x), core = smoothstep(0.24, 0.04, x), halo = pow(1.0 - x, 3.0);
    if (vState.z > 0.0) { gl_FragColor = vec4((vTint * (core * 3.0 + halo * 0.8) + core * 1.2) * k, 1.0); return; }
    // The bolt burns out first and leaves a broken trail that thins away.
    float cell = floor(vAt.y * vLen * 5.0), gone = step(hash(cell + vState.y), smoothstep(0.75, 0.0, k) * 1.05);
    float head = exp(-abs(vAt.y - (1.0 - k) * 4.0) * vLen * 0.35);
    float hot = pow(k, 5.0);
    vec3 c = vTint * (core * (hot * 4.0 + 0.55 * k) + halo * (hot * 0.9 + 0.22 * k)) + vec3(core * (hot * 2.2 + head * 2.5));
    gl_FragColor = vec4(c * (1.0 - gone * (1.0 - hot)), 1.0);
  }`;

/** Flat shapes of light: 0 gun flash, 1 shock ring, 2 hexagon ripple on armour, 3 hot mark on a wall. */
const GLYPH_VERTEX = `
  attribute vec3 aPos, aDir, aTint; attribute vec4 aState; varying vec3 vTint; varying vec4 vState; varying vec2 vAt;
  void main() {
    float age = 1.0 - aState.x, open = 1.0 - pow(1.0 - age, 3.0);
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    if (dot(aDir, aDir) > 0.5) { r = normalize(cross(abs(aDir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), aDir)); u = cross(aDir, r); }
    float size = aState.w * (aState.z == 1.0 ? 0.15 + 0.85 * open : aState.z == 0.0 ? 0.75 + 0.25 * open : 1.0);
    vTint = aTint; vState = aState; vAt = position.xy * 2.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPos + (r * position.x + u * position.y) * size, 1.0);
  }`;
const GLYPH_FRAGMENT = `
  varying vec3 vTint; varying vec4 vState; varying vec2 vAt; ${NOISE}
  float hexDist(vec2 p) { p = abs(p); return max(p.x * 0.866 + p.y * 0.5, p.y); }
  void main() {
    vec2 p = vAt; float k = vState.x, age = 1.0 - k, r = length(p), a = atan(p.y, p.x), edge = smoothstep(1.0, 0.7, r); vec3 c;
    if (vState.z < 0.5) {
      float core = exp(-r * r * 38.0), rays = pow(abs(cos(a * 2.0 + vState.y)), 46.0) * exp(-r * 4.2) + pow(abs(cos(a * 3.0 - vState.y * 2.0)), 70.0) * exp(-r * 6.5) * 0.7;
      float streak = exp(-abs(p.y) * 46.0) * exp(-abs(p.x) * 2.6), hex = smoothstep(0.045, 0.0, abs(hexDist(p) - 0.2 - age * 0.5)) * (0.35 + k);
      c = vTint * (core * 1.5 + rays * 1.5 + streak * 1.0 + hex * 0.8 + exp(-r * 5.0) * 0.12) + vec3(core * 0.9 + streak * 0.15); c *= k * edge;
    } else if (vState.z < 1.5) {
      float line = smoothstep(0.07, 0.0, abs(r - 0.86)), gaps = 0.25 + 0.75 * step(0.3, fract(a * 1.9099 + vState.y));
      c = vTint * (line * gaps * 2.6 + smoothstep(0.4, 0.86, r) * step(r, 0.86) * 0.18) * k * k;
    } else if (vState.z < 2.5) {
      vec2 g = p * 4.2, s = vec2(1.0, 1.732), h1 = mod(g, s) - s * 0.5, h2 = mod(g - s * 0.5, s) - s * 0.5, h = dot(h1, h1) < dot(h2, h2) ? h1 : h2, id = g - h;
      float cell = max(abs(h.x), abs(h.x) * 0.5 + abs(h.y) * 0.866), rim = smoothstep(0.38, 0.48, cell), far = length(id) / 4.2;
      float wave = exp(-pow((far - age * 1.1) * 4.5, 2.0)), blink = step(0.35, hash(dot(id, vec2(3.1, 7.7)) + vState.y));
      c = vTint * (rim * (wave * 2.6 + 0.25 * k) + (1.0 - rim) * wave * blink * 0.7) * k + (vTint * 1.2 + 0.5) * exp(-r * r * 70.0) * k * k; c *= edge;
    } else {
      float d = hexDist(p), rim = smoothstep(0.09, 0.0, abs(d - 0.6)), heat = exp(-r * r * 9.0);
      c = mix(vec3(1.0, 0.16, 0.02), vTint, smoothstep(0.35, 0.9, k)) * (heat * 2.6 * k * k + rim * 1.1 * pow(k, 4.0)) + vec3(heat * 2.0 * pow(k, 8.0)); c *= edge;
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

/**
 * Where something thrown is after `t` seconds: it falls, bounces twice and slides to rest. Everything follows from
 * the time, so a thousand pieces cost the processor nothing after the moment they are thrown.
 */
const TRAVEL = `
  vec3 travel(vec3 p, inout vec3 v, float g, float ground, float spring, float t, out float down, out float air) {
    down = 0.0; float t1 = (v.y + sqrt(v.y * v.y + 2.0 * g * max(p.y - ground, 0.0))) / g; air = min(t, t1);
    if (t < t1) { p += v * t; p.y -= 0.5 * g * t * t; v.y -= g * t; return p; }
    p.xz += v.xz * t1; p.y = ground; v = vec3(v.x * 0.5, (g * t1 - v.y) * spring, v.z * 0.5); t -= t1; t1 = 2.0 * v.y / g; air += min(t, t1) * 0.6;
    if (t < t1) { p += v * t; p.y -= 0.5 * g * t * t; v.y -= g * t; return p; }
    p.xz += v.xz * t1; v *= vec3(0.45, spring * 0.7, 0.45); t -= t1; t1 = 2.0 * v.y / g; air += min(t, t1) * 0.4; down = smoothstep(0.0, t1 + 0.05, t);
    if (t < t1) { p += v * t; p.y -= 0.5 * g * t * t; v.y -= g * t; return p; }
    p.xz += v.xz * (t1 + 0.1 * (1.0 - exp((t1 - t) * 10.0))); v = vec3(0.0, -0.001, 0.0); return p;
  }`;

/** Sparks: strips stretched along the way they fly. Metal cools from white to red, shots keep their own colour. */
const STREAK_VERTEX = `
  attribute vec4 s0, s1, s2, s3; uniform float uClock; varying vec3 vC; varying vec2 vAt; ${NOISE} ${TRAVEL}
  void main() {
    float t = uClock - s0.w, k = 1.0 - t / s1.w; if (k <= 0.0 || t < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 v = s1.xyz; float down, air; vec3 p = travel(s0.xyz, v, s3.y, s3.x, 0.42, t, down, air);
    float speed = length(v), d = distance(cameraPosition, p), wide = s2.w * (0.6 + 0.4 * k) + d * 0.0007, len = max(wide, min(speed * 0.020, 0.30));
    vec3 dir = v / max(speed, 1e-4), side = normalize(cross(dir, cameraPosition - p) + 1e-6);
    vec3 cool = mix(vec3(1.0, 0.16, 0.02), mix(vec3(1.0, 0.50, 0.12), vec3(1.0, 0.86, 0.55), smoothstep(0.55, 1.0, k)), smoothstep(0.05, 0.6, k));
    vC = (s3.w > 0.5 ? s2.rgb * cool : s2.rgb) * min(1.0, k * 2.6) * (0.75 + 0.5 * hash(floor(uClock * 40.0) + s3.z));
    vAt = vec2(position.x * 2.0, position.y); gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * wide * 2.0 - dir * position.y * len, 1.0);
  }`;
const STREAK_FRAGMENT = 'varying vec3 vC; varying vec2 vAt; void main() { float x = 1.0 - abs(vAt.x), y = 1.0 - vAt.y; gl_FragColor = vec4(vC * (x * x * (0.4 + 0.6 * x)) * y * smoothstep(0.0, 0.12, vAt.y + 0.06), 1.0); }';

/** Dust and smoke: torn, soft clouds that grow, drift and thin out. Near the wall they came from they fade, so no edge shows. */
const PUFF_VERTEX = `
  attribute vec4 s0, s1, s2, s3, s4; uniform float uClock; varying vec4 vC; varying vec2 vAt, vN; varying float vPlane, vSoft;
  void main() {
    float t = uClock - s0.w, k = 1.0 - t / s1.w; if (k <= 0.0 || t < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float size = mix(s3.x, s3.y, 1.0 - exp(-t * 3.2 / max(0.5, s1.w * 0.7))), a = s3.z * 6.28 + t * (fract(s3.z * 7.0) - 0.5) * 0.9;
    vec3 p = s0.xyz + s1.xyz * (1.0 - exp(-t * 4.5)) / 4.5 + vec3(0.0, s3.w * t, 0.0), r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 at = p + (r * position.x + u * position.y) * size; vSoft = size * (dot(s4.xyz, s4.xyz) > 0.0 ? 0.3 : 0.45); vPlane = dot(at, s4.xyz) - s4.w;
    float near = smoothstep(0.25, 1.2, distance(cameraPosition, p)); // Never a grey wall in the player's face
    vC = vec4(s2.rgb, s2.w * smoothstep(0.0, 0.035, t) * k * sqrt(k) * near); vAt = position.xy * 2.0; float c = cos(a), s = sin(a); vN = mat2(c, s, -s, c) * vAt * 0.21 + fract(s3.z * vec2(13.7, 5.3));
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const PUFF_FRAGMENT = `
  uniform sampler2D uNoise; varying vec4 vC; varying vec2 vAt, vN; varying float vPlane, vSoft; ${AHEAD}
  void main() {
    float r = length(vAt); if (r > 1.0) discard;
    vec4 n = texture2D(uNoise, vN); float big = n.r * 0.7 + n.b * 0.3, body = smoothstep(0.98, 0.1, r + (0.5 - big) * 1.5 + (0.5 - n.g) * 0.35) * smoothstep(1.0, 0.7, r);
    float a = vC.a * body * min(smoothstep(-0.01, vSoft, vPlane), softly(vSoft)); // Against its own wall, and against whatever else is there
    gl_FragColor = vec4(vC.rgb * (0.62 + 0.55 * big + vAt.y * 0.16) * a, a);
  }`;

/** Fog for colours that are already multiplied by how much they cover. */
const FOG = `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
    float haze1 = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
    float haze1 = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, haze1);
  #endif`;

/** Splinters of all kinds: one six-sided flake, cut differently every time. `SHARD` names what it is made of. */
export const SHARD = { grit: 0, wood: 1, metal: 2, glass: 3, can: 4, plastic: 5, snow: 6 } as const;
function chipMaterial(clock: THREE.IUniform): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, flatShading: true, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 s0, s1, s2, s3, s4; uniform float uClock; varying vec3 vTone; varying vec4 vStuff; ${NOISE} ${TRAVEL}
      vec3 turn(vec3 p, vec3 a, float k) { return p * cos(k) + cross(a, p) * sin(k) + a * dot(a, p) * (1.0 - cos(k)); }`)
      .replace('#include <begin_vertex>', `
        float t = uClock - s0.w, left = s1.w - t, seed = s3.w, kind = s4.w, down, air; vec3 v = s1.xyz;
        float glassy = step(abs(kind - 3.0), 0.5), round1 = step(abs(kind - 4.0), 0.5), loose = step(abs(kind - 6.0), 0.5);
        vec3 at = travel(s0.xyz, v, 9.8, s2.w, mix(mix(0.3, 0.22, glassy), 0.05, loose), max(t, 0.0), down, air);
        // Three corners stay out and three are pulled in: triangles, kites and slivers
        float middle = step(abs(position.x) + abs(position.z), 0.01), corner = floor(atan(position.z, position.x + middle) / 1.0472 + 6.75), odd = mod(corner, 2.0);
        vec3 q = position; q.xz *= mix(mix(mix(0.8, 1.2, hash(corner + seed * 9.0)), mix(0.5, 0.95, hash(corner * 3.0 + seed * 5.0)), odd), 1.0, round1);
        q.x += q.z * (hash(seed * 3.0) - 0.5) * 0.9 * (1.0 - round1); q *= s3.xyz * smoothstep(0.0, 1.2, left) * step(0.0, t);
        vec3 n = normalize(s4.xyz), x = normalize(cross(n, abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), z = cross(x, n), axis = normalize(vec3(hash(seed), hash(seed + 1.7), hash(seed + 2.9)) - 0.5);
        float a = air * (4.0 + 16.0 * hash(seed + 4.1)) * mix(1.0, 0.6, glassy), yaw = hash(seed + 6.0) * 6.28; vec3 tumble = turn(x * q.x + n * q.y + z * q.z, axis, a);
        vec3 flatQ = vec3(q.x * cos(yaw) - q.z * sin(yaw), q.y, q.x * sin(yaw) + q.z * cos(yaw)); if (round1 > 0.5) flatQ = vec3(q.y * cos(yaw) - q.z * sin(yaw), q.x, q.y * sin(yaw) + q.z * cos(yaw));
        vec3 transformed = at + mix(tumble, flatQ, down) + vec3(0.0, mix(0.004, s3.x * round1, down) + s3.y * 0.5 * down, 0.0);
        vTone = s2.rgb; vStuff = vec4(kind, seed, down, a);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone; varying vec4 vStuff; float glassy; float made(float k) { return step(abs(vStuff.x - k), 0.5); }')
      .replace('#include <color_fragment>', 'glassy = made(3.0); diffuseColor.rgb = vTone;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.93 - glassy * 0.86 - made(2.0) * 0.6 - made(4.0) * 0.62 - made(5.0) * 0.5, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = made(2.0) * 0.85 + made(4.0) * 0.55;')
      .replace('#include <opaque_fragment>', `
        // Glass is mostly what it mirrors: clear in the middle, bright when a face swings past a lamp
        float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0), wink = pow(abs(sin(vStuff.w * 1.3 + vStuff.y * 40.0 + dot(normalize(vViewPosition), vec3(19.0, 23.0, 17.0)) * (0.3 + vStuff.z))), 40.0);
        float sheen = 0.5 + 0.5 * sin(dot(normal, vec3(2.1, 3.7, 1.3)) * 2.6 + vStuff.y * 30.0); sheen *= sheen;
        float cover = mix(1.0, 0.30 + 0.30 * sheen + 0.4 * rim, glassy); vec3 flare = glassy * (totalDiffuse * (wink * 8.0 + rim * 1.6) + vTone * (0.22 + 1.9 * sheen * sheen + 0.5 * rim + 3.2 * wink) + totalSpecular * 1.6);
        gl_FragColor = vec4((totalDiffuse + totalEmissiveRadiance) * cover + totalSpecular + min(flare, vec3(5.0)), cover);`).replace('#include <fog_fragment>', FOG);
  };
  m.customProgramCacheKey = () => 'chips';
  return m;
}

/**
 * Everything a shot can leave on a surface, drawn in one call and lit like the wall it lies on.
 * The numbers are used by the shader below; `Mark.kind` picks one.
 */
export const MARK = { stone: 0, metal: 1, wood: 2, cloth: 3, rubber: 4, snow: 5, ice: 6, glass: 7, scorch: 8, rim: 9, plastic: 10, tempered: 11, screen: 12 } as const;
export interface Mark {
  kind: number; at: P3; n: P3;
  /** Which way is up in the picture: the grain of wood, the height of a pane. */
  up?: P3;
  /** Half the width and height in metres. */
  w: number; h?: number;
  /** Colour of the surface, and of the shot that hit it. */
  base: THREE.Color; tint: THREE.Color;
  /** Nothing is drawn outside this: left, bottom, right, top in metres from the middle. */
  clip?: [number, number, number, number];
}

function markMaterial(clock: THREE.IUniform, newest: THREE.IUniform): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  m.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock; s.uniforms.uNewest = newest;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 s0, s1, s2, s3, s4, s5; uniform float uClock, uNewest; varying vec2 vP; varying vec4 vInfo, vClip; varying vec3 vBase, vTint, vAcross, vUp; varying vec2 vSize;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = s2.xyz;')
      .replace('#include <begin_vertex>', `
        vec3 up = cross(s2.xyz, s1.xyz); vP = position.xy * 2.0 * vec2(s1.w, s2.w); vec3 transformed = s0.xyz + s1.xyz * vP.x + up * vP.y + s2.xyz * 0.0025; if (s1.w <= 0.0) transformed = vec3(0.0);
        float old = uNewest - s5.w; vInfo = vec4(floor(s3.w + 0.01), fract(s3.w) * 97.0, uClock - s0.w, 1.0 - smoothstep(${(MARKS * 0.86).toFixed(1)}, ${(MARKS - 2).toFixed(1)}, old));
        vBase = s3.rgb; vTint = s5.rgb; vClip = s4; vSize = vec2(s1.w, s2.w); vAcross = (viewMatrix * vec4(s1.xyz, 0.0)).xyz; vUp = (viewMatrix * vec4(up, 0.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vP, vSize; varying vec4 vInfo, vClip; varying vec3 vBase, vTint, vAcross, vUp;
      float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); } float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.0), f.x), f.y); }
      // Glowing metal as it cools, 1 white-hot to 0 cold
      vec3 heat(float k) { return vec3(1.0, 0.13, 0.015) * smoothstep(0.02, 0.4, k) * 1.4 + vec3(1.0, 0.5, 0.1) * smoothstep(0.35, 0.8, k) * 2.2 + vec3(1.0, 0.9, 0.7) * smoothstep(0.75, 1.0, k) * 3.0; }
      // A crack star: bent rays, and rings of straight pieces between them. tilt is how each loose piece leans.
      void star(vec2 p, float R, float seed, float grown, float wide, out float line, out float shade, out vec2 tilt, out float piece) {
        float r = length(p), px = max(length(dFdx(p)), length(dFdy(p))) * 0.75, N = floor(9.0 + 6.0 * h1(seed)), a = (atan(p.y, p.x) / 6.28319 + 0.5) * N, sector = floor(a), lo = sector, hi = sector, idLo = 0.0; line = 0.0; shade = 0.0;
        for (int k = -1; k <= 1; k++) {
          float i = mod(sector + float(k) + N, N), at = sector + float(k) + 0.5 + (h1(i * 7.3 + seed) - 0.5) * 0.62; if (at <= a) { lo = at; idLo = i; hi = sector + float(k) + 1.5 + (h1(mod(i + 1.0, N) * 7.3 + seed) - 0.5) * 0.62; }
          float q = r / (R * 0.19), q0 = floor(q), bend = mix(h1(i * 3.1 + q0 + seed), h1(i * 3.1 + q0 + 1.0 + seed), fract(q)) - 0.5, len = R * (0.42 + 0.58 * h1(i * 5.7 + seed)) * grown;
          float off = abs((a - at) / N * 6.28319 - bend * 0.2 * smoothstep(0.02 * R, 0.4 * R, r)) * r, w = wide * (1.15 - 0.8 * r / len), on = step(r, len);
          // Some rays split in two
          if (h1(i * 9.1 + seed) > 0.5) { float r0 = len * 0.4, o2 = abs((a - at) / N * 6.28319 - bend * 0.2 - (h1(i + seed) > 0.5 ? 1.0 : -1.0) * (r - r0) / R * 0.5) * r; if (r > r0 && r < len * 0.9) { line = max(line, (1.0 - smoothstep(w * 0.5, w * 0.5 + px, o2)) * 0.7 * min(1.0, 1.6 * w / px)); } }
          line = max(line, (1.0 - smoothstep(w, w + px, off)) * on * min(1.0, 0.22 + 2.4 * w / px)); shade = max(shade, (1.0 - smoothstep(w, w * 3.5 + px * 1.5, off)) * on * min(1.0, 0.3 + 3.0 * w / px));
        }
        float turn = (a - lo) / max(hi - lo, 0.01) - 0.5, half1 = (hi - lo) / N * 3.14159, band = 0.0;
        for (int k = 0; k < 4; k++) {
          float fk = float(k), g = h2(vec2(idLo + 3.0, fk) + seed), rk = R * (0.10 + 0.15 * fk + 0.03 * fk * fk) * (0.82 + 0.36 * g) * cos(half1) / cos(turn * 2.0 * half1), on = step(0.26 + 0.13 * fk, g) * step(rk, R * grown * 0.8), off = abs(r - rk), w = wide * 0.75;
          line = max(line, (1.0 - smoothstep(w, w + px, off)) * on * min(1.0, 2.0 * w / px)); shade = max(shade, (1.0 - smoothstep(w, w * 3.0 + px * 1.5, off)) * on * 0.8 * min(1.0, 3.0 * w / px)); if (r > rk) band = fk + 1.0;
        }
        piece = h2(vec2(idLo, band) + seed * 1.7); tilt = (vec2(h1(piece * 51.0), h1(piece * 87.0)) - 0.5) * smoothstep(R * grown, R * 0.2, r);
      }
      float cover, shine, height; vec2 lean; vec3 lit, tone; float ro, me;
      void mark() {
        float kind = vInfo.x, seed = vInfo.y, age = max(vInfo.z, 0.0), R = vSize.x; vec2 p = vP, q = p / vSize, dir = q / max(length(q), 1e-4); float r = length(q), grain = n2(p * 700.0 + seed);
        cover = 0.0; height = 0.0; lean = vec2(0.0); lit = vec3(0.0); ro = 0.92; me = 0.0; vec3 col = vBase; shine = -1.0;
        float ember = exp(-age * 5.5), wob = n2(dir * 1.8 + seed) - 0.5, wob2 = n2(dir * 6.0 + seed * 2.0) - 0.5;
        if (kind < 0.5) { // Stone: a pale crater with a pit, crumbs round it and hairline cracks
          float edge = 0.56 + wob * 0.34 + (n2(q * 3.1 + seed) - 0.5) * 0.45 + (n2(q * 9.0 + seed) - 0.5) * 0.20, in1 = smoothstep(edge + 0.035, edge - 0.035, r), pit = smoothstep(0.30, 0.10, r + (n2(q * 6.0 + seed * 3.0) - 0.5) * 0.25), a = atan(q.y, q.x) * 0.9549 + wob * 1.5, hair = smoothstep(0.03 + 0.02 * r, 0.0, abs(fract(a + h1(seed)) - 0.5) * r) * smoothstep(1.0, 0.6, r + wob * 0.6) * step(0.45, h1(floor(a + h1(seed)) + seed));
          float dusty = smoothstep(1.0, edge, r + wob2 * 0.3) * (0.18 + 0.25 * n2(p * 160.0 + seed));
          col = mix(vBase * 1.35 + 0.05, vBase * 1.9 + 0.13, 0.35 * grain + 0.65 * n2(p * 210.0 + seed)); col *= 1.0 - 0.72 * pit; col = mix(col, vBase * 0.16, hair * (1.0 - in1)); cover = max(in1, max(hair * 0.75, dusty)); height = R * (-0.34 * smoothstep(edge, 0.05, r) - 0.10 * n2(p * 130.0 + seed) * in1 + 0.03 * smoothstep(0.14, 0.0, abs(r - edge)));
          lit = (vTint * 2.4 * ember + heat(exp(-age * 7.0)) * 0.3) * pit;
        } else if (kind < 1.5) { // Metal: a hole with a torn bright rim in a dent, paint gone round it
          float rag = n2(dir * 9.0 + seed) - 0.5, hole = smoothstep(0.17 + rag * 0.05, 0.13 + rag * 0.05, r), ring = smoothstep(0.33 + rag * 0.16, 0.27 + rag * 0.16, r) * (1.0 - hole), bare = smoothstep(0.03, -0.03, r - 0.43 - wob * 0.5 - wob2 * 0.22), dent = smoothstep(1.0, 0.35, r);
          col = mix(vBase, vec3(0.30, 0.31, 0.33) * (0.8 + 0.4 * grain), bare); col = mix(col, vec3(0.72, 0.73, 0.75), ring); col = mix(col, vec3(0.012), hole); ro = mix(mix(mix(0.35, 0.5, bare), 0.24, ring), 1.0, hole); me = max(bare * 0.7, ring) * (1.0 - hole);
          cover = max(max(hole, ring), max(bare, dent * 0.42)); height = R * (-0.30 * smoothstep(0.95, 0.1, r) + 0.10 * ring); float k = exp(-age * 1.9) * smoothstep(0.52 + wob * 0.2, 0.15, r); lit = heat(k) * (0.35 + 0.65 * max(ring, hole)) + vTint * 1.6 * ember * smoothstep(0.6, 0.1, r);
        } else if (kind < 2.5) { // Wood: torn along the grain, pale inside
          float strip = floor(q.x * 13.0 + wob * 1.2), reach = 0.35 + 0.65 * h1(strip + seed), up1 = smoothstep(reach, reach - 0.12, abs(q.y)) * smoothstep(0.62, 0.30, abs(q.x) + abs(q.y) * 0.28), hole = smoothstep(0.24, 0.17, length(q * vec2(1.25, 0.8)) + wob2 * 0.1);
          float edge = abs(fract(q.x * 13.0 + wob * 1.2) - 0.5) * 2.0; col = mix(vec3(0.42, 0.27, 0.14), vec3(0.72, 0.54, 0.33), h1(strip * 3.0 + seed)) * (0.75 + 0.35 * n2(p * vec2(500.0, 60.0))); col *= mix(1.0, 0.35, smoothstep(0.75, 1.0, edge)); col = mix(col, vec3(0.02, 0.014, 0.01), hole);
          cover = max(up1, hole); height = R * (-0.35 * hole + (h1(strip + seed * 3.0) - 0.4) * 0.22 * up1); lit = (vTint * 1.8 * ember + heat(exp(-age * 3.2)) * 0.6) * smoothstep(0.30, 0.16, length(q * vec2(1.25, 0.8))) ;
        } else if (kind < 3.5) { // Cloth: a small tear with loose filling
          float a = atan(q.y, q.x), slit = 0.16 + 0.26 * pow(abs(cos(a * 1.5 + seed)), 6.0) + wob2 * 0.08, hole = smoothstep(slit + 0.03, slit - 0.03, r), fluff = smoothstep(slit + 0.42, slit, r + (n2(q * 9.0 + seed) - 0.5) * 0.7), pale = n2(q * 22.0 + seed);
          col = mix(vBase * 0.5, vec3(0.60, 0.57, 0.50) * (0.6 + 0.6 * pale), step(0.5, fluff * (0.4 + pale))); col = mix(col, vec3(0.03, 0.026, 0.022), hole * (0.55 + 0.45 * step(0.35, n2(q * 14.0)))); cover = max(hole, smoothstep(0.25, 0.65, fluff)); height = R * 0.25 * fluff * pale; lit = vTint * 1.4 * ember * hole;
        } else if (kind < 4.5) { // Rubber: it closes up again round a small dark hole
          float hole = smoothstep(0.17, 0.10, r + wob2 * 0.06), a = atan(q.y, q.x), pucker = smoothstep(0.75, 0.15, r); col = mix(vBase * 1.5 + 0.02, vec3(0.004), hole); cover = max(hole, pucker * 0.7); ro = 0.85; height = R * pucker * (0.10 * cos(a * 7.0 + seed) - 0.3 * smoothstep(0.4, 0.0, r)); lit = vTint * 1.3 * ember * smoothstep(0.35, 0.1, r);
        } else if (kind < 5.5) { // Snow: a bowl with a soft lip, glazed where it melted
          float edge = 0.60 + wob * 0.30, in1 = smoothstep(edge + 0.12, edge - 0.12, r), pit = smoothstep(0.42 + wob2 * 0.15, 0.12, r); col = mix(vBase, vBase * vec3(0.50, 0.62, 0.80), in1 * 0.75); col = mix(col, vBase * vec3(0.20, 0.27, 0.38), pit); ro = mix(0.85, 0.28, pit); cover = smoothstep(1.0, 0.72, r + (n2(q * 6.0 + seed) - 0.5) * 0.45); height = R * (-0.55 * smoothstep(edge + 0.1, 0.0, r) + 0.20 * exp(-pow((r - edge - 0.12) * 7.0, 2.0)) * (0.5 + n2(q * 8.0 + seed))); lit = vTint * 1.8 * ember * pit;
        } else if (kind > 7.5 && kind < 8.5) { // Scorch: soot, and a melted spot
          float soot = exp(-r * r * 5.0) * (0.55 + 0.6 * n2(q * 5.0 + seed)), core = smoothstep(0.26 + wob2 * 0.12, 0.16, r), lip = smoothstep(0.09, 0.0, abs(r - 0.26 - wob2 * 0.12)); col = mix(vec3(0.012), vBase * 0.35, lip * 0.8); ro = mix(0.95, 0.35, max(core, lip)); cover = min(0.92, max(soot, max(core, lip * 0.8))) * smoothstep(1.0, 0.8, r); height = R * (-0.12 * core + 0.09 * lip); lit = (vTint * 2.0 * ember + heat(exp(-age * 3.0)) * 0.5) * max(core, lip * 0.6);
        } else if (kind > 9.5 && kind < 10.5) { // Plastic: melted through, with a raised rim
          float hole = smoothstep(0.22, 0.17, r + wob2 * 0.08), lip = smoothstep(0.16, 0.0, abs(r - 0.30 - wob2 * 0.1)), dim = smoothstep(0.95, 0.3, r + wob * 0.3); col = mix(vBase * 0.45, vBase * 0.8, lip); col = mix(col, vec3(0.008), hole); ro = mix(0.6, 0.25, lip); cover = max(max(hole, lip), dim * 0.5); height = R * (0.16 * lip - 0.2 * hole); lit = (vTint * 1.8 * ember + heat(exp(-age * 2.6)) * 0.7) * max(lip * 0.7, hole);
        } else if (kind > 8.5 && kind < 9.5) { // What stays in the frame of a broken pane
          vec2 e = vSize - abs(p); float d = min(e.x, e.y), along = e.x < e.y ? p.y + sign(p.x) * 7.0 : p.x + sign(p.y) * 13.0, w = 0.10 + 0.05 * h1(seed), c0 = floor(along / w), f = fract(along / w), top = h1(c0 + seed), t0 = top * top * 0.16 + 0.012, lean1 = 0.25 + 0.5 * h1(c0 * 3.0 + seed), tooth = t0 * (f < lean1 ? f / lean1 : (1.0 - f) / (1.0 - lean1)) + 0.012, px = fwidth(d) + 1e-5;
          float in1 = smoothstep(px, -px, d - tooth), rim = smoothstep(0.0035 + px, 0.0, abs(d - tooth)); col = vec3(0.62, 0.78, 0.80); cover = max(in1 * 0.16, rim * 0.85); shine = max(in1, rim); ro = 0.06; lean = (vec2(h1(c0 + 1.3), h1(c0 + 2.9)) - 0.5) * 0.3; if (r < 0.0) cover = 0.0;
        } else { // Glass in all its forms
          float thick = step(5.5, kind) * step(kind, 6.5), temper = step(10.5, kind) * step(kind, 11.5), panel = step(11.5, kind), grown = 1.0 - pow(1.0 - min(1.0, age / 0.11), 3.0), line, shade, piece; vec2 tilt; star(p, R, seed, 0.12 + 0.88 * grown, mix(0.0017, 0.0028, thick), line, shade, tilt, piece);
          float d = length(p), hole = smoothstep(0.0085, 0.0062, d + (n2(dir * 5.0 + seed) - 0.5) * 0.004) * (1.0 - thick), crush = smoothstep(0.036 + 0.03 * thick, 0.008, d + (n2(dir * 7.0 + seed) - 0.5) * 0.016), haze = smoothstep(R * 0.55, 0.0, d) * step(0.55, piece) * (0.10 + 0.25 * piece) + thick * smoothstep(R * 0.7, 0.0, d) * 0.4 * n2(p * 60.0 + seed);
          if (temper > 0.5) { // Safety glass breaks into crumbs that hang together
            vec2 g = p * 95.0, i = floor(g); float m1 = 9.0, m2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(float(x), float(y)) + i; c += 0.15 + 0.7 * vec2(h2(c + seed), h2(c + seed + 3.3)); float k = length(g - c); if (k < m1) { m2 = m1; m1 = k; piece = h2(c); } else m2 = min(m2, k); }
            float far2 = smoothstep(1.0, 0.35, d / (R * grown + 1e-4) + (n2(p * 9.0 + seed) - 0.5) * 0.7), px = fwidth(g.x), web = 1.0 - smoothstep(0.06, 0.10 + px, m2 - m1); line = max(line, web * far2 * min(1.0, 0.5 / px)); haze = max(haze, far2 * (0.20 + 0.35 * piece)); tilt = (vec2(piece, h1(piece * 7.0)) - 0.5) * far2 * 1.3; shade *= 0.4;
          }
          col = mix(vec3(0.55, 0.64, 0.68), vec3(0.80, 0.88, 0.92), max(line, crush * grain)); cover = max(max(line * 0.95, crush * 0.9), haze); float dark = shade * 0.7 * (1.0 - cover);
          lit += vBase * vec3(0.85, 0.96, 1.0) * (line * 0.55 + crush * (0.25 + 0.5 * grain) + haze * 0.30 * piece); // Broken edges catch light from everywhere col *= cover / max(cover + dark, 1e-3); cover = cover + dark; col = mix(col, vec3(0.004), hole); cover = max(cover, hole); ro = mix(0.08, 0.45, max(line, crush)); lean = tilt * 0.55;
          shine = max(cover, smoothstep(R * grown, R * 0.25, d) * 0.55) * (1.0 - hole); lit = lit * (1.0 - hole) + vTint * 1.5 * ember * smoothstep(0.09, 0.0, d) * (0.35 + line);
          if (panel > 0.5) { float ink = smoothstep(0.10, 0.05, d + (n2(p * 24.0 + seed) - 0.5) * 0.12), row = step(0.93, h1(floor(p.x * 260.0) + seed)) * smoothstep(R, R * 0.4, d); col = mix(col, vec3(0.0), ink); cover = max(cover, ink); lit += vec3(h1(floor(p.x * 260.0)), h1(floor(p.x * 260.0) + 5.0), h1(floor(p.x * 260.0) + 9.0)) * row * (0.35 + 0.65 * step(0.4, fract(age * 7.0 + h1(floor(p.x * 260.0))))) * 0.8; }
          if (shine > 0.0 && cover < 0.004) cover = 0.0;
        }
        float edge = step(vClip.x, p.x) * step(vClip.y, p.y) * step(p.x, vClip.z) * step(p.y, vClip.w) * vInfo.w; if (shine < 0.0) shine = cover; cover *= edge; shine *= edge; lit *= edge;
        tone = col;
      }`)
      .replace('#include <color_fragment>', 'mark(); if (max(cover, shine) < 0.004) discard; diffuseColor.rgb = tone;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = me;')
      .replace('#include <normal_fragment_maps>', `
        { vec2 dx = dFdx(vP), dy = dFdy(vP); float det = dx.x * dy.y - dx.y * dy.x, hx = dFdx(height), hy = dFdy(height); vec2 g = vec2(hx * dy.y - hy * dx.y, hy * dx.x - hx * dy.x) / (abs(det) < 1e-12 ? 1e-12 : det); g = clamp(g, -1.4, 1.4) + lean; normal = normalize(normal - normalize(vAcross) * g.x - normalize(vUp) * g.y); }`)
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4(totalDiffuse * cover + min(totalSpecular, vec3(3.0)) * shine + lit, cover);').replace('#include <fog_fragment>', FOG);
  };
  m.customProgramCacheKey = () => 'marks';
  return m;
}

/**
 * A pool of short-lived shapes drawn in one call. `state` is: life left 1..0, a random seed, and two values
 * whose meaning the shader decides.
 */
class Pool {
  readonly mesh: THREE.Mesh;
  private left: Float32Array;
  private span: Float32Array;
  private at = 0;
  private geo = new THREE.InstancedBufferGeometry();
  private state: THREE.InstancedBufferAttribute;
  private busy = true;

  constructor(private count: number, shape: THREE.BufferGeometry, private vectors: string[], vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
    this.left = new Float32Array(count); this.span = new Float32Array(count).fill(1);
    this.geo.index = shape.index; this.geo.setAttribute('position', shape.attributes.position); this.geo.instanceCount = count;
    for (const n of vectors) this.geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    this.geo.setAttribute('aState', (this.state = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)));
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader }));
    this.mesh.frustumCulled = false;
  }

  add(life: number, z: number, w: number, ...values: P3[]) {
    const i = this.at; this.at = (i + 1) % this.count;
    this.left[i] = this.span[i] = life;
    this.vectors.forEach((n, k) => { const v = values[k], a = this.geo.attributes[n]; a.setXYZ(i, v.x, v.y, v.z); a.needsUpdate = true; });
    this.state.setXYZW(i, 1, Math.random() * 100, z, w); this.busy = true;
  }

  update(dt: number) {
    if (!this.busy) return;
    this.busy = false;
    for (let i = 0; i < this.count; i++) {
      if (this.left[i] > 0) { this.left[i] -= dt; this.busy = true; }
      const k = Math.max(0, this.left[i] / this.span[i]);
      this.state.setX(i, k); if (!k) this.state.setW(i, 0);
    }
    this.state.needsUpdate = true; this.mesh.visible = this.busy;
  }
}

/**
 * A pool whose pieces are written once, when they are thrown, and then move by themselves in the shader.
 * Only what was written since the last frame goes to the graphics card.
 */
class Swarm {
  readonly mesh: THREE.Mesh;
  readonly data: Float32Array;
  private buffer: THREE.InstancedInterleavedBuffer;
  private at = 0;
  private lo = Infinity;
  private hi = -1;
  /** Everything is drawn for a moment when a map starts, so the first shot does not wait for its shaders. */
  private until = 0.2;

  constructor(readonly count: number, readonly width: number, shape: THREE.BufferGeometry, mat: THREE.Material, order: number) {
    const g = new THREE.InstancedBufferGeometry(); g.index = shape.index; g.setAttribute('position', shape.attributes.position); if (shape.attributes.normal) g.setAttribute('normal', shape.attributes.normal); g.instanceCount = count;
    this.data = new Float32Array(count * width * 4); this.buffer = new THREE.InstancedInterleavedBuffer(this.data, width * 4); this.buffer.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < width; i++) g.setAttribute('s' + i, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4));
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }

  /** The next place, as an offset into `data`. `end` is when it will be over. */
  next(end: number): number { const i = this.at; this.at = (i + 1) % this.count; this.until = Math.max(this.until, end); return this.touch(i); }
  touch(i: number): number { this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); return i * this.width * 4; }

  /** Hands over what is new, and hides the pool while nothing in it is alive. */
  flush(now: number) {
    this.mesh.visible = now < this.until;
    if (this.hi < 0) return;
    const w = this.width * 4; this.buffer.addUpdateRange(this.lo * w, (this.hi - this.lo + 1) * w); this.buffer.needsUpdate = true; this.lo = Infinity; this.hi = -1;
  }
}

/** Places for the glass left in window frames. They have their own share, so a long fight does not wipe them out. */
const RIMS = 40;

/** Pools for everything short-lived: flashes, beams, arcs, sparks, dust, splinters, and the marks on walls. */
export class Effects {
  readonly group = new THREE.Group();
  /** Too small to be missed in a puddle. */
  readonly unmirrored: THREE.Object3D[];
  /** Called just before the smoke is drawn, see `SoftEdge.ts`. */
  set beforeSmoke(take: THREE.Mesh['onBeforeRender']) { this.puffs.mesh.onBeforeRender = take; }
  /** How bright it is somewhere, for dust and smoke. The game fills this in from the lamps of the map. */
  lit = (_p: P3, out: THREE.Color) => out.setScalar(0.35);
  private clock = { value: 0 };
  private newest = { value: 0 };
  private streaks: Swarm;
  private puffs: Swarm;
  private chips: Swarm;
  private marks: Swarm;
  private markAt = 0;
  private rimAt = 0;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private square = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private fall = new Float32Array(MAX);
  private base = new Float32Array(MAX * 3);
  private cursor = 0;
  private points: THREE.Points;
  private time = { value: 0 };
  private beams: Pool;
  private glyphs: Pool;
  private flashes: { light: THREE.PointLight; life: number; power: number }[] = [];

  constructor(dot: THREE.Texture) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aSquare', new THREE.BufferAttribute(this.square, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uDot: { value: dot } },
      vertexShader: 'attribute vec4 aColor; attribute float aSize, aSquare; varying vec4 vC; varying float vS; void main() { vC = aColor; vS = aSquare; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(300.0, aSize * 900.0 / max(0.1, -mv.z)); }',
      fragmentShader: 'uniform sampler2D uDot; varying vec4 vC; varying float vS; void main() { vec2 q = abs(gl_PointCoord - 0.5); float m = vS > 0.5 ? step(max(q.x, q.y), 0.3) : texture2D(uDot, gl_PointCoord).a; gl_FragColor = vec4(vC.rgb * vC.a * m, 1.0); }',
    }));
    this.points.frustumCulled = false;
    const strip = new THREE.PlaneGeometry(1, 1, 1, 24).translate(0, 0.5, 0);
    this.beams = new Pool(BEAMS, strip, ['aFrom', 'aTo', 'aTint'], BEAM_VERTEX, BEAM_FRAGMENT, { uTime: this.time });
    this.glyphs = new Pool(GLYPHS, new THREE.PlaneGeometry(1, 1), ['aPos', 'aDir', 'aTint'], GLYPH_VERTEX, GLYPH_FRAGMENT, {});
    const additive = (vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uClock: this.clock }, vertexShader, fragmentShader });
    this.streaks = new Swarm(STREAKS, 4, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), additive(STREAK_VERTEX, STREAK_FRAGMENT), 5);
    this.puffs = new Swarm(PUFFS, 5, new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uClock: this.clock, uNoise: { value: noiseTexture(19, 128) }, ...SOFT }, vertexShader: PUFF_VERTEX, fragmentShader: PUFF_FRAGMENT }), 4);
    this.chips = new Swarm(CHIPS, 5, new THREE.CylinderGeometry(1, 1, 1, 6, 1), chipMaterial(this.clock), 3);
    this.marks = new Swarm(RIMS + MARKS, 6, new THREE.PlaneGeometry(1, 1), markMaterial(this.clock, this.newest), 2);
    this.points.renderOrder = this.beams.mesh.renderOrder = this.glyphs.mesh.renderOrder = 6;
    this.group.add(this.marks.mesh, this.chips.mesh, this.puffs.mesh, this.streaks.mesh, this.points, this.beams.mesh, this.glyphs.mesh);
    this.unmirrored = [this.marks.mesh, this.chips.mesh, this.puffs.mesh, this.streaks.mesh];
    for (let i = 0; i < 3; i++) { const light = new THREE.PointLight(0xffffff, 0, 15, 1.8); this.group.add(light); this.flashes.push({ light, life: 0, power: 0 }); }
  }

  /** A spark: `cool` ones are hot metal, which dims from white to red. `ground` is the height it bounces on. */
  streak(p: P3, vx: number, vy: number, vz: number, c: THREE.Color, size: number, life: number, ground: number, cool = false, gravity = 10) {
    const d = this.streaks.data, now = this.clock.value, i = this.streaks.next(now + life);
    d[i] = p.x; d[i + 1] = p.y; d[i + 2] = p.z; d[i + 3] = now; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life;
    d[i + 8] = c.r; d[i + 9] = c.g; d[i + 10] = c.b; d[i + 11] = size; d[i + 12] = ground; d[i + 13] = gravity; d[i + 14] = Math.random(); d[i + 15] = Number(cool);
  }

  /** A cloud of dust, smoke or powder, growing from `s0` to `s1` metres. `n` is the wall it came from, at `p`. */
  puff(p: P3, vx: number, vy: number, vz: number, c: THREE.Color, cover: number, s0: number, s1: number, life: number, rise = 0.12, n?: P3) {
    const d = this.puffs.data, now = this.clock.value, i = this.puffs.next(now + life), off = n ? 0.05 : 0, x = p.x + (n?.x ?? 0) * off, y = p.y + (n?.y ?? 0) * off, z = p.z + (n?.z ?? 0) * off;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = now; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life;
    d[i + 8] = c.r; d[i + 9] = c.g; d[i + 10] = c.b; d[i + 11] = cover; d[i + 12] = s0; d[i + 13] = s1; d[i + 14] = Math.random(); d[i + 15] = rise;
    d[i + 16] = n?.x ?? 0; d[i + 17] = n?.y ?? 0; d[i + 18] = n?.z ?? 0; d[i + 19] = n ? n.x * p.x + n.y * p.y + n.z * p.z : -9;
  }

  /** A splinter, `sx` by `sz` across and `sy` thick (half sizes for the first two). It starts out lying against a wall that faces `n`. */
  chip(kind: number, p: P3, vx: number, vy: number, vz: number, c: THREE.Color, sx: number, sy: number, sz: number, life: number, ground: number, n: P3 = UP) {
    const d = this.chips.data, now = this.clock.value, i = this.chips.next(now + life);
    d[i] = p.x; d[i + 1] = p.y; d[i + 2] = p.z; d[i + 3] = now; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life;
    d[i + 8] = c.r; d[i + 9] = c.g; d[i + 10] = c.b; d[i + 11] = ground; d[i + 12] = sx; d[i + 13] = sy; d[i + 14] = sz; d[i + 15] = Math.random() * 10;
    d[i + 16] = n.x; d[i + 17] = n.y; d[i + 18] = n.z; d[i + 19] = kind;
  }

  /** Leaves something on a surface for good. Returns its place, for `unmark` and `shift`. */
  mark(m: Mark): number {
    const rim = m.kind === MARK.rim, slot = rim ? this.rimAt++ % RIMS : RIMS + (this.markAt++ % MARKS), d = this.marks.data, i = this.marks.touch(slot), { n } = m;
    const side = SIDE.set(n.x, n.y, n.z), up = m.up ? ALONG.set(m.up.x, m.up.y, m.up.z) : Math.abs(n.y) > 0.9 ? ALONG.set(1, 0, 0) : ALONG.set(0, 1, 0); up.cross(side).normalize(); // Now it points across
    const free = !m.up && !m.clip ? Math.random() * 6.28 : 0; if (free) up.applyAxisAngle(side, free);
    d[i] = m.at.x; d[i + 1] = m.at.y; d[i + 2] = m.at.z; d[i + 3] = this.clock.value; d[i + 4] = up.x; d[i + 5] = up.y; d[i + 6] = up.z; d[i + 7] = m.w; d[i + 8] = n.x; d[i + 9] = n.y; d[i + 10] = n.z; d[i + 11] = m.h ?? m.w;
    d[i + 12] = m.base.r; d[i + 13] = m.base.g; d[i + 14] = m.base.b; d[i + 15] = m.kind + 0.02 + Math.random() * 0.96;
    const c = m.clip; d[i + 16] = c ? c[0] : -9; d[i + 17] = c ? c[1] : -9; d[i + 18] = c ? c[2] : 9; d[i + 19] = c ? c[3] : 9; d[i + 20] = m.tint.r; d[i + 21] = m.tint.g; d[i + 22] = m.tint.b; d[i + 23] = rim ? 1e9 : ++this.newest.value;
    return slot;
  }
  unmark(slot: number) { this.marks.data[this.marks.touch(slot) + 7] = 0; }
  shift(slot: number, x: number, y: number, z: number) { const d = this.marks.data, i = this.marks.touch(slot); d[i] += x; d[i + 1] += y; d[i + 2] += z; }

  particle(p: P3, vx: number, vy: number, vz: number, color: THREE.Color, size: number, life: number, gravity: number, square = false) {
    // Anything big that rises is smoke: a torn cloud, not a round dot. Bright colours stay bright, as fire.
    if (!square && gravity < 0 && size >= 0.15) { const k = Math.max(color.r, color.g, color.b, 1e-3), c = SHADE.copy(color); if (k < 1) { this.lit(p, TONE); c.multiplyScalar(1 / k).multiply(TONE).multiplyScalar(0.7); } this.puff(p, vx, vy, vz, c, Math.min(0.6, 0.2 + k * 0.9), size * 0.5, size * 2, life * 1.4, -gravity * 0.4); return; }
    const i = this.cursor; this.cursor = (i + 1) % MAX;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.base.set([color.r, color.g, color.b], i * 3);
    this.size[i] = size; this.life[i] = this.span[i] = life; this.fall[i] = gravity; this.square[i] = Number(square);
  }

  private glyph(kind: 0 | 1 | 2 | 3, p: P3, color: THREE.Color, size: number, life: number, dir: P3 = { x: 0, y: 0, z: 0 }) {
    this.glyphs.add(life, kind, size, p, dir, { x: color.r, y: color.g, z: color.b });
  }

  /** Electricity between two points. */
  arc(a: P3, b: P3, color: THREE.Color, life = 0.16, wild = 0.07) {
    this.beams.add(life, wild, 0.03, a, b, { x: color.r, y: color.g, z: color.b });
  }

  private shards(p: P3, dir: P3, color: THREE.Color, count: number, speed: number) {
    for (let i = 0; i < count; i++) { const s = speed * (0.3 + Math.random()); this.particle(p, (dir.x + rnd(0.7)) * s, (dir.y + rnd(0.6) + 0.25) * s, (dir.z + rnd(0.7)) * s, color, 0.012 + Math.random() * 0.02, 0.18 + Math.random() * 0.34, 7, true); }
  }

  /** A shower of sparks with nothing else: for hits on things that move. */
  sparks(p: P3, n: P3, kind: string, count = 9, tint = '#ffb45a') {
    const own = SHADE.set(tint).multiplyScalar(3.2), hot = TONE.setRGB(4.4, 3.4, 2.4), metal = kind === 'metal';
    for (let i = 0; i < count; i++) { const s = 1.6 + Math.random() * 5.5, mine = !metal || i % 3 === 0; this.streak(p, (n.x + rnd(0.8)) * s, (n.y + (Math.random() - 0.2) * 1.1) * s, (n.z + rnd(0.8)) * s, mine ? own : hot, 0.006 + Math.random() * 0.006, 0.25 + Math.random() * 0.5, p.y - 30, !mine); }
    this.glint(p, n, tint, 0.34);
  }

  /** The instant of a hit: a small star of light on the surface, over in a twentieth of a second. */
  glint(p: P3, n: P3, tint: string, size: number) { this.glyph(0, { x: p.x + n.x * 0.04, y: p.y + n.y * 0.04, z: p.z + n.z * 0.04 }, SHADE2.set(tint).lerp(WHITE, 0.35), size, 0.07); }

  /** Light running over a barrier that swallowed a shot. */
  ripple(p: P3, n: P3, tint: string) { const c = SHADE2.set(tint), at = { x: p.x + n.x * 0.03, y: p.y + n.y * 0.03, z: p.z + n.z * 0.03 }; this.glyph(1, at, c, 0.9, 0.3, n); this.glyph(2, at, c, 0.6, 0.3); }

  /** Water thrown up from a wet road: a crown of drops, a ring that runs outwards, a breath of spray. `c` is the light on it. */
  splash(p: P3, c: THREE.Color, k: number, ground: number) {
    for (let i = 0, n = Math.ceil(16 * k); i < n; i++) { const a = (i / n) * 6.28 + rnd(0.2), s = 0.5 + Math.random() * 0.8; this.streak(p, Math.cos(a) * s, 1.6 + Math.random() * 1.9, Math.sin(a) * s, c, 0.004 + Math.random() * 0.004, 0.35 + Math.random() * 0.25, ground); }
    this.glyph(1, { x: p.x, y: p.y + 0.015, z: p.z }, SHADE2.copy(c).multiplyScalar(0.10), 0.6 * (0.6 + 0.4 * k), 0.4, UP);
    if (k > 0.5) this.puff(p, 0, 1.6, 0, c, 0.22, 0.05, 0.55, 0.45, -0.2, UP);
  }

  /** The indicator of a car, flashing once. */
  blink(p: P3, tint: string) { this.particle(p, 0, 0, 0, SHADE2.set(tint).multiplyScalar(1.6), 0.5, 0.26, 0); }

  /** One snowflake blown through a broken window. */
  flake(p: P3, vx: number, vy: number, vz: number, c: THREE.Color) { this.streak(p, vx, vy, vz, c, 0.004 + Math.random() * 0.006, 0.8 + Math.random() * 0.8, p.y - 1.4, false, 1.1); }

  /** A shot landing on somebody: their armour lights up in hexagons and current runs over the body. */
  bodyHit(p: P3, back: P3, middle: P3, tint: string, head: boolean, full = true) {
    const c = new THREE.Color(tint), at = { x: p.x + back.x * 0.06, y: p.y + back.y * 0.06, z: p.z + back.z * 0.06 };
    this.glyph(2, at, c, head ? 0.62 : 0.5, 0.26);
    this.shards(p, back, c.clone().multiplyScalar(3), full ? 7 : 3, 3.4);
    // Splinters of the plate and hot metal come back along the way of the shot
    const floor = Math.min(p.y - 0.3, middle.y - 1.05);
    for (let i = 0, k = full ? 4 : 1; i < k; i++) { const v = 1 + Math.random() * 2.6, q = 0.007 + Math.random() * 0.014; this.chip(i % 2 ? SHARD.metal : SHARD.plastic, at, back.x * v + rnd(1.3), 0.6 + Math.random() * 2, back.z * v + rnd(1.3), SHADE.setScalar(0.12 + Math.random() * 0.3), q, q * 0.3, q * 1.5, 1.4 + Math.random(), floor, back); }
    for (let i = 0, k = full ? 5 : 2; i < k; i++) { const v = 2 + Math.random() * 4.5; this.streak(at, back.x * v + rnd(1.8), Math.random() * 3, back.z * v + rnd(1.8), TONE.setRGB(4.2, 3.1, 2), 0.004 + Math.random() * 0.005, 0.2 + Math.random() * 0.35, floor, true); }
    if (!full) return;
    if (head) this.glyph(1, at, new THREE.Color('#ffffff'), 0.75, 0.22);
    for (let i = 0; i < 2; i++) this.arc(at, { x: middle.x + rnd(0.3), y: middle.y + rnd(0.55), z: middle.z + rnd(0.3) }, c, 0.14);
    this.flash({ x: p.x + back.x * 0.7, y: p.y + back.y * 0.7 + 0.2, z: p.z + back.z * 0.7 }, tint, 5);
  }

  /** Somebody goes down: their gear shorts out. */
  shutdown(middle: P3, tint: string) {
    const c = new THREE.Color(tint), ground = { x: middle.x, y: Math.max(0.05, middle.y - 1), z: middle.z };
    this.glyph(1, ground, c, 2.4, 0.5, UP);
    for (let i = 0; i < 5; i++) this.arc({ x: middle.x + rnd(0.25), y: middle.y + 0.6, z: middle.z + rnd(0.25) }, { x: middle.x + rnd(0.6), y: ground.y + Math.random() * 0.5, z: middle.z + rnd(0.6) }, c, 0.18 + Math.random() * 0.26, 0.13);
    for (let i = 0; i < 22; i++) this.particle({ x: middle.x + rnd(0.3), y: middle.y + rnd(0.7), z: middle.z + rnd(0.3) }, rnd(0.5), 0.4 + Math.random() * 1.6, rnd(0.5), c.clone().multiplyScalar(2.4), 0.012 + Math.random() * 0.02, 0.5 + Math.random() * 0.7, -0.6, true);
    // The pack burns out: sparks fall from it and a thin smoke goes up
    for (let i = 0; i < 12; i++) this.streak({ x: middle.x + rnd(0.15), y: middle.y + 0.2, z: middle.z + rnd(0.15) }, rnd(2.4), Math.random() * 2.6, rnd(2.4), TONE.setRGB(4.2, 3.1, 2), 0.005 + Math.random() * 0.006, 0.4 + Math.random() * 0.6, ground.y, true);
    this.lit(middle, SHADE2); SHADE2.multiplyScalar(0.4).addScalar(0.008); for (let i = 0; i < 3; i++) this.puff({ x: middle.x + rnd(0.2), y: middle.y - 0.1, z: middle.z + rnd(0.2) }, rnd(0.5), 0.6 + i * 0.5, rnd(0.5), SHADE2, 0.4, 0.12, 0.55 + i * 0.12, 1 + i * 0.35, 0.5);
    this.flash(middle, tint, 40);
  }

  tracer(a: P3, b: P3, color: string, width = 0.09) {
    if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.5) return;
    const c = new THREE.Color(color);
    this.beams.add(0.24, 0, width, a, b, { x: c.r, y: c.g, z: c.b });
  }

  /** One piece of the trail that hangs behind a bullet seen in slow motion. */
  wake(a: P3, b: P3, tint: string) { const c = SHADE2.set(tint); this.beams.add(0.1, 0, 0.05, a, b, { x: c.r, y: c.g, z: c.b }); }
  /** The line of a marksman who takes aim, drawn anew in every frame, and the glint of the telescope it comes from. `k` is how far it is with aiming, 0 to 1. */
  sightline(a: P3, b: P3, k: number) { const far = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), c = SHADE2.set('#ff2a20').multiplyScalar(0.5 + k * 1.1); this.beams.add(0.05, 0, 0.03 + far * 0.0004, a, b, { x: c.r, y: c.g, z: c.b }); this.particle(a, 0, 0, 0, SHADE2.set('#ffd9d0').multiplyScalar(0.6 + k * 2.4), 0.2 + far * 0.006 * (0.4 + k), 0.05, 0); }
  /** The ring it leaves in the air. */
  shock(p: P3, dir: P3, tint: string) { this.glyph(1, p, SHADE2.set(tint).lerp(WHITE, 0.4).multiplyScalar(0.5), 0.34, 0.06, dir); }

  /** Takes over the dimmest light, so a small hit never cuts off a gun flash. */
  flash(p: P3, color: string, power: number, reach = 15) {
    const f = this.flashes.reduce((a, b) => (b.power * b.life < a.power * a.life ? b : a));
    if (f.power * f.life > power) return;
    f.light.position.set(p.x, p.y, p.z); f.light.color.set(color); f.light.distance = reach; f.power = power; f.life = 1;
  }

  /** `size` is the width of the flash in metres. */
  muzzle(p: P3, d: P3, color: string, size = 0.6, power = 34) {
    const c = new THREE.Color(color), front = { x: p.x + d.x * 0.05, y: p.y + d.y * 0.05, z: p.z + d.z * 0.05 };
    this.glyph(0, front, c, size, 0.075);
    this.glyph(1, front, c, size * 0.42, 0.11, d);
    for (let i = 0; i < 5; i++) { const s = 4 + Math.random() * 8; this.particle(p, d.x * s + rnd(1), d.y * s + rnd(1), d.z * s + rnd(1), c.clone().multiplyScalar(3), 0.008 + Math.random() * 0.01, 0.1, 0, true); }
    this.particle(p, d.x * 0.6, 0.35, d.z * 0.6, c.clone().multiplyScalar(0.05), 0.16, 0.4, -0.5);
    // The light sits ahead of the barrel, so it falls on the street and not all on the gun.
    this.flash({ x: p.x + d.x * 0.9, y: p.y + d.y * 0.9 + 0.1, z: p.z + d.z * 0.9 }, color, power);
  }

  /** A shot landing on something high up in the air. Everything grows with the distance, or it would be thinner than a pixel. */
  farHit(p: P3, n: P3, tint: string, far: number, count: number) {
    const k = Math.max(1, far / 4), own = SHADE.set(tint).multiplyScalar(2.6), hot = TONE.setRGB(4.4, 3.2, 2);
    for (let i = 0; i < count; i++) { const s = 1.5 + Math.random() * 5; this.streak(p, (n.x + rnd(0.9)) * s, (n.y + rnd(0.9)) * s, (n.z + rnd(0.9)) * s, i % 3 ? hot : own, (0.005 + Math.random() * 0.005) * k, 0.4 + Math.random() * 0.6, p.y - 40, i % 3 > 0); }
    this.glint(p, n, tint, Math.min(2.6, 0.32 * k));
  }
  /** Smoke behind something that goes on flying. */
  plume(p: P3, dt: number, far: number) {
    if (Math.random() > dt * 13) return; const c = this.lit(p, TONE).multiplyScalar(0.35).addScalar(0.045);
    this.puff({ x: p.x + rnd(0.3), y: p.y, z: p.z + rnd(0.3) }, rnd(0.5), 0.5, rnd(0.5), c, 0.6, 0.35, 1.5 + far * 0.012, 2, 0.5);
  }

  /** A machine that has been hit and still flies: thin smoke, and now and then a short circuit. Never so much that it hides the target. */
  smoulder(p: P3, dt: number, ground: number) {
    if (Math.random() < dt * 11) { const c = this.lit(p, TONE).multiplyScalar(0.45).addScalar(0.03); this.puff({ x: p.x + rnd(0.06), y: p.y + 0.14, z: p.z + rnd(0.06) }, rnd(0.25), 0.45, rnd(0.25), c, 0.65, 0.12, 0.45, 1.2, 0.4); }
    if (Math.random() < dt * 1.8) {
      this.arc({ x: p.x + rnd(0.12), y: p.y + 0.08, z: p.z + rnd(0.12) }, { x: p.x + rnd(0.34), y: p.y + rnd(0.1), z: p.z + rnd(0.34) }, SHADE2.set('#9fdcff'), 0.12);
      for (let i = 0; i < 4; i++) this.streak({ x: p.x + rnd(0.2), y: p.y, z: p.z + rnd(0.2) }, rnd(1.6), Math.random() * 1.4, rnd(1.6), TONE.setRGB(4.2, 3.1, 2), 0.004 + Math.random() * 0.004, 0.35 + Math.random() * 0.4, ground, true);
    }
  }

  /** A machine blowing up in the air: a white crack, fire that rolls and goes out, its own parts falling, a smear of black smoke. */
  burst(p: P3, ground = p.y - 2.4) {
    const blue = SHADE.set('#58d8ff').clone(), some = (a: number, b: number) => a + Math.random() * (b - a), c = new THREE.Color();
    const soot = this.lit(p, TONE).clone().multiplyScalar(0.28).addScalar(0.01);
    this.flash(p, '#ffc890', 170); this.glint(p, UP, '#ffe2b8', 2.6); this.glyph(1, p, c.set('#ffd9a0').multiplyScalar(0.5), 3.4, 0.2);
    for (let i = 0; i < 6; i++) this.arc(p, { x: p.x + rnd(1.3), y: p.y + rnd(1), z: p.z + rnd(1.3) }, blue, some(0.12, 0.4), 0.16);
    // Smoke first, so that the fire is drawn over it
    for (let i = 0; i < 6; i++) { const a = some(0, 6.283), v = some(1, 6); this.puff(p, Math.cos(a) * v, some(1, 6), Math.sin(a) * v, soot, 0.9, 0.35, some(1.2, 2), some(1.1, 2.1), some(0.4, 0.9)); }
    for (let i = 0; i < 9; i++) { const a = some(0, 6.283), v = some(2, 11); this.puff(p, Math.cos(a) * v, some(-3, 7), Math.sin(a) * v, c.set(i % 3 ? '#ff8226' : '#ffd488').multiplyScalar(some(1.4, 3)), 1, 0.3, some(0.7, 1.35), some(0.18, 0.46), some(0.3, 1.2)); }
    for (let i = 0; i < 34; i++) { const a = some(0, 6.283), v = some(2, 11), cold = i % 4 === 0; this.streak(p, Math.cos(a) * v, some(-3, 7), Math.sin(a) * v, cold ? c.copy(blue).multiplyScalar(3) : c.set(i % 3 ? '#ffb35c' : '#fff0cf').multiplyScalar(3.4), some(0.006, 0.015), some(0.4, 1.3), ground, !cold); }
    for (let i = 0; i < 14; i++) { const a = some(0, 6.283), v = some(1.2, 6), q = some(0.015, 0.06); this.chip(i % 3 ? SHARD.metal : SHARD.plastic, p, Math.cos(a) * v, some(-0.5, 5), Math.sin(a) * v, c.setScalar(some(0.12, 0.5)), q, q * 0.3, q * some(0.5, 1.6), some(2, 4), ground); }
  }

  /** Fire and dust thrown out behind whoever fires the launcher. */
  backblast(p: P3, d: P3) {
    const hot = new THREE.Color('#ffd9a0'), grey = new THREE.Color('#8d94a3');
    this.flash({ x: p.x + d.x * 0.8, y: p.y + 0.2, z: p.z + d.z * 0.8 }, '#ffcf95', 70);
    for (let i = 0; i < 16; i++) { const s = 5 + Math.random() * 9; this.particle(p, d.x * s + rnd(1.6), d.y * s + rnd(1.2), d.z * s + rnd(1.6), hot.clone().multiplyScalar(3), 0.02 + Math.random() * 0.03, 0.16 + Math.random() * 0.2, 0, true); }
    for (let i = 0; i < 12; i++) { const s = 1 + Math.random() * 6; this.particle({ x: p.x + d.x * 0.3, y: p.y, z: p.z + d.z * 0.3 }, d.x * s + rnd(0.9), 0.1 + Math.random() * 0.5, d.z * s + rnd(0.9), grey.clone().multiplyScalar(0.3), 0.5 + Math.random() * 0.4, 0.9 + Math.random() * 0.8, -0.3); }
  }
  /** One breath of the motor of a round in flight. */
  wash(p: P3, d: P3) {
    const back = { x: p.x - d.x * 0.6, y: p.y - d.y * 0.6, z: p.z - d.z * 0.6 };
    this.particle(back, -d.x * 3 + rnd(0.5), rnd(0.5), -d.z * 3 + rnd(0.5), new THREE.Color('#ffb060').multiplyScalar(4), 0.05 + Math.random() * 0.05, 0.12, 0);
    this.particle(back, -d.x * 1.2 + rnd(0.3), 0.1, -d.z * 1.2 + rnd(0.3), new THREE.Color('#aeb6c6').multiplyScalar(0.34), 0.22 + Math.random() * 0.14, 0.8 + Math.random() * 0.6, -0.2);
  }
  /** The heavy round landing: a white crack, a ball of fire, a wall of dust along the ground and a column of smoke above it. */
  fireball(p: P3, ground: number) {
    if (p.y - ground < 1.6) for (const w of [2.6, 1.5]) this.mark({ kind: MARK.scorch, at: { x: p.x, y: ground + 0.01, z: p.z }, n: UP, w, base: new THREE.Color(0x3a3b40), tint: new THREE.Color('#ff8a3a') });
    const low = { x: p.x, y: ground + 0.5, z: p.z }, mid = { x: p.x, y: Math.max(p.y, ground + 1), z: p.z }, white = new THREE.Color('#fff1d8'), some = (a: number, b: number) => a + Math.random() * (b - a), c = new THREE.Color();
    this.flash({ x: p.x, y: mid.y + 1.8, z: p.z }, '#ffb873', 1500, 34);
    this.particle(mid, 0, 0, 0, white.clone().multiplyScalar(8), 4.4, 0.09, 0); this.particle(mid, 0, 1, 0, c.set('#ff9a45').multiplyScalar(4), 3, 0.22, 0); this.glyph(1, { ...low, y: ground + 0.12 }, white, 20, 0.34, UP);
    const tone = this.lit(low, TONE).clone(), dust = tone.clone().multiply(c.set(0.86, 0.84, 0.82)), soot = tone.clone().multiplyScalar(0.3).addScalar(0.012);
    // Smoke first, so that the fire is drawn over it. A puff brakes hard: it ends up at about a fifth of its speed, in metres
    for (let k = 0; k < 18; k++) { const a = some(0, 6.283), r = some(0, 1.6); this.puff({ x: p.x + Math.cos(a) * r, y: mid.y + k * 0.42, z: p.z + Math.sin(a) * r }, Math.cos(a) * 3, some(3, 11), Math.sin(a) * 3, soot, 1, 1.8, some(5, 8), some(3.6, 7), some(0.8, 1.7)); }
    for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283 + rnd(0.3), v = some(16, 42); this.puff(low, Math.cos(a) * v, some(0.5, 4), Math.sin(a) * v, dust, some(0.7, 1), 1.4, some(3.8, 6.2), some(2, 3.8), 0.25); }
    for (let k = 0; k < 9; k++) { const a = some(0, 6.283), v = some(4, 16); this.puff(mid, Math.cos(a) * v, some(4, 20), Math.sin(a) * v, c.set('#ff7a26').multiplyScalar(some(0.6, 1.1)), 1, 1.5, some(3.8, 5.6), some(0.65, 1.15), some(1, 2.6)); }
    for (let k = 0; k < 13; k++) { const a = some(0, 6.283), v = some(2, 18); this.puff(mid, Math.cos(a) * v, some(1, 15), Math.sin(a) * v, c.set(k % 3 ? '#ff8a2c' : '#ffd488').multiplyScalar(some(2.2, 4)), 1, 1.2, some(2.8, 4.8), some(0.35, 0.7), some(0.6, 2.2)); }
    for (let k = 0; k < 70; k++) { const a = some(0, 6.283), v = some(5, 19); this.streak(mid, Math.cos(a) * v, some(2, 14), Math.sin(a) * v, c.set(k % 3 ? '#ffb35c' : '#fff0cf').multiplyScalar(3.4), some(0.012, 0.03), some(0.7, 1.9), ground, true); }
    for (let k = 0; k < 44; k++) { const a = some(0, 6.283), v = some(3, 13), q = some(0.02, 0.09); this.chip(SHARD.grit, low, Math.cos(a) * v, some(4, 12), Math.sin(a) * v, c.setScalar(some(0.2, 0.42)), q, q * 0.6, q * some(0.6, 1.3), some(2.5, 5), ground); }
  }

  /** A boost pad throwing somebody upwards. It happens under the player, so most of it goes outwards. */
  launch(p: P3, tint: string) {
    const c = new THREE.Color(tint), low = { x: p.x, y: p.y + 0.12, z: p.z };
    this.glyph(1, low, c, 5.5, 0.5, UP); this.glyph(1, low, c, 3, 0.32, UP);
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28; this.arc(low, { x: p.x + Math.cos(a) * 1.5, y: p.y + 0.1 + Math.random() * 0.5, z: p.z + Math.sin(a) * 1.5 }, c, 0.14 + Math.random() * 0.2, 0.12); }
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, s = 1.5 + Math.random() * 4; this.particle(low, Math.cos(a) * s, 0.6 + Math.random() * 3.4, Math.sin(a) * s, c.clone().multiplyScalar(2.6), 0.014 + Math.random() * 0.024, 0.4 + Math.random() * 0.5, 5, true); }
    this.flash({ x: p.x, y: p.y + 0.8, z: p.z }, tint, 60);
  }

  /** Light left behind in the air by somebody flying from a pad. */
  trail(p: P3, tint: string) { const c = new THREE.Color(tint).multiplyScalar(1.6); for (const s of [-0.16, 0.16]) this.particle({ x: p.x + s, y: p.y + 0.05, z: p.z + rnd(0.08) }, rnd(0.2), 0.1, rnd(0.2), c, 0.035, 0.55, 0.6); }

  update(dt: number) {
    this.time.value = (this.time.value + dt) % 100;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3, a = Math.max(0, this.life[i] / this.span[i]);
      this.vel[k + 1] -= this.fall[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] = Math.max(0.02, this.pos[k + 1] + this.vel[k + 1] * dt); this.pos[k + 2] += this.vel[k + 2] * dt;
      this.col.set([this.base[k], this.base[k + 1], this.base[k + 2], a * a], i * 4);
    }
    for (const n of ['position', 'aColor', 'aSize', 'aSquare']) this.points.geometry.attributes[n].needsUpdate = true;
    this.beams.update(dt); this.glyphs.update(dt);
    this.clock.value += dt; for (const w of [this.streaks, this.puffs, this.chips]) w.flush(this.clock.value); this.marks.flush(0.1); if (this.markAt + this.rimAt) this.marks.mesh.visible = true; else this.marks.mesh.visible = this.clock.value < 0.2;
    for (const f of this.flashes) { f.life = Math.max(0, f.life - dt * 12); f.light.intensity = f.power * f.life * f.life; }
  }
}
