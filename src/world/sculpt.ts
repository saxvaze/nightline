import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Batcher } from './Batcher';
import { BRUSH, BRUSHED, FIND_BRUSH, bent, stretched } from './brushed';
import { DETAIL, joinOf, simplify } from './detail';
import { GRAIN_VERTEX, WOOD, WOODEN, figure, grainOf, packed, type Grain } from './timber';

/** How a surface reacts to light: roughness, metalness, own light (0 or 1), strength of reflections. */
export type Surf = readonly [rough: number, metal: number, glow: number, shine: number];
export const SURF = {
  paint: [0.27, 0.4, 0, 1.7], armour: [0.34, 0.25, 0, 1.5], satin: [0.5, 0.4, 0, 1.1], metal: [0.38, 0.85, 0, 1.6], chrome: [0.12, 1, 0, 2.6],
  glass: [0.05, 0.75, 0, 2.8], rubber: [0.82, 0, 0, 0.6], cloth: [0.95, 0, 0, 0.5], leather: [0.55, 0, 0, 1], skin: [0.58, 0, 0, 0.7],
  concrete: [0.93, 0, 0, 0.5],
  /** Sawn pine. `timber()` gives the other kinds and finishes; for wood the second number says which. */
  wood: [0.85, 0, 0, 0.5],
  /** Soft cotton. `woven()` gives the patterns, in the second number. */
  woven: [0.835, 0, 0, 0.5], glow: [1, 0, 1, 0],
  /** Oiled gun steel: fine brushing, and bright bare metal wherever an edge is rounded. */
  steel: [0.3, 0.9, 0, 1.5],
  /** Machined aluminium, brushed along the part. */
  alu: [0.42, 0.9, 0, 1.3],
  /** Moulded, slightly stippled plastic: grips, stocks, holsters, dashboards. */
  polymer: [0.68, 0, 0, 0.8],
  /** Woven carbon under a clear coat. */
  carbon: [0.22, 0.15, 0, 1.5],
  /** Ripstop: thin technical cloth with a grid of thicker threads. */
  ripstop: [0.9, 0, 0, 0.6],
  /** Ribbed straps and belts. */
  webbing: [0.97, 0, 0, 0.5],
  /** Seats: catches light at grazing angles. */
  velvet: [0.88, 0, 0, 0.6],
  /** Tyres and hoses. */
  tyre: [0.8, 0, 0, 0.7],
  snow: [0.76, 0, 0, 0.5], ice: [0.09, 0, 0, 2.2], rock: [0.91, 0, 0, 0.5], bark: [0.87, 0, 0, 0.4],
  /** A lamp behind moulded glass: half its own light, half what falls on it. */
  lens: [0.16, 0, 0.5, 2.4],
  /** Old paint on steel left outside for years. The second number is how far the rust has got, 0 to 1; frost settles on what faces up. */
  wreck: [0.64, 0.5, 0, 0.8],
  /** Concrete poured between boards and left in the rain: board marks, streaks, a damp foot. */
  poured: [0.73, 0, 0, 0.5],
  /** Glazed insulators. */
  porcelain: [0.2, 0, 0, 2],
  /** Eyeballs: wet, but the rain leaves no beads on them. */
  eye: [0.18, 0, 0, 0.8],
  /** Skin seen from close by: fine pores instead of the lumps of `skin`. */
  face: [0.61, 0, 0, 0.75],
} satisfies Record<string, Surf>;

/** What the weather and the place do to every model: `wet` 0 to 1 for rain on it, `rim` for the light of the sky on its outline, `frost` 0 where it never freezes (1 when left out). */
export interface Climate { wet: number; rim: THREE.ColorRepresentation; frost?: number }

/**
 * One material for every detailed model. The surface type is stored per vertex, so a whole car or a
 * whole arm is a single draw call no matter how many different surfaces it has.
 * Weave, grain, chips and raindrops are worked out per pixel, and only up close.
 */
