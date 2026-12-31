import * as THREE from 'three';
import type { Surf } from './sculpt';

/**
 * Wood and woven cloth, worked out per pixel for the one material of all models.
 *
 * Wood is cut from a trunk: its figure is the year rings, met at a flat angle. So the lines on a board are contour lines of a
 * slow field that is stretched along the grain: long arches on the face, short curves on the end. Every part knows which way
 * its grain runs, what tree it is, how it was finished, and a number of its own, so no two boards look alike. All of that is
 * packed into the second number of `surf`, which wood does not need for anything else.
 */

/** 1 as drawn, 0 as it was before. Shared by every model, for comparing. */
export const WOOD = { value: 1 };

/** `pine`: pale and dark bands, knots, saw marks. `grey`: years in the weather, cracked and silvery. `oak`: open pores. `walnut`: dark flowing veins. `mahogany`: quiet red ribbons. `painted`: brushed on, worn off at the edges. */
export const KINDS = ['pine', 'grey', 'oak', 'walnut', 'mahogany', 'painted'] as const;
export type Kind = (typeof KINDS)[number];
/** From sawn to mirror-smooth. */
export const FINISHES = ['raw', 'oil', 'varnish'] as const;
export type Finish = (typeof FINISHES)[number];
export const WOODEN = 0.85, WOVEN = 0.835;

/** A wooden surface for `Sculpt`. The colour of the part is the shade of the wood, or of the paint. */
export const timber = (kind: Kind, finish: Finish = 'raw', shine = [0.5, 0.75, 1.1][FINISHES.indexOf(finish)]): Surf => [WOODEN, KINDS.indexOf(kind) + 8 * FINISHES.indexOf(finish), 0, shine];

/** The woods of this world. `SURF.wood` is sawn pine, for crates and rough boards. */
export const OLD_WOOD = timber('grey'), PAINTED = timber('painted'), OAK = timber('oak', 'varnish'), OILED_OAK = timber('oak', 'oil'), WALNUT = timber('walnut', 'varnish'), OILED_WALNUT = timber('walnut', 'oil'), MAHOGANY = timber('mahogany', 'varnish'), OILED_RED = timber('mahogany', 'oil'), PLANED = timber('pine', 'oil');

/** Soft woven cotton. `plain` is linen; the others have a pattern woven in, a shade lighter than the cloth. */
export const WEAVES = ['plain', 'herringbone', 'diamond', 'stripe', 'wool'] as const;
export const woven = (weave: (typeof WEAVES)[number] = 'plain', shine = 0.5): Surf => [WOVEN, WEAVES.indexOf(weave), 0, shine];

const STEPS = 62, SEEDS = 32, clampStep = (v: number) => Math.min(STEPS, Math.max(0, Math.round((v * 0.5 + 0.5) * STEPS)));
/** Kind, finish, own number and the way of the grain as one whole number. It stays below 2^22, so a float keeps it exactly. */
export function pack(spec: number, seed: number, d: THREE.Vector3): number {
  const l = Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) || 1; let u = d.x / l, v = d.y / l;
  if (d.z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = b; }
  return (spec % 32) + 32 * (seed % SEEDS) + 1024 * clampStep(u) + 65536 * clampStep(v);
}
export function unpack(q: number, d = new THREE.Vector3()): { spec: number; seed: number; d: THREE.Vector3 } {
  const v = Math.floor(q / 65536); q -= v * 65536; const u = Math.floor(q / 1024); q -= u * 1024; const seed = Math.floor(q / 32);
  let x = (u / STEPS) * 2 - 1, y = (v / STEPS) * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; }
  return { spec: q - seed * 32, seed, d: d.set(x, y, z).normalize() };
}