export function modelMaterial(climate: Climate = { wet: 0, rim: 0x000000 }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }); mat.userData.dull = true;
  const uniforms = { uWet: { value: climate.wet }, uRim: { value: new THREE.Color(climate.rim) }, uFrost: { value: climate.frost ?? 1 }, uBrush: BRUSH, uWood: WOOD };
  const wide = DETAIL.lite ? null : stretched(THREE.ShaderChunk.lights_physical_pars_fragment), tilt = DETAIL.lite ? null : bent(THREE.ShaderChunk.lights_fragment_maps), brushed = !!wide && !!tilt; // Phones do without
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 surf; varying vec4 vSurf, vGrain; varying vec3 vObj, vObjN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSurf = surf; vObj = position; vObjN = normal;${GRAIN_VERTEX}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vSurf, vGrain; varying vec3 vObj, vObjN; uniform float uWet, uFrost, uWood; uniform vec3 uRim; ${brushed ? BRUSHED : ''}
        float mHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float mNoise(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); i += 400.0;
          return mix(mix(mix(mHash(i), mHash(i + vec3(1, 0, 0)), f.x), mix(mHash(i + vec3(0, 1, 0)), mHash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(mHash(i + vec3(0, 0, 1)), mHash(i + vec3(1, 0, 1)), f.x), mix(mHash(i + vec3(0, 1, 1)), mHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        float is(float kind) { return 1.0 - step(0.006, abs(vSurf.x - kind)); }
        // One layer of raindrops on a surface, as a height. Cells of 1/size metres.
        float drops(vec2 q, float size, float dry, out float covered) {
          q *= size; vec2 cell = floor(q); float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
          vec2 c = fract(q) - 0.5 - (vec2(h, fract(h * 17.3)) - 0.5) * 0.5; float r = 0.10 + 0.24 * fract(h * 7.7);
          float d = length(c) / r; covered = step(dry, fract(h * 31.7)) * (1.0 - smoothstep(0.75, 1.0, d));
          return covered * sqrt(max(0.0, 1.0 - d * d)) * r / size;
        }`)
      // Wear: big soft stains everywhere, fine grain only on rough surfaces and only up close.
      .replace('#include <color_fragment>', `#include <color_fragment>
        float far = length(vViewPosition), close = 1.0 - smoothstep(4.0, 11.0, far), touch = 1.0 - smoothstep(1.2, 4.5, far);
        float stain = mNoise(vObj * 4.3) * 0.65 + mNoise(vObj * 11.0) * 0.35;
        float fine = close > 0.0 ? mNoise(vObj * 95.0) - 0.5 : 0.0;
        float rough = smoothstep(0.3, 0.9, vSurf.x), cloth = is(0.95), stone = is(0.93), timber = is(0.85), plate = is(0.34), skinny = is(0.58) + is(0.55);
        float paint = is(0.27), steel = is(0.3), alu = is(0.42), poly = is(0.68), carbon = is(0.22), rip = is(0.9), web = is(0.97), velvet = is(0.88), woven = is(0.835), snowy = is(0.76), icy = is(0.09), rocky = is(0.91), barky = is(0.87), tyre = is(0.8), wreck = is(0.64), poured = is(0.73), satin = is(0.5);
        vec3 face = abs(vObjN); vec2 flat2 = face.y > max(face.x, face.z) ? vObj.xz : face.x > face.z ? vObj.zy : vObj.xy;
        // How sharply the surface turns, in 1/metres. Rounded edges are where metal wears bright and paint goes first.
        float turn = length(fwidth(vNormal)) / max(length(fwidth(vViewPosition)), 1e-5), edge = smoothstep(50.0, 220.0, turn) * touch;
        if (edge > 0.01) edge *= smoothstep(0.25, 0.6, mNoise(vObj * 31.0) * 0.6 + mNoise(vObj * 90.0) * 0.4);
        ${figure(DETAIL.lite)}
        if (uWood > 0.5 && timber + woven > 0.5) { fine = 0.0; rough = mix(1.0, 0.25, polish) * (timber > 0.5 ? 0.45 : 0.3); }
        vec3 ownLight = diffuseColor.rgb * vSurf.z;
        // Rust: patches that join up, runs down steep sides, the edges first. Kept in world size, so big plates are not one flat colour.
        float rust = 0.0, frost = 0.0, steepness = 1.0 - abs(vObjN.y);
        if (wreck > 0.5) {
          float big = mNoise(vObj * 1.3 + 9.0) * 0.5 + mNoise(vObj * 4.7) * 0.32 + mNoise(vObj * 15.0) * 0.18, run = mNoise(vObj * vec3(17.0, 0.9, 17.0)) * steepness;
          rust = smoothstep(0.0, 0.1, big + run * 0.16 + edge * 0.2 + (fine * 0.12) - 0.80 + vSurf.y * 0.52);
          frost = uFrost * smoothstep(0.35, 0.95, vObjN.y) * smoothstep(0.34, 0.6, mNoise(vObj * 2.6 + 4.0) * 0.6 + mNoise(vObj * 13.0) * 0.4);
        }
        // Painted sheet: scratches both ways, dirt that ran down it, dust on what faces up
        float scuff = 0.0, grime = 0.0;
        if (satin + plate > 0.5 && far < 16.0) {
          grime = smoothstep(0.46, 0.82, mNoise(vObj * vec3(8.0, 0.55, 8.0)) * 0.62 + mNoise(vObj * vec3(27.0, 1.3, 27.0)) * 0.38) * steepness * (1.0 - smoothstep(9.0, 16.0, far));
          if (touch > 0.0) scuff = smoothstep(0.80, 0.84, max(mNoise(vec3(flat2.x * 9.0 + flat2.y * 3.0, flat2.y * 210.0 - flat2.x * 60.0, 1.0)), mNoise(vec3(flat2.y * 7.0, flat2.x * 260.0 + flat2.y * 90.0, 5.0)))) * smoothstep(0.42, 0.62, mNoise(vObj * 3.7 + 2.0)) * touch;
        }
        // Small height map of the surface itself: folds and weave, pores, wood grain, hammered metal.
        float bump = skinBump;
        if (close > 0.0 && vSurf.z < 0.5) {
          if (cloth > 0.5) bump = (mNoise(vObj * vec3(70.0, 46.0, 70.0)) * 0.0016 + (sin(vObj.x * 1150.0) + sin(vObj.y * 1150.0) + sin(vObj.z * 1150.0)) * 0.00006 * touch) * close;
          else if (stone > 0.5) bump = (fine * 0.0024 + mNoise(vObj * 26.0) * 0.003 - 0.004 * smoothstep(0.72, 0.8, mNoise(vObj * 41.0))) * close;
          else if (timber > 0.5) bump = uWood > 0.5 ? skinBump : mNoise(vObj * vec3(9.0, 120.0, 40.0)) * 0.0022 * close;
          else if (skinny > 0.5) bump = mNoise(vObj * 210.0) * 0.0004 * touch;
          else if (is(0.61) > 0.5) bump = mNoise(vObj * 1100.0) * 0.00005 * touch;
          else if (steel + alu > 0.5) bump = (mNoise(vObj * vec3(90.0, 620.0, 22.0)) * 0.00012 + mNoise(vObj * 300.0) * 0.00005) * touch;
          else if (poly > 0.5) bump = (mNoise(vObj * 640.0) * 0.00022 + mNoise(vObj * 250.0) * 0.00012) * touch;
          else if (rip > 0.5) bump = (mNoise(vObj * vec3(38.0, 24.0, 38.0)) * 0.0021 + (smoothstep(0.86, 1.0, cos(flat2.x * 900.0)) + smoothstep(0.86, 1.0, cos(flat2.y * 900.0))) * 0.00012 * touch) * close;
          else if (web > 0.5) bump = (abs(sin(flat2.y * 760.0)) * 0.00016 + abs(sin(flat2.x * 380.0)) * 0.00008) * touch;
          else if (velvet > 0.5 || (woven > 0.5 && uWood < 0.5)) bump = (mNoise(vObj * 34.0) * 0.0014 + mNoise(vObj * 420.0) * 0.00018 * touch) * close;
          else if (snowy > 0.5) bump = (mNoise(vObj * 7.0) * 0.012 + mNoise(vObj * 46.0) * 0.0022) * close;
          else if (icy > 0.5) bump = mNoise(vObj * 6.0) * 0.006 * close;
          else if (rocky > 0.5) { float q = mNoise(vObj * 3.1), w = mNoise(vObj * vec3(9.0, 21.0, 9.0)); bump = (abs(q - 0.5) * 0.05 + abs(w - 0.5) * 0.022 + mNoise(vObj * 60.0) * 0.002) * close; }
          else if (barky > 0.5) bump = (abs(mNoise(vObj * vec3(24.0, 4.5, 24.0)) - 0.5) * 0.022 + mNoise(vObj * 90.0) * 0.0016) * close;
          else if (wreck > 0.5) bump = (rust * (mNoise(vObj * 60.0) * 0.0022 - 0.0012) + mNoise(vObj * 5.0) * 0.006 + frost * mNoise(vObj * 120.0) * 0.0012) * close;
          else if (poured > 0.5) bump = (mNoise(vObj * 70.0) * 0.0012 - 0.004 * steepness * smoothstep(0.93, 0.99, abs(fract(vObj.y * 5.0) * 2.0 - 1.0)) + mNoise(vObj * vec3(5.0, 40.0, 5.0)) * 0.002) * close;
          else if (satin > 0.5) bump = (mNoise(vObj * 240.0) * 0.00009 - 0.00022 * scuff) * touch + mNoise(vObj * 2.6) * 0.0022 * close;
          else if (tyre > 0.5) bump = mNoise(vObj * 190.0) * 0.00012 * touch;
          else if (vSurf.y > 0.8 && vSurf.x > 0.2) bump = mNoise(vObj * vec3(60.0, 420.0, 26.0)) * 0.00016 * touch;
        }
        // Paint knocked off armour, down to the grey underneath
        float chip = plate * close * smoothstep(0.735, 0.76, mNoise(vObj * 19.0) * 0.6 + mNoise(vObj * 57.0) * 0.4);
        bump -= chip * 0.0007;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.105, 0.115), chip * 0.7);
        // Bare metal along rounded edges
        float bare = edge * (steel * 0.85 + alu * 0.4 + plate * 0.75 + is(0.5) * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.43, 0.45), bare);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.34 * grime), diffuseColor.rgb * 0.7 + vec3(0.07, 0.072, 0.078), scuff * 0.6);
        // Twill: two directions of thread that catch the light in turn
        if (carbon > 0.5) { vec2 k = floor(flat2 * 420.0); float up = step(1.5, mod(k.x + k.y * 2.0, 4.0)); diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * up, touch); }
        // Flakes in the paint, each at its own angle
        float flake = 0.0; if (paint > 0.5 && touch > 0.0) { vec3 k = floor(vObj * 1300.0); flake = step(0.86, mHash(k)) * mHash(k + 7.0) * touch; }
        if (snowy > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.86, 1.12), 0.5 * (1.0 - smoothstep(-0.2, 0.8, vObjN.y)));
        if (rocky > 0.5) diffuseColor.rgb *= 0.62 + 0.76 * mNoise(vObj * vec3(2.0, 7.0, 2.0));
        if (wreck > 0.5) {
          float tone = mNoise(vObj * 24.0) * 0.6 + mNoise(vObj * 7.0) * 0.4;
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.6 * mNoise(vObj * vec3(3.0, 1.1, 3.0))), mix(vec3(0.045, 0.017, 0.009), vec3(0.30, 0.105, 0.032), smoothstep(0.2, 0.85, tone)) * (0.35 + 0.65 * smoothstep(0.0, 0.06, max(diffuseColor.r, diffuseColor.g))), rust);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.52, 0.64), max(frost * 0.7, 0.16 * uFrost * smoothstep(0.4, 0.75, mNoise(vObj * 3.3 + 2.0)) * (1.0 - rust)));
        }
        if (poured > 0.5) {
          float board = mHash(vec3(floor(vObj.y * 5.0), floor((vObj.x + vObj.z) * 0.4), 3.0)), streak = smoothstep(0.42, 0.8, mNoise(vObj * vec3(6.0, 0.35, 6.0)) * 0.65 + mNoise(vObj * vec3(21.0, 0.8, 21.0)) * 0.35) * steepness;
          diffuseColor.rgb *= (0.86 + 0.2 * board * steepness) * (1.0 - 0.5 * streak) * (0.6 + 0.4 * smoothstep(-0.1, 0.9 + mNoise(vObj * 1.7), vObj.y)) * (0.82 + 0.36 * mNoise(vObj * 0.6));
          diffuseColor.rgb *= 1.0 - 0.45 * steepness * smoothstep(0.93, 0.99, abs(fract(vObj.y * 5.0) * 2.0 - 1.0)) * (1.0 - smoothstep(9.0, 26.0, far));
        }
        if (barky > 0.5) diffuseColor.rgb *= 0.45 + 1.1 * mNoise(vObj * vec3(24.0, 4.5, 24.0));
        diffuseColor.rgb *= (1.0 - vSurf.z) * (1.0 + (stain - 0.5) * mix(0.1, 0.5, rough) + fine * 0.4 * rough * close);
        // Rain: beads on hard surfaces (never on skin, where they look like warts), dark soaked cloth on top.
        float bead = 0.0, soak = uWet * (1.0 - vSurf.z);
        if (soak > 0.0) {
          vec3 an = abs(vObjN); vec2 q = an.y > max(an.x, an.z) ? vObj.xz : an.x > an.z ? vObj.zy : vObj.xy;
          float hard = (1.0 - rough) * (1.0 - timber * 0.85) * (1.0 - is(0.58)) * (1.0 - is(0.61)) * (1.0 - is(0.18)) * (1.0 - poly * 0.4), dry = mix(0.8, 0.42, smoothstep(-0.1, 0.8, vObjN.y));
          if (hard > 0.1 && far < 4.5) {
            // Drops are drawn only while each one covers several pixels. Further away they would turn into dirt-like speckle.
            float a = 0.0, b2 = 0.0, c2 = 0.0, sheet = paint + is(0.05) + carbon;
            if (far < 1.1) bump += drops(q, 260.0, dry, a) * 0.7 * hard;
            else if (sheet > 0.5) {
              // On paint and glass: a few fat beads, small ones between, and runs down the steep sides
              float steep = 1.0 - smoothstep(0.35, 0.75, vObjN.y), near = 1.0 - smoothstep(2.2, 4.5, far);
              bump += (drops(q, 62.0, 0.72, a) + drops(q + 3.7, 128.0, mix(0.62, 0.8, steep), b2) * (1.0 - smoothstep(1.6, 2.8, far))) * 0.55 * near;
              vec2 run = vec2(q.x * 34.0, q.y * 2.6 + mHash(vec3(floor(q.x * 34.0), 3.0, 1.0)) * 9.0); float w = mHash(vec3(floor(run), 5.0)), x = fract(run.x) - 0.5 - (w - 0.5) * 0.5 + 0.08 * sin(q.y * 70.0 + w * 30.0);
              c2 = steep * step(0.8, w) * smoothstep(0.13, 0.05, abs(x)) * smoothstep(0.0, 0.7, fract(run.y)) * near; bump += c2 * 0.0011;
              a *= near; b2 *= near * (1.0 - smoothstep(1.6, 2.8, far));
            } else { float near = 1.0 - smoothstep(1.8, 4.0, far); bump += (drops(q, 105.0, dry, a) + drops(q + 3.7, 170.0, dry, b2)) * 0.65 * hard * near; a *= near; b2 *= near; }
            bead = max(max(a, b2), c2) * hard;
          }
          diffuseColor.rgb *= 1.0 - soak * rough * 0.38 * smoothstep(-0.2, 0.9, vObjN.y);
        }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(skinRough + (stain - 0.5) * 0.16 + chip * 0.2 - soak * rough * 0.3 * smoothstep(-0.2, 0.9, vObjN.y), 0.04, 1.0);
        roughnessFactor = mix(mix(roughnessFactor + grime * 0.16 - scuff * 0.1, 0.24, bare), 0.05, bead); roughnessFactor -= flake * 0.1; if (wreck > 0.5) roughnessFactor = mix(roughnessFactor, 0.92, max(rust, frost));
        if (snowy > 0.5 && touch > 0.0) roughnessFactor -= 0.5 * step(0.93, mHash(floor(vObj * 420.0))) * touch;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wreck > 0.5 ? 0.12 : mix(vSurf.y, 0.75, max(chip, bare));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1); vec2 dh = vec2(dFdx(bump), dFdy(bump));
          vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
          // A cap keeps a single steep pixel from sparkling.
          float g2 = length(grad) / max(abs(det), 1e-12); grad *= min(1.0, 1.2 / max(g2, 1e-6));
          normal = normalize(abs(det) * normal - grad);${brushed ? FIND_BRUSH : ''}
        }`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += ownLight;
        // Pile of velvet and thin cloth: a pale edge where the fibres stand against the light
        totalEmissiveRadiance += diffuseColor.rgb * (velvet * 0.10 + woven * 0.08 + (rip + cloth) * 0.03) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
        totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * (1.0 - vSurf.z) * (0.55 + 0.45 * vObjN.y) * min(1.0, vSurf.w);`)
      // Flakes tilt the paint under the clear coat and leave the coat itself smooth.
      .replace('#include <clearcoat_normal_fragment_maps>', `vec3 coatNormal = normal;
        if (flake > 0.0) normal = normalize(normal + (vec3(mHash(floor(vObj * 1300.0) + 3.0), mHash(floor(vObj * 1300.0) + 5.0), mHash(floor(vObj * 1300.0) + 9.0)) - 0.5) * 0.5);`)
      .replace('#include <lights_physical_pars_fragment>', brushed ? wide : '#include <lights_physical_pars_fragment>')
      .replace('#include <lights_fragment_maps>', (brushed ? tilt : '#include <lights_fragment_maps>') + '\n#if defined( RE_IndirectSpecular )\nradiance *= mix(vSurf.w, 2.4, bead);\n#endif')
      // A lamp mirrored in chrome or a raindrop may shine, but not burn out the picture.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(2.2));')
      // Clear coat: a second, perfectly smooth layer over paint and carbon. Written here because three.js's own
      // coat repeats all the lighting for every pixel of every model; this one is only paid for by paint.
      .replace('#include <opaque_fragment>', `
        float coat = clamp(paint + carbon + icy * 0.6, 0.0, 1.0) * min(1.0, vSurf.w);
        if (coat > 0.01) {
          vec3 eye = normalize(vViewPosition), shine = vec3(0.0); float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(coatNormal, eye), 0.0, 1.0), 5.0);
          #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
          shine += getIBLRadiance(eye, coatNormal, 0.03) * 1.5;
          #endif
          vec3 lamps = vec3(0.0);
          #if NUM_POINT_LIGHTS > 0
          for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 to = pointLights[i].position + vViewPosition; float d = length(to), near = 1.0 - smoothstep(0.6, 1.0, d / max(pointLights[i].distance, 0.01)); lamps += pointLights[i].color * near / (1.0 + d * d) * pow(max(0.0, dot(coatNormal, normalize(to / d + eye))), 1400.0); }
          #endif
          #if NUM_SPOT_LIGHTS > 0
          for (int i = 0; i < NUM_SPOT_LIGHTS; i++) { vec3 to = spotLights[i].position + vViewPosition; float d = length(to); lamps += spotLights[i].color / (1.0 + d * d) * pow(max(0.0, dot(coatNormal, normalize(to / d + eye))), 1400.0); }
          #endif
          outgoingLight = outgoingLight * (1.0 - f * coat) + (min(shine, vec3(12.0)) * f + min(lamps * 1.6, vec3(3.0))) * coat;
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'model';
  return mat;
}

export type V3 = [number, number, number];
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Turns a grid of points into a surface. `ring` joins the last column back to the first. */
export function grid(rows: V3[][], o: { ring?: boolean; caps?: boolean } = {}): THREE.BufferGeometry {
  const n = rows[0].length, pos: number[] = [], idx: number[] = [];
  for (const row of rows) for (const p of row) pos.push(...p);
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (o.ring ? n : n - 1); j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n;
    idx.push(a, c, b, b, c, d);
  }
  if (o.caps) for (const [i, flip] of [[0, false], [rows.length - 1, true]] as const) {
    const row = rows[i], c = pos.length / 3;
    pos.push(...([0, 1, 2].map((k) => row.reduce((s, p) => s + p[k], 0) / n) as V3));
    for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(...(flip ? [c, b, a] : [c, a, b])); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Makes a surface face away from a point, so callers need not care about winding order. */
export function outward(g: THREE.BufferGeometry, from: V3): THREE.BufferGeometry {
  const p = g.attributes.position, idx = g.index!.array as Uint16Array;
  let sum = 0;
  for (let i = 0; i < idx.length; i += 3) {
    X.fromBufferAttribute(p, idx[i]); Y.fromBufferAttribute(p, idx[i + 1]).sub(X); Z.fromBufferAttribute(p, idx[i + 2]).sub(X);
    sum += Y.cross(Z).dot(X.sub(Z.set(...from)));
  }
  if (sum < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  return g;
}

/**
 * How many sides a round part of radius `r` needs before its outline reads as a circle: the flat of a side may stray from
 * the true curve by half a millimetre on the barrel of a gun and by two on a wheel. `seg` is what the model asks for and the
 * least it gets, so a wire stays cheap and a drum is round. Six sides or fewer on something thin are meant: bolts, nuts.
 * Phones keep what the model asks for.
 */
export function sides(r: number, seg: number): number {
  if (DETAIL.lite || seg < 5 || (seg < 7 && r < 0.03) || r <= 0) return seg;
  const need = Math.ceil(Math.PI / Math.acos(1 - Math.min(0.9, (0.0005 + 0.004 * r) / r)));
  return Math.max(seg, Math.min(need, seg * 2 + 4, 44));
}

/** Height, half width, half depth, and optional shift in x and z. */
export type Ring = [y: number, rx: number, rz: number, x?: number, z?: number];

/**
 * A soft tube through a list of rings: arms, legs, torsos, heads.
 * `square` above 2 flattens the sides; `folds` wrinkles it like cloth.
 */
export function tube(rings: Ring[], o: { seg?: number; square?: number; folds?: number; seed?: number; smooth?: number } = {}): THREE.BufferGeometry {
  const seg = o.seg ?? 12, e = 2 / (o.square ?? 2), k = o.smooth ?? 2, rows: V3[][] = [], s0 = o.seed ?? 0;
  const at = (i: number, c: number) => rings[Math.min(rings.length - 1, Math.max(0, i))][c] ?? 0;
  for (let i = 0; i < rings.length - 1; i++) for (let q = 0; q < k || (i === rings.length - 2 && q === k); q++) {
    const t = q / k, v = [0, 1, 2, 3, 4].map((c) => { // Catmull-Rom, so few rings still look round
      const a = at(i - 1, c), b = at(i, c), d = at(i + 1, c), f = at(i + 2, c);
      return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - f + t * (3 * (b - d) + f - a)));
    });
    const row: V3[] = [];
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const w = 1 + (o.folds ?? 0) * (Math.sin(v[0] * 47 + a * 2 + s0) * 0.6 + Math.sin(v[0] * 83 - a * 3 + s0 * 2) * 0.4);
      row.push([v[3] + Math.sign(c) * Math.abs(c) ** e * Math.max(0.001, v[1]) * w, v[0], v[4] + Math.sign(s) * Math.abs(s) ** e * Math.max(0.001, v[2]) * w]);
    }
    rows.push(row);
  }
  const mid = rows[rows.length >> 1];
  return outward(grid(rows, { ring: true, caps: true }), [mid.reduce((s, p) => s + p[0], 0) / seg, mid[0][1], mid.reduce((s, p) => s + p[2], 0) / seg]);
}

/**
 * A curved armour plate that follows a body: part of a tube, standing off it by `thick`, with crisp bevelled edges.
 * `mid` is the direction it faces in degrees (-90 is the front, 0 the right side) and `spread` how far it reaches
 * to each side, at the bottom and at the top.
 */
export function plate(rings: Ring[], mid: number, spread: [number, number], thick: number, o: { square?: number; edge?: number; nx?: number; ny?: number; sink?: number } = {}): THREE.BufferGeometry {
  const e = 2 / (o.square ?? 2.4), nx = o.nx ?? 10, ny = o.ny ?? 3, edge = o.edge ?? 0.005, sink = o.sink ?? 0.012, y0 = rings[0][0], y1 = rings[rings.length - 1][0];
  const ys = [y0, y0 + edge, ...Array.from({ length: (rings.length - 1) * ny - 1 }, (_, i) => y0 + ((y1 - y0) * (i + 1)) / ((rings.length - 1) * ny)), y1 - edge, y1];
  const rows = ys.map((y, i) => {
    let k = 0; while (k < rings.length - 2 && y > rings[k + 1][0]) k++;
    const a = rings[k], b = rings[k + 1], t = (y - a[0]) / (b[0] - a[0]), at = (c: number) => (a[c] ?? 0) + ((b[c] ?? 0) - (a[c] ?? 0)) * t;
    const rx = at(1), rz = at(2), half = ((spread[0] + (spread[1] - spread[0]) * ((y - y0) / (y1 - y0))) * Math.PI) / 180, eu = Math.min(0.2, edge / (half * (rx + rz)));
    const us = [0, eu, ...Array.from({ length: nx - 1 }, (_, j) => eu + ((1 - 2 * eu) * (j + 1)) / nx), 1 - eu, 1], rim = i === 0 || i === ys.length - 1;
    return us.map((u, j) => {
      const h = rim || j === 0 || j === us.length - 1 ? -sink : thick, w = (mid * Math.PI) / 180 + (u * 2 - 1) * half, c = Math.cos(w), s = Math.sin(w);
      return [at(3) + Math.sign(c) * Math.abs(c) ** e * (rx + h), y, at(4) + Math.sign(s) * Math.abs(s) ** e * (rz + h)] as V3;
    });
  });
  return outward(grid(rows), [rings[0][3] ?? 0, (y0 + y1) / 2, rings[0][4] ?? 0]);
}

/**
 * A swell of snow blown against something, its middle at 0: full on the side the wind comes from, falling off on the other,
 * and running out level so nobody sees where it ends. Every point round the middle has the same height there, or it would pucker.
 */
export function swell(rx: number, rz: number, h: number, seed: number): THREE.BufferGeometry {
  const big = Math.min(2.4, Math.max(rx, rz)), n = DETAIL.lite ? 16 : Math.round(16 + big * 6), m = DETAIL.lite ? 5 : Math.round(6 + big * 1.5), a0 = Math.sin(seed * 12.9) * 9, a1 = Math.sin(seed * 78.2) * 9, rows: V3[][] = [];
  const lump = (x: number, z: number) => Math.sin(x * 2.3 + a0) * Math.sin(z * 2.9 + a1) * 0.6 + Math.sin(x * 5.1 - z * 3.7 + a1) * 0.4;
  for (let i = 0; i <= m; i++) { const q = i / m; rows.push(Array.from({ length: n }, (_, j): V3 => {
    const a = (j / n) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a), wide = 1 + 0.13 * Math.sin(a * 2 + a0) + 0.08 * Math.sin(a * 3 + a1), x = c * rx * 1.3 * q * wide, z = k * rz * 1.3 * q * wide;
    const lean = q * (1 - q) * 0.35 * Math.cos(a - a0), body = (1 - q * q) ** 2 + lean * (1 - q);
    return [x, h * Math.max(0, body) * (1 + 0.2 * q * lump(x, z)) - 0.035 * smoothEnd(q), z];
  })); }
  return outward(grid(rows, { ring: true }), [0, -9, 0]);
}
const smoothEnd = (q: number) => q * q * (3 - 2 * q);

/** Box with rounded-looking edges for only 44 triangles. */
export function bevelBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  r = Math.min(r, w * 0.49, h * 0.49, d * 0.49);
  const half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], idx: number[] = [], id = new Map<string, number>();
  const vert = (s: number[], axis: number) => {
    const key = s.join() + axis;
    let i = id.get(key);
    if (i === undefined) {
      id.set(key, (i = pos.length / 3));
      for (let k = 0; k < 3; k++) { pos.push(s[k] * (half[k] - (k === axis ? 0 : r))); nor.push(k === axis ? s[k] : 0); }
    }
    return i;
  };
  const tri = (a: number, b: number, c: number) => {
    const p = (i: number, v: THREE.Vector3) => v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    p(a, X); const flip = p(b, Y).sub(X).cross(p(c, Z).sub(X)).dot(X) < 0;
    idx.push(a, flip ? c : b, flip ? b : c);
  };
  const S = [-1, 1];
  for (let k = 0; k < 3; k++) { // Faces
    const u = (k + 1) % 3, v = (k + 2) % 3;
    for (const s of S) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const c = [0, 0, 0]; c[k] = s; c[u] = a; c[v] = b; return vert(c, k); });
      tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
    }
    for (const a of S) for (const b of S) { // Edges that run along axis k
      const c0 = [0, 0, 0], c1 = [0, 0, 0]; c0[u] = c1[u] = a; c0[v] = c1[v] = b; c0[k] = -1; c1[k] = 1;
      const q = [vert(c0, u), vert(c1, u), vert(c1, v), vert(c0, v)];
      tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
    }
  }
  for (const a of S) for (const b of S) for (const c of S) tri(vert([a, b, c], 0), vert([a, b, c], 1), vert([a, b, c], 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

type P2 = [number, number];
/** Outline with rounded corners. */
function outline(pts: P2[], r: number, path: THREE.Path) {
  pts.forEach((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
    const toward = (q: P2): P2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, l * 0.45) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
    const [s, e] = [toward(a), toward(b)];
    if (i) path.lineTo(...s); else path.moveTo(...s);
    path.quadraticCurveTo(p[0], p[1], e[0], e[1]);
  });
  path.closePath();
  return path;
}

/**
 * A flat shape cut from a side view and given thickness, with bevelled edges: gun frames, stocks, brackets.
 * Points are [z, y] and the thickness runs along x. With `front`, points are [x, y] and it runs along z.
 */
export function profile(pts: P2[], w: number, o: { bevel?: number; round?: number; hole?: P2[]; front?: boolean } = {}): THREE.BufferGeometry {
  const bevel = Math.min(o.bevel ?? 0.003, w * 0.45), round = o.round ?? 0.004, shape = outline(pts, round, new THREE.Shape()) as THREE.Shape;
  if (o.hole) shape.holes.push(outline(o.hole, round, new THREE.Path()));
  const g = new THREE.ExtrudeGeometry(shape, { depth: w - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, bevel - w / 2);
  if (!o.front) g.rotateY(-Math.PI / 2);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  return g;
}

export interface Place { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number }
const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
export const place = (o: Place) => new THREE.Matrix4().compose(new THREE.Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0), quat.setFromEuler(eul.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), one);

/** Directions and distances (in cells) used to feel how closed-in a point is. */
const RAYS = (() => { const v: number[] = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) { const l = Math.hypot(x, y, z); if (l) v.push(x / l, y / l, z / l); } return new Float32Array(v); })();
const REACHES = [0.6, 1.5, 2.6, 4, 6, 9, 13];

type Field = { full: Uint8Array; nx: number; ny: number; nz: number; ox: number; oy: number; oz: number; inv: number; cell: number; floor: number; strength: number };
/** How much of what a point could see is shut off by the object itself, between 0 and 1. */
function shut(f: Field, x: number, y: number, z: number, qx: number, qy: number, qz: number): number {
  const { full, nx, ny, nz, ox, oy, oz, inv, cell, floor } = f; let hit = 0, all = 0;
  for (let d = 0; d < RAYS.length; d += 3) {
    const rx = RAYS[d], ry = RAYS[d + 1], rz = RAYS[d + 2], w = rx * qx + ry * qy + rz * qz;
    if (w < 0.2) continue;
    all += w;
    for (let e = 0; e < REACHES.length; e++) {
      const t = REACHES[e], h = y + ry * cell * t;
      if (h < floor) { hit += w * (1 - t / 16); break; }
      const ix = ((x + rx * cell * t - ox) * inv) | 0, iy = ((h - oy) * inv) | 0, iz = ((z + rz * cell * t - oz) * inv) | 0;
      if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) break;
      if (full[ix + nx * (iy + ny * iz)]) { hit += w * (1 - t / 16); break; }
    }
  }
  return Math.min(1, (hit / Math.max(all, 1e-6)) * 1.25);
}
/** Kept as small functions on purpose: written out inside `bake`, Safari never made this loop fast, and an iPhone spent seconds in it. */
function darken(p: Float32Array, q: Float32Array, c: Float32Array, s: Float32Array, f: Field) {
  const out = f.cell * 1.7;
  for (let i = 0, k = 0; i < p.length; i += 3, k += 4) {
    if (s[k + 2] > 0.5) continue; // Lamps get no shade
    const ao = 1 - f.strength * shut(f, p[i] + q[i] * out, p[i + 1] + q[i + 1] * out, p[i + 2] + q[i + 2] * out, q[i], q[i + 1], q[i + 2]);
    c[i] *= ao; c[i + 1] *= ao; c[i + 2] *= ao; s[k + 3] *= ao * ao;
  }
}

/** Collects the parts of a detailed model into one shape. All positions are centres, unlike in Batcher. */
export class Sculpt {
  private parts: THREE.BufferGeometry[] = [];
  private baked = 0;
  /** Sharp boxes with a quarter of the triangles, for things nobody gets close to. */
  plain = false;
  /** Keeps every point, for shapes that are blended with one another. */
  exact = false;
  /** Applied to everything added after it is set. */
  base: THREE.Matrix4 | null = null;

  /** Set before any part is made: the snow that belongs to a model is left out. */
  bare = false;

  /** `crease` is the angle in degrees above which an edge stays sharp. Shapes with their own normals keep them. */
  add(geo: THREE.BufferGeometry, surf: Surf, color: THREE.ColorRepresentation, at: Place | THREE.Matrix4 = {}, crease = 40, grain?: Grain): this {
    if (this.bare && surf === SURF.snow) return this;
    let g = geo;
    if (!g.attributes.normal) g = toCreasedNormals(g, (crease * Math.PI) / 180);
    else g = g.index ? g.toNonIndexed() : g.clone();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    const wooden = surf[0] === WOODEN, way = wooden ? grain ?? grainOf(g) : 'x', to = at instanceof THREE.Matrix4 ? at : place(at);
    g.applyMatrix4(to);
    if (this.base) g.applyMatrix4(this.base);
    if (wooden) surf = [surf[0], packed(surf[1], way, g, [to, this.base]), surf[2], surf[3]];
    const n = g.attributes.position.count, c = new Float32Array(n * 3), s = new Float32Array(n * 4);
    col.set(color);
    for (let i = 0; i < n; i++) { c.set([col.r, col.g, col.b], i * 3); s.set(surf, i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('surf', new THREE.BufferAttribute(s, 4));
    this.parts.push(g);
    return this;
  }

  /** Snow blown against things. A map whose ground can draw it sets `drifts` and gets the bare shapes, so that no seam shows between the two. */
  drifts: THREE.BufferGeometry[] | null = null;
  lay(g: THREE.BufferGeometry, at: THREE.Matrix4): this {
    if (this.bare) return this;
    if (!this.drifts) return this.add(g, SURF.snow, 0xdde6f5, this.base && at ? this.base.clone().invert().multiply(at) : at, 80);
    this.drifts.push(g.applyMatrix4(at)); return this;
  }

  /** Changes the colour of the part added last, point by point: worn edges, wet hems, dark folds. */
  tint(f: (x: number, y: number, z: number, c: THREE.Color) => void): this {
    const g = this.parts[this.parts.length - 1], p = g.attributes.position.array, q = g.attributes.color.array as Float32Array;
    for (let i = 0; i < p.length; i += 3) { f(p[i], p[i + 1], p[i + 2], col.setRGB(q[i], q[i + 1], q[i + 2], THREE.LinearSRGBColorSpace)); q[i] = col.r; q[i + 1] = col.g; q[i + 2] = col.b; }
    return this;
  }

  box(surf: Surf, color: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, o: Place & { r?: number; grain?: Grain } = {}) {
    const sharp = this.plain || (DETAIL.lite && Math.min(w, h, d) < 0.3);
    return this.add(sharp ? new THREE.BoxGeometry(w, h, d) : bevelBox(w, h, d, o.r ?? Math.min(0.02, Math.min(w, h, d) * 0.2)), surf, color, { ...o, x, y, z }, 40, o.grain);
  }

  /** Cylinder along an axis. */
  rod(surf: Surf, color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, len: number, o: { axis?: 'x' | 'y' | 'z'; top?: number; seg?: number } = {}) {
    const g = new THREE.CylinderGeometry(o.top ?? r, r, len, this.plain ? o.seg ?? 12 : sides(Math.max(r, o.top ?? r), o.seg ?? 12));
    if (o.axis === 'x') g.rotateZ(-Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2);
    return this.add(g, surf, color, { x, y, z }, 40, o.axis ?? 'y');
  }

  ball(surf: Surf, color: THREE.ColorRepresentation, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 12) {
    if (!this.plain && !this.exact) seg = sides(Math.max(rx, ry, rz), seg);
    return this.add(new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7)).scale(rx, ry, rz), surf, color, { x, y, z });
  }

  /** A limb between two joints. Ring heights run from 0 at `a` to 1 at `b`. */
  limb(surf: Surf, color: THREE.ColorRepresentation, a: V3, b: V3, rings: Ring[], o: Parameters<typeof tube>[1] = {}) {
    const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from), len = dir.length();
    // Shapes that blend with one another must keep the same points, whatever their size at the moment
    const wide = Math.max(...rings.map((q) => Math.max(q[1], q[2]))), seg = this.exact || this.plain || wide < 0.012 ? o.seg : sides(wide, Math.max(o.seg ?? 12, (o.seg ?? 12) > 4 ? 7 : 0)), g = tube(rings.map(([y, ...rest]) => [y * len, ...rest] as Ring), { ...o, seg });
    return this.add(g, surf, color, m4.clone().compose(from, new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), one), 60, 'y');
  }

  /**
   * Works out how closed-in every point is and darkens it: seams, armpits, wheel arches, the foot of a crate.
   * Covers the parts added since the last call, so call it once per object. `ground` counts the floor at y 0 as well.
   */
  bake(o: { ground?: boolean; strength?: number } = {}): this {
    if (this.parts.length === this.baked) return this;
    const box = new THREE.Box3(), size = new THREE.Vector3();
    for (const g of this.parts.slice(this.baked)) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    box.getSize(size);
    if (DETAIL.lite && !this.exact) this.thin(joinOf(Math.max(size.x, size.y, size.z)));
    const parts = this.parts.slice(this.baked); this.baked = this.parts.length;
    const cell = Math.max(size.x, size.y, size.z) / 72, pad = 2, inv = 1 / cell;
    const nx = Math.ceil(size.x * inv) + pad * 2 + 1, ny = Math.ceil(size.y * inv) + pad * 2 + 1, nz = Math.ceil(size.z * inv) + pad * 2 + 1;
    const ox = box.min.x - pad * cell, oy = box.min.y - pad * cell, oz = box.min.z - pad * cell, full = new Uint8Array(nx * ny * nz);
    const floor = o.ground ? 0.004 : -Infinity;
    for (const g of parts) {
      const p = g.attributes.position.array, s = g.attributes.surf.array;
      for (let i = 0; i < p.length; i += 9) {
        if (s[(i / 3) * 4 + 2] > 0.5) continue; // Lamps cast no shade
        const ax = p[i], ay = p[i + 1], az = p[i + 2], ux = p[i + 3] - ax, uy = p[i + 4] - ay, uz = p[i + 5] - az, vx = p[i + 6] - ax, vy = p[i + 7] - ay, vz = p[i + 8] - az;
        const n = Math.max(1, Math.ceil(Math.hypot(ux, uy, uz) * inv * 1.2)), m = Math.max(1, Math.ceil(Math.hypot(vx, vy, vz) * inv * 1.2));
        for (let a = 0; a <= n; a++) for (let b = 0; b <= m * (1 - a / n) + 1e-6; b++) {
          const u = a / n, v = b / m;
          full[(((ax + ux * u + vx * v - ox) * inv) | 0) + nx * ((((ay + uy * u + vy * v - oy) * inv) | 0) + ny * (((az + uz * u + vz * v - oz) * inv) | 0))] = 1;
        }
      }
    }
    const field = { full, nx, ny, nz, ox, oy, oz, inv, cell, floor, strength: o.strength ?? 0.8 };
    for (const g of parts) darken(g.attributes.position.array as Float32Array, g.attributes.normal.array as Float32Array, g.attributes.color.array as Float32Array, g.attributes.surf.array as Float32Array, field);
    return this;
  }

  /** For phones: joins close points in everything that is not shaded yet, and drops what is too small to see. */
  private thin(cell: number) {
    const left = this.parts.slice(this.baked).filter((g) => { const on = g.attributes.surf.array[2] > 0.5 || simplify(g, cell); /* What shines tells the player something, however small: a visor, the dot in a sight */ if (!on) g.dispose(); return on; });
    this.parts = [...this.parts.slice(0, this.baked), ...left];
  }

  merge(): THREE.BufferGeometry {
    if (DETAIL.lite) this.rest();
    if (!this.parts.length) { this.baked = 0; const none = new THREE.BufferGeometry(); for (const [name, n] of [['position', 3], ['normal', 3], ['color', 3], ['surf', 4]] as const) none.setAttribute(name, new THREE.Float32BufferAttribute([], n)); return none; }
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    this.parts = []; this.baked = 0;
    return g;
  }

  /** What was never shaded as an object of its own still has to lose its smallest parts. */
  private rest() {
    if (this.exact || this.parts.length === this.baked) return;
    const box = new THREE.Box3(), size = new THREE.Vector3(); for (const g of this.parts.slice(this.baked)) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    this.thin(joinOf(Math.max(...box.getSize(size).toArray())));
  }

  /** Shades several collections as one object, then finishes each on its own. */
  static together(all: Sculpt[], o: { ground?: boolean; strength?: number } = {}): THREE.BufferGeometry[] {
    const one = new Sculpt();
    for (const s of all) { one.parts.push(...s.parts); one.exact ||= s.exact; }
    one.bake(o);
    if (DETAIL.lite) { const left = new Set(one.parts); for (const s of all) s.parts = s.parts.filter((g) => left.has(g)); }
    for (const s of all) s.baked = s.parts.length;
    one.parts = [];
    return all.map((s) => s.merge());
  }

  /** Hands everything to a map's batch. */
  into(b: Batcher, mat: THREE.Material) { if (DETAIL.lite) this.rest(); for (const g of this.parts) b.put(mat, g); this.parts = []; this.baked = 0; }

  build(mat: THREE.Material): THREE.Group {
    this.bake();
    const mesh = new THREE.Mesh(this.merge(), mat), g = new THREE.Group();
    mesh.matrixAutoUpdate = false;
    g.add(mesh);
    return g;
  }
}