export type Grain = 'x' | 'y' | 'z';
const size = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3();
/** The way the grain runs in a part that has not been put in its place yet: along its longest side, as wood is cut. */
export function grainOf(g: THREE.BufferGeometry): Grain { g.computeBoundingBox(); g.boundingBox!.getSize(size); return size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z'; }
/** The packed number for a part: `turns` are what will be, or was, done to it. The own number comes from where it ends up. */
export function packed(spec: number, grain: Grain, g: THREE.BufferGeometry, turns: (THREE.Matrix4 | null)[]): number {
  dir.set(grain === 'x' ? 1 : 0, grain === 'y' ? 1 : 0, grain === 'z' ? 1 : 0); for (const m of turns) if (m) dir.transformDirection(m);
  g.computeBoundingBox(); g.boundingBox!.getCenter(mid); const h = Math.sin(mid.x * 12.9898 + mid.y * 78.233 + mid.z * 37.719) * 43758.5453;
  return pack(spec, Math.floor((h - Math.floor(h)) * SEEDS), dir);
}
/** Turns a finished shape and the grain of every wooden part in it. Use it instead of `applyMatrix4` on what comes out of `Sculpt`. */
export function turned(g: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  g.applyMatrix4(m); const s = g.attributes.surf?.array as Float32Array | undefined; if (!s) return g;
  let was = -1, now = 0;
  for (let i = 0; i < s.length; i += 4) if (Math.abs(s[i] - WOODEN) < 0.004) { if (s[i + 1] !== was) { was = s[i + 1]; const q = unpack(was, dir); now = pack(q.spec, q.seed, q.d.transformDirection(m)); } s[i + 1] = now; }
  return g;
}

/** Unpacks the number once per point; the values are the same over a whole part, so nothing is lost on the way to the pixel. */
export const GRAIN_VERTEX = `
  vGrain = vec4(0.0, 1.0, 0.0, 0.0);
  if (abs(surf.x - ${WOODEN}) < 0.004) {
    float q = surf.y, gv = floor(q / 65536.0); q -= gv * 65536.0; float gu = floor(q / 1024.0); q -= gu * 1024.0;
    vec2 o = vec2(gu, gv) / ${STEPS}.0 * 2.0 - 1.0; vec3 d = vec3(o, 1.0 - abs(o.x) - abs(o.y));
    if (d.z < 0.0) d.xy = (1.0 - abs(d.yx)) * vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
    vGrain = vec4(normalize(d), q); vSurf.y = 0.0;
  } else if (abs(surf.x - ${WOVEN}) < 0.004) { vGrain.w = surf.y; vSurf.y = 0.0; }`;

/**
 * Changes `diffuseColor`, and sets `skinBump` (a height in metres), `skinRough` and `polish`. Needs `far`, `close`, `touch`,
 * `edge` and `flat2`. Lines are drawn only while a pixel is finer than they are, and pass into their own average beyond that.
 */
export const figure = (lite: boolean) => `
  float skinBump = 0.0, skinRough = vSurf.x, polish = 0.0, dot1 = length(fwidth(vViewPosition));
  if (timber > 0.5 && uWood > 0.5) {
    float w = floor(vGrain.w + 0.5), seed = floor(w / 32.0), finish = floor(mod(w, 32.0) / 8.0), kind = mod(w, 8.0);
    vec3 d = normalize(vGrain.xyz), u = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), v = cross(d, u);
    float L = dot(vObj, d) + seed * 3.7, pine = 1.0 - step(0.5, kind), grey = step(0.5, kind) - step(1.5, kind), oak = step(1.5, kind) - step(2.5, kind), nut = step(2.5, kind) - step(3.5, kind), red = step(3.5, kind) - step(4.5, kind), coat = step(4.5, kind);
    vec2 q = vec2(dot(vObj, u), dot(vObj, v)) + seed * vec2(1.7, 2.9); float end = smoothstep(0.75, 0.95, abs(dot(normalize(vObjN), d)));
    polish = finish * 0.5; float raw = 1.0 - polish;
    float wide = 5.0 - 1.6 * nut - 1.8 * red, rings = 30.0 + 8.0 * oak + 22.0 * nut - 8.0 * red, wander = mix(0.5 - 0.22 * nut - 0.1 * red, wide, end);
    // Knots: the rings part and flow round them
    float knot = 0.0, push = 0.0;
    ${lite ? '' : `if ((pine + grey) * (1.0 - end) > 0.5 && close > 0.0) {
      float t = abs(dot(vObjN, u)) > abs(dot(vObjN, v)) ? q.y : q.x; vec2 k = vec2(t * 7.0, L * 1.25), id = floor(k); float h = mHash(vec3(id, seed + 1.0));
      if (h > 0.66) { vec2 c = (k - id - 0.5 - (vec2(fract(h * 37.0), fract(h * 91.0)) - 0.5) * 0.5) / vec2(7.0, 1.25); float r = 0.006 + 0.010 * fract(h * 53.0), e = length(c * vec2(1.0, 0.72)) / r; knot = 1.0 - smoothstep(0.75, 1.1, e); push = 0.22 * exp(-e * e * 0.14); }
    }`}
    vec3 slow = vec3(q * wide, L * wander);
    float field = mNoise(slow) * 0.72 + mNoise(slow * vec3(2.3, 2.3, 2.7) + 5.0) * 0.28 + push, lines = field * rings, ring = fract(lines);
    float late = mix(0.36, smoothstep(0.3, 0.9, ring) * (1.0 - smoothstep(0.92, 1.0, ring)), 1.0 - smoothstep(0.22, 0.6, dot1 * rings * wide * 0.62));
    // Broad bands seen across a room, and fibres seen in the hand
    float band = mNoise(vec3(q * 34.0, L * 0.8)) * 0.6 + mNoise(vec3(q * 9.0, L * 0.5) + 3.0) * 0.4;
    float thread = close > 0.0 ? mix(0.5, mNoise(vec3(q * 330.0, L * mix(5.0, 330.0, end))), 1.0 - smoothstep(0.3, 0.9, dot1 * 260.0)) : 0.5;
    float pore = 0.0; ${lite ? '' : 'if (oak + nut + red > 0.5 && touch > 0.0) pore = smoothstep(0.68, 0.8, mNoise(vec3(q * 520.0, L * mix(26.0, 520.0, end)))) * (1.0 - smoothstep(0.35, 0.9, dot1 * 420.0)) * touch * (0.55 + 0.45 * late) * (1.0 - end);'}
    float split = 0.0; if (grey > 0.5 && close > 0.0) split = smoothstep(0.735, 0.80, mNoise(vec3(q * 85.0, L * 2.1)) * 0.72 + mNoise(vec3(q * 210.0, L * 5.0)) * 0.28) * (1.0 - end) * close;
    vec3 base = diffuseColor.rgb * (0.93 + 0.14 * fract(seed * 0.618)); float shade = dot(base, vec3(0.3, 0.55, 0.15));
    // Dark rings are redder than the pale wood between them, never just blacker
    vec3 deep = base * mix(vec3(0.50, 0.38, 0.28), vec3(0.34, 0.27, 0.23), nut), pale = base * vec3(1.34, 1.26, 1.14);
    float k = clamp(late * (0.58 * pine + 0.5 * grey + 0.62 * oak + 0.5 * nut + 0.34 * red) + (band - 0.5) * (0.55 + 0.9 * red + 0.5 * nut) + (thread - 0.5) * 0.4, 0.0, 1.0);
    vec3 bare = mix(pale, deep, k); bare *= 1.0 - 0.55 * pore; bare = mix(bare, base * vec3(0.30, 0.19, 0.13), knot * 0.8);
    bare = mix(bare, mix(vec3(shade), vec3(shade) * vec3(0.95, 1.0, 1.06), 0.7) * (0.72 + 0.75 * (1.0 - k)), grey * 0.62); bare *= 1.0 - 0.78 * split; bare *= 1.0 - 0.3 * end;
    skinBump = ((late * 0.00034 + thread * 0.00030) * raw - pore * 0.00022 * (1.0 - polish * 0.6) - split * 0.0016 - knot * 0.0002 * raw) * close;
    // Marks of the saw, square to the grain
    if (pine * raw > 0.5 && touch > 0.0) skinBump += sin(L * 700.0 + mNoise(vec3(q * 20.0, L * 3.0)) * 9.0) * 0.00006 * touch * smoothstep(0.45, 0.7, mNoise(vec3(q * 3.0, L * 1.7) + 9.0)) * (1.0 - smoothstep(0.3, 0.8, dot1 * 220.0));
    skinRough = mix(mix(0.86, 0.6, clamp(polish * 2.0, 0.0, 1.0)), 0.3, clamp(polish * 2.0 - 1.0, 0.0, 1.0)) + (0.5 - late) * 0.1 + pore * 0.2 + split * 0.1;
    if (coat > 0.5) {
      // Paint: strokes of the brush, wood grain pushing through, and gone where hands, boots and weather got at it
      float stroke = mNoise(vec3(q * 150.0, L * 2.4)) * (1.0 - smoothstep(0.3, 0.9, dot1 * 120.0)) + 0.5 * smoothstep(0.3, 0.9, dot1 * 120.0);
      float worn = mNoise(vec3(q * 11.0, L * 1.3)) * 0.5 + mNoise(vec3(q * 48.0, L * 5.5)) * 0.35 + (late - 0.36) * 0.08 + band * 0.12 + edge * 0.24, gone = smoothstep(0.70, 0.72, worn), rim = smoothstep(0.64, 0.70, worn) * (1.0 - gone);
      vec3 film = base * (0.86 + 0.28 * stroke) * (0.88 + 0.24 * band) * (1.0 - 0.12 * late), under = mix(vec3(0.165, 0.128, 0.094), vec3(0.070, 0.052, 0.038), k) * (0.75 + 0.5 * thread);
      diffuseColor.rgb = mix(film * (1.0 + 0.35 * rim), under, gone * 0.9);
      skinBump = (stroke * 0.00022 + late * 0.0002 - gone * (0.00055 - thread * 0.0003)) * close; skinRough = mix(0.56 + 0.12 * stroke, 0.88, gone);
    } else diffuseColor.rgb = bare;
    // Handled edges: rubbed pale and smooth
    diffuseColor.rgb *= 1.0 + edge * 0.3 * (1.0 - coat) * raw;
  } else if (woven > 0.5 && uWood > 0.5) {
    float kind = floor(vGrain.w + 0.5), wool = step(3.5, kind), pitch = mix(560.0, 300.0, wool); vec2 t = flat2, yarn = t * pitch, id = floor(yarn), in1 = fract(yarn) - 0.5;
    float see = 1.0 - smoothstep(0.35, 0.9, dot1 * pitch), room = 1.0 - smoothstep(0.3, 0.75, dot1 * 62.0), pattern = 0.5, over = mod(id.x + id.y, 2.0);
    if (kind > 0.5 && kind < 1.5) { float zig = abs(fract(t.x * 17.0) - 0.5) * 2.0; pattern = mix(0.5, smoothstep(0.40, 0.52, abs(fract(t.y * 52.0 + zig * 1.55) - 0.5) * 2.0), room); over = mod(id.x * (fract(t.x * 17.0) < 0.5 ? 1.0 : -1.0) + id.y, 4.0) < 2.0 ? 1.0 : 0.0; }
    else if (kind > 1.5 && kind < 2.5) { vec2 m = abs(fract(t * vec2(21.0, 17.0)) - 0.5); float s = m.x + m.y; pattern = mix(0.36, max(1.0 - smoothstep(0.035, 0.075, abs(s - 0.5)), 1.0 - smoothstep(0.09, 0.14, s)), room); }
    else if (kind > 2.5 && kind < 3.5) { float s = fract(t.x * 13.0); pattern = mix(0.4, max(1.0 - smoothstep(0.13, 0.16, abs(s - 0.5)), 1.0 - smoothstep(0.02, 0.04, abs(s - 0.06))), room); }
    float warp = mHash(vec3(id.x, 3.0, 1.0)), weft = mHash(vec3(id.y, 7.0, 2.0)), spun = mix(weft, warp, over);
    float round1 = 1.0 - 2.0 * (over > 0.5 ? in1.x * in1.x : in1.y * in1.y) - 0.7 * (over > 0.5 ? in1.y * in1.y : in1.x * in1.x);
    float soft = mNoise(vObj * 19.0) * 0.6 + mNoise(vObj * 47.0) * 0.4, fuzz = touch > 0.0 ? mNoise(vObj * 1500.0) : 0.5;
    diffuseColor.rgb *= (0.80 + 0.62 * pattern * (kind > 0.5 && kind < 3.5 ? 1.0 : 0.5)) * mix(1.0, (0.62 + 0.46 * round1) * (0.84 + 0.36 * spun), see) * (0.88 + 0.24 * soft) * (0.9 + 0.2 * fuzz);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.006, edge * 0.5);
    skinBump = (round1 * mix(0.00042, 0.0008, wool) * see + pattern * 0.0003 * room * step(0.5, kind) + mNoise(vObj * 26.0) * 0.0011 + fuzz * 0.00012 * touch) * close; skinRough = 0.94;
  }`;
