import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/Addons.js';
import { crag } from '../world/alpine';
import { DETAIL } from '../world/detail';
import { bar, bolts, hang, iron, lettering, old, rope, shade, spun, stand, warning, type Paint } from '../world/forge';
import { TRUNKS, cedarShape } from '../world/cedarTree';
import { farShape, farTreeMaterial, logShape, setFar, thinFar, treeMaterial, type FarTree } from '../world/forest';
import { BLADES, Plants, fernShape, meadowAir, plantMaterial, together, tuftShape, type Tuft } from '../world/grass';
import type { Land } from '../world/Land';
import { hdr } from '../world/materials';
import { lerp, seeded, smooth } from '../world/random';
import { SURF, Sculpt, type Surf, type V3 } from '../world/sculpt';
import { canvas, texture } from '../world/textures';
import { rustle, rustleFar } from '../world/wind';
import { BOUNDS, CEDAR, DECK, GANTRY, HIDES, HUT, LANDING, LOG, MAST, PLATFORM, RAILS, RELAY, ROCKS, STREAM, TOWERS, TRAIL, grassAt, heightAt, insideAt, pileHeight, streamAt, tinyAt, trailAt, type Tree } from './cedarShape';
import { LAND, type Air } from './mountainScenery';
import { noise } from './mountainShape';
import { litterSheet } from './valleyScenery';
import { OILED_OAK, OLD_WOOD, PAINTED } from '../world/timber';

/** The colour of the air: green-black, with the violet of the storm in it. */
export const DEEP = 0x14201f, HAZE = 0.0046;
export const SODIUM = '#ffa24a', LIGHTNING = new THREE.Color(0.80, 0.78, 1.0);
/** What the storm does to every surface that makes its own light: how bright the flash is, and from where it comes. */
export interface Storm extends Air { uFlash: { value: number }; uBolt: { value: THREE.Vector3 } }

const FOG = 'float fogOf(float d) { float t = uThick * d; return 1.0 - exp(-t * t); }';

// ---- Ground ------------------------------------------------------------------------------------------------------
/** The painted map of the ground, points to the metre. */
const K = 4, W = BOUNDS.maxX - BOUNDS.minX, D = BOUNDS.maxZ - BOUNDS.minZ;
/** Red: earth that feet and wheels have opened. Green: grass and moss. Blue: wet. */
function paintGround(): THREE.Texture {
  const [c, g] = canvas(W * K, D * K), X = (x: number) => (x - BOUNDS.minX) * K, Y = (z: number) => (z - BOUNDS.minZ) * K, r = seeded(12); g.fillStyle = '#000'; g.fillRect(0, 0, W * K, D * K); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
  const line = (pts: readonly (readonly [number, number, number])[], wide: number, color: string) => { g.strokeStyle = color; g.lineWidth = wide * K; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)))); g.stroke(); };
  const spot = (x: number, z: number, rad: number, color: string) => { const f = g.createRadialGradient(X(x), Y(z), 0, X(x), Y(z), rad * K); f.addColorStop(0, color); f.addColorStop(0.7, color); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(X(x - rad), Y(z - rad), rad * 2 * K, rad * 2 * K); };
  g.filter = `blur(${K * 0.3}px)`; for (const [w, a] of [[4.4, 40], [2.4, 70], [1.3, 90]] as const) line(TRAIL, w, `rgb(${a},0,0)`); for (const [w, a] of [[9, 60], [5, 90], [3.4, 90]] as const) line(STREAM, w, `rgb(0,0,${a})`);
  for (const h of Object.values(HIDES)) spot(h.x, h.z, h.r, 'rgb(60,40,0)'); spot(LANDING.x, LANDING.z, LANDING.r + 1, 'rgb(170,0,20)'); for (const t of TOWERS) spot(t.x, t.z, 5.4, 'rgb(130,0,0)'); spot(RELAY.x, RELAY.z, RELAY.r + 0.5, 'rgb(110,30,0)');
  for (const o of [-1.1, 1.1]) line([[LANDING.x - 9, LANDING.z + o + 3, 0], [LANDING.x + 6, LANDING.z + o - 1, 0], [LANDING.x + 26, LANDING.z + 5 + o, 0], [96, -70 + o, 0]], 0.7, 'rgb(150,0,60)');
  for (let i = 0; i < 240; i++) spot(BOUNDS.minX + r() * W, BOUNDS.minZ + r() * D, 3 + r() * 9, `rgb(0,${Math.round(20 + r() * 50)},0)`);
  const t = texture(c, false, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; t.anisotropy = 4; return t;
}

/** Needles, moss, open earth, and bare rock where it is too steep for any of them. For the ground and for the rocks that lie on it. */
export function groundMaterial(air: Storm): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, envMapIntensity: 0.55, vertexColors: true }), map = paintGround(); mat.userData.map = map;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uMap: { value: map }, uLitter: { value: litterSheet() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vG, vGN; uniform sampler2D uMap, uLitter, uNoise; uniform float uTime, uGust; float gWet; vec3 gN;
        float sh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } ${LAND} float lum(vec3 c) { return dot(c, vec3(0.33)); }`)
      .replace('#include <color_fragment>', `
        vec2 p = vG.xz; float far = length(vViewPosition), near = 1.0 - smoothstep(9.0, 26.0, far); vec3 gn = normalize(vGN); bool boulder = vColor.g > 0.5;
        vec3 on = boulder ? vec3(0.0) : texture2D(uMap, vec2((p.x - ${BOUNDS.minX.toFixed(1)}) / ${W.toFixed(1)}, (p.y - ${BOUNDS.minZ.toFixed(1)}) / ${D.toFixed(1)})).rgb;
        float big = texture2D(uNoise, p * 0.017).r, mid = texture2D(uNoise, p * 0.083 + 0.3).g, small = texture2D(uNoise, p * 0.43).b; float rh, rt; vec3 rg; rockAt(vG + vec3(vColor.b * 7.0), gn, rg, rh, rt);
        // Needles and dead leaves at two sizes, turned against each other
        vec2 lu = p / 1.9; vec3 leaf = mix(texture2D(uLitter, lu).rgb, texture2D(uLitter, p.yx / 5.3 + 0.4).rgb, 0.35) * (1.7 + mid * 1.5);
        vec2 lean = near > 0.0 ? vec2(lum(texture2D(uLitter, lu + vec2(0.0016, 0.0)).rgb) - lum(leaf), lum(texture2D(uLitter, lu + vec2(0.0, 0.0016)).rgb) - lum(leaf)) * 5.0 * near : vec2(0.0);
        float tuft = texture2D(uNoise, p * 2.9 + small * 0.15).r * 0.55 + texture2D(uNoise, p.yx * 7.3).g * 0.45, moss = smoothstep(0.44, 0.58, mid * 0.55 + big * 0.42 + on.g * 0.5 - on.r * 0.55 + (small - 0.5) * 0.3 + (tuft - 0.5) * 0.55 * (0.4 + 0.6 * near)); vec3 green = mix(vec3(0.062, 0.098, 0.034), vec3(0.165, 0.225, 0.070), small * 0.65 + big * 0.35);
        // Moss is made of tufts: seen from close by it has its own light and dark, and the needles lie in it
        float dead = smoothstep(0.10, 0.34, lum(texture2D(uLitter, p.yx / 3.1).rgb)); green *= mix(1.0, 0.35 + tuft * 1.35, 0.35 + 0.65 * near); green = mix(green, green * vec3(1.3, 0.95, 0.7), dead * 0.45);
        vec3 col = mix(leaf, green, moss * 0.85); float mud = smoothstep(0.22, 0.62, on.r + (mid - 0.5) * 0.35 + (small - 0.5) * 0.22); col = mix(col, mix(vec3(0.165, 0.122, 0.086), vec3(0.075, 0.058, 0.046), smoothstep(0.45, 0.9, on.r + small * 0.2)) * (0.7 + small * 0.7), mud);
        // Trodden earth from close by: crumbs, dents, needles pressed into it, and small stones, each with its own light and dark
        vec3 pit = vec3(0.0); if (near > 0.0 && mud > 0.01 && !boulder) {
          float e = 0.012; vec2 a = p * 1.35, b = p.yx * 4.7 + 0.3; float h0 = texture2D(uNoise, a).g * 0.6 + texture2D(uNoise, b).r * 0.26, hx = texture2D(uNoise, a + vec2(e, 0.0)).g * 0.6 + texture2D(uNoise, b + vec2(0.0, e * 3.5)).r * 0.26, hz = texture2D(uNoise, a + vec2(0.0, e)).g * 0.6 + texture2D(uNoise, b + vec2(e * 3.5, 0.0)).r * 0.26;
          pit.xz = vec2(hx - h0, hz - h0) * 5.5; col *= mix(1.0, 0.55 + h0 * 1.05, mud * near); col = mix(col, leaf * 0.9, mud * near * smoothstep(0.55, 0.8, h0 + dead * 0.35) * 0.6);
          vec2 c = p * 13.0, id = floor(c); float some = smoothstep(0.42, 0.62, texture2D(uNoise, p * 0.21 + 0.7).r), rag = texture2D(uNoise, p * 5.1).g - 0.5; for (int i = 0; i < 9; i++) { vec2 o = id + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0); float k = sh(o + 3.7), rad = k > 0.86 - some * 0.24 ? 0.10 + 0.36 * sh(o + 61.0) * sh(o + 62.0) : 0.0; if (rad <= 0.0) continue; vec2 d = c - o - vec2(0.2 + 0.6 * sh(o + 9.1), 0.2 + 0.6 * sh(o + 21.3)); d.x *= 0.75 + 0.6 * sh(o + 5.0); float q = (length(d) + max(abs(d.x) , abs(d.y)) * 0.35) / 1.2 / rad + rag * 0.75, in1 = 1.0 - smoothstep(0.82, 1.0, q); col = mix(col, vec3(0.115, 0.108, 0.098) * (0.5 + sh(o + 40.0) * 0.9) * (0.75 + rag * 1.3), in1 * mud * near * 0.9); col *= 1.0 - 0.45 * mud * near * (1.0 - in1) * (1.0 - smoothstep(1.0, 1.5, q)); pit.xz = mix(pit.xz, -d / rad * 0.9 + rag * 0.5, in1); }
          pit *= mud * near;
        }
        float gravel = smoothstep(0.35, 0.8, on.b + (small - 0.5) * 0.3); col = mix(col, stone(rh, rt, vG) * 0.55, gravel * 0.8);
        gWet = clamp(max(gravel * 0.8, mud * smoothstep(0.52, 0.74, big * 0.55 + mid * 0.5) * 0.85), 0.0, 1.0); col *= 1.0 - 0.45 * gWet;
        // Rock comes through where it is steep; moss holds on to whatever looks up
        float bare = boulder ? 1.0 : smoothstep(0.80, 0.62, gn.y + (rh - 0.5) * 0.22 + (small - 0.5) * 0.12); vec3 rn = normalize(gn - (rg - gn * dot(rg, gn)) * (0.45 + 0.6 * near)); float holds = smoothstep(0.42, 0.78, rn.y * 0.6 + gn.y * 0.4 + (mid - 0.5) * 0.7 + (0.5 - rh) * 0.35);
        float beside = boulder ? 1.0 - smoothstep(2.5, 11.0, far) : 0.0, grit = 0.5; vec3 px = dFdx(vG) * 2.7, py = dFdy(vG) * 2.7;
        if (beside > 0.0) { vec3 w = pow(abs(gn), vec3(5.0)), q = vG * 2.7 + vColor.b * 5.0; w /= w.x + w.y + w.z; vec4 x = textureGrad(uRock, q.zy * 0.2, px.zy * 0.2, py.zy * 0.2), y = textureGrad(uRock, q.xz * 0.2, px.xz * 0.2, py.xz * 0.2), z = textureGrad(uRock, q.xy * 0.2, px.xy * 0.2, py.xy * 0.2); vec2 ax = slopeOf(x), ay = slopeOf(y), az = slopeOf(z); rg += (w.x * vec3(0.0, ax.y, ax.x) + w.y * vec3(ay.x, 0.0, ay.y) + w.z * vec3(az.x, az.y, 0.0)) * 1.9 * beside; grit = dot(w, vec3(x.b, y.b, z.b)); rn = normalize(gn - (rg - gn * dot(rg, gn))); }
        holds = clamp(holds + smoothstep(0.45, 0.2, grit) * beside * 0.5 * smoothstep(-0.1, 0.5, gn.y), 0.0, 1.0); float lichen = smoothstep(0.55, 0.75, texture2D(uNoise, (vG.xy + vG.zx * 0.7) * 0.5 + vColor.b * 3.0).g * 0.8 + grit * 0.25);
        vec3 crag = mix(stone(rh, rt, vG) * vec3(0.44, 0.47, 0.44) * (0.45 + grit * 1.1), vec3(0.20, 0.22, 0.15), lichen * 0.45); crag = mix(crag, green * (0.55 + grit * 0.7), holds * 0.92); col = mix(col, crag, bare);
        vec2 bump = vec2(tuft - texture2D(uNoise, p * 2.9 + small * 0.15 + vec2(0.02, 0.0)).r * 0.55 - texture2D(uNoise, p.yx * 7.3 + vec2(0.0, 0.02)).g * 0.45, tuft - texture2D(uNoise, p * 2.9 + small * 0.15 + vec2(0.0, 0.02)).r * 0.55 - texture2D(uNoise, p.yx * 7.3 + vec2(0.02, 0.0)).g * 0.45) * near * moss * 1.8;
        vec3 fn = normalize(gn - vec3(lean.x, 0.0, lean.y) * (1.0 - moss * 0.6) - vec3(bump.x, 0.0, bump.y) - pit); gN = normalize(mix(fn, mix(rn, gn, holds * 0.25), bare)); diffuseColor.rgb = col * vColor.r;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.93, 0.36, gWet * smoothstep(0.5, 0.95, gN.y));')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);');
  };
  mat.customProgramCacheKey = () => 'cedar ground'; return mat;
}

/** The ground people see from close by, in blocks, and the hills all round it in one piece. */
export function groundMeshes(land: Land, mat: THREE.Material): { group: THREE.Group; see(eye: THREE.Vector3): void } {
  const out = new THREE.Group(), near: { mesh: THREE.Mesh; ball: THREE.Sphere; fine: THREE.BufferGeometry; rough: THREE.BufferGeometry }[] = [], rest: THREE.BufferGeometry[] = [], step = 28, { cols, rows, cell, bounds } = land;
  /** `skirt`: how far the rim hangs down, so that no gap opens beside a block with other steps. */
  const patch = (nx: number, nz: number, x0: number, z0: number, c: number, y: (x: number, z: number) => number, skip?: (x: number, z: number) => boolean, skirt = 0): THREE.BufferGeometry => {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], w = nx + 3, H = new Float32Array(w * (nz + 3)); for (let j = 0; j < nz + 3; j++) for (let i = 0; i < w; i++) H[j * w + i] = y(x0 + (i - 1) * c, z0 + (j - 1) * c);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * c, z = z0 + j * c, k = (j + 1) * w + i + 1, h = H[k], dx = (H[k + 1] - H[k - 1]) / (2 * c), dz = (H[k + w] - H[k - w]) / (2 * c), l = Math.hypot(dx, dz, 1), wide = Math.max(2, c), low = (y(x + wide * 2, z) + y(x - wide * 2, z) + y(x, z + wide * 2) + y(x, z - wide * 2)) / 4 - h, dent = (H[k + 1] + H[k - 1] + H[k + w] + H[k - w]) / 4 - h; pos.push(x, h, z); nor.push(-dx / l, 1 / l, -dz / l); col.push(lerp(1.05, 0.62, smooth(-0.2, 1.6, low)) * (c < 1 ? lerp(1.12, 0.66, smooth(-0.02, 0.03, dent)) : 1), 0, 0); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (skip?.(x0 + (i + 0.5) * c, z0 + (j + 0.5) * c)) continue; const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    if (skirt) { const rim: number[] = []; for (let i = 0; i <= nx; i++) rim.push(i); for (let j = 1; j <= nz; j++) rim.push(j * (nx + 1) + nx); for (let i = nx - 1; i >= 0; i--) rim.push(nz * (nx + 1) + i); for (let j = nz - 1; j >= 0; j--) rim.push(j * (nx + 1)); const from = pos.length / 3; for (const a of rim) { pos.push(pos[a * 3], pos[a * 3 + 1] - skirt, pos[a * 3 + 2]); nor.push(nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2]); col.push(col[a * 3], 0, 0); } for (let q = 0; q < rim.length - 1; q++) idx.push(rim[q], rim[q + 1], from + q, rim[q + 1], from + q + 1, from + q); }
    const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  }, lay = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.noShadow = true; out.add(m); return m; };
  // Along the path in steps of half a metre with everything feet have left there, but only near the eye; the rest in steps of two, as one mesh
  for (let j = 0; j < rows - 1; j += step) for (let i = 0; i < cols - 1; i += step) {
    const x0 = bounds.minX + i * cell, z0 = bounds.minZ + j * cell, nx = Math.min(step, cols - 1 - i), nz = Math.min(step, rows - 1 - j); let d = 1e9; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) d = Math.min(d, trailAt(x0 + (a / 4) * nx, z0 + (b / 4) * nz));
    if (d < 12) { const make = (c: number) => patch(nx / c, nz / c, x0, z0, c, (x, z) => land.at(x, z) + tinyAt(x, z), undefined, 0.5), fine = make(DETAIL.lite ? 1 : 0.5), rough = make(DETAIL.lite ? 2 : 1); together(fine, rough); near.push({ mesh: lay(fine), ball: fine.boundingSphere!, fine, rough }); } else rest.push(patch(nx / 2, nz / 2, x0, z0, 2, (x, z) => land.at(x, z), undefined, 0.5));
  }
  const known = new Map<number, number>(), y = (x: number, z: number) => { const k = Math.round(x) * 4096 + Math.round(z); let h = known.get(k); if (h === undefined) known.set(k, (h = heightAt(x, z) - (x > bounds.minX - 1 && x < bounds.maxX + 1 && z > bounds.minZ - 1 && z < bounds.maxZ + 1 ? 0.25 : 0))); return h; };
  lay(BufferGeometryUtils.mergeGeometries(rest)); rest.forEach((g) => g.dispose());
  lay(patch(52, 56, bounds.minX - 140, bounds.minZ - 160, 10, y, (x, z) => x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ));
  return { group: out, see(eye) { for (const { mesh, ball, fine, rough } of near) mesh.geometry = Math.hypot(ball.center.x - eye.x, ball.center.z - eye.z) < 27 ? fine : rough; } };
}

/** Stones the path has worn free, from a fist to a head: half sunk, never two alike. */
export function pebbles(land: Land, mat: THREE.Material): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [], r = seeded(505), many = DETAIL.lite ? 90 : 320;
  for (let i = 0, n = 0; i < 9000 && n < many; i++) {
    const wet = r() < 0.3, line = wet ? STREAM : TRAIL, k = (wet ? 2 : 0) + Math.floor(r() * (line.length - (wet ? 5 : 1))), t = r(), x = lerp(line[k][0], line[k + 1][0], t) + (r() - 0.5) * (wet ? 7 : 6), z = lerp(line[k][1], line[k + 1][1], t) + (r() - 0.5) * (wet ? 7 : 6), d = trailAt(x, z); if (z > PLATFORM.z0 - 1.2 || (!wet && noise(x * 0.4, z * 0.4) < 0.42 + 0.2 * smooth(1.2, 0.2, d))) continue;
    const q = 0.028 + r() ** 3 * (wet ? 0.22 : d > 1.3 ? 0.17 : 0.055), g = new THREE.IcosahedronGeometry(1, q > 0.09 && !DETAIL.lite ? 2 : 1), p = g.attributes.position, s = r() * 90, c = new Float32Array(p.count * 3), flat = 0.5 + r() * 0.3, long = 0.8 + r() * 0.6, a = r() * 6.28, y = land.at(x, z) + tinyAt(x, z);
    for (let v = 0; v < p.count; v++) { const X = p.getX(v), Y = p.getY(v), Z = p.getZ(v), w = q * (0.78 + 0.5 * noise(X * 1.6 + s, Z * 1.6 + Y * 1.3 + s)), h = Y * w * flat, u = X * w * long, e = Z * w; p.setXYZ(v, x + u * Math.cos(a) - e * Math.sin(a), y + h + q * flat * 0.18, z + u * Math.sin(a) + e * Math.cos(a)); c[v * 3] = lerp(0.55, 1.05, smooth(-0.6, 0.5, Y)); c[v * 3 + 1] = 1; c[v * 3 + 2] = s % 1; }
    g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const w = BufferGeometryUtils.mergeVertices(g, 1e-4); w.computeVertexNormals(); parts.push(w); n++;
  }
  const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts), mat); m.receiveShadow = true; m.userData.noShadow = true; return m;
}

/** Rocks that serve as cover, and smaller ones along the stream and the path. */
export function rockMesh(land: Land, mat: THREE.Material): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [], s = new Sculpt(), r = seeded(71); s.bare = true;
  const put = (x: number, z: number, w: number, h: number, d: number, seed: number, deep: number) => crag(s, (g) => { g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new Float32Array(n * 3), old = g.attributes.color; for (let i = 0; i < n; i++) { c[i * 3] = old ? old.getX(i) : 1; c[i * 3 + 1] = 1; c[i * 3 + 2] = old ? old.getZ(i) : (seed * 0.37) % 1; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.translate(0, land.at(x, z) - deep, 0); if (!g.attributes.normal) g.computeVertexNormals(); parts.push(g.index ? g.toNonIndexed() : g); }, x, z, w, h, d, seed, h > 1.6);
  ROCKS.forEach(([x, z, w, h, d], i) => put(x, z, w, h + 0.08, d, i + 3, 0.08));
  for (let i = 0, n = 0; i < 900 && n < (DETAIL.lite ? 30 : 74); i++) { const by = r() < 0.55, k = Math.floor(r() * 9), a = by ? STREAM[3 + Math.floor(r() * 6)] : TRAIL[k], b = by ? STREAM[4 + Math.floor(r() * 5)] : TRAIL[k + 1], t = r(), x = lerp(a[0], b[0], t) + (r() - 0.5) * (by ? 9 : 14), z = lerp(a[1], b[1], t) + (r() - 0.5) * (by ? 9 : 14); if (insideAt(x, z) > -0.8 || Math.abs(x) > 90 || Math.abs(z - RAILS.z) < 5) continue; const q = 0.5 + r() * r() * (by ? 1.8 : 1.5); put(x, z, q * 1.3, q * 0.8, q, 40 + i, q * 0.16); n++; }
  const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts), mat); m.receiveShadow = true; return m;
}

// ---- Water -------------------------------------------------------------------------------------------------------
/** The stream, and the fall where it goes over the ledge: one strip laid over the ground. */
export function streamMesh(air: Storm, land: Land): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(STREAM.map(([x, z, y]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), n = DETAIL.lite ? 150 : 320, m = 8, pos: number[] = [], flow: number[] = [], idx: number[] = [], p = new THREE.Vector3(), t = new THREE.Vector3(); let last = 1e9;
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p); curve.getTangentAt(i / n, t); const l = Math.hypot(t.x, t.z) || 1, sx = -t.z / l, sz = t.x / l, drop = smooth(0.25, 0.9, -t.y), wide = lerp(2.5 + 0.7 * Math.sin(i * 0.21), 2.1, drop), y = Math.min(last, Math.max(p.y + 0.1, land.at(p.x, p.z) + 0.34)); last = y;
    for (let j = 0; j <= m; j++) { const u = j / m - 0.5; pos.push(p.x + sx * u * wide * 2, y + drop * 0.5 * (1 - 4 * u * u), p.z + sz * u * wide * 2); flow.push((i / n) * curve.getLength(), u * 2, drop); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air },
    vertexShader: 'attribute vec3 aFlow; varying vec3 vF, vP, vN; void main() { vF = aFlow; vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vF, vP, vN; uniform sampler2D uNoise; uniform float uTime, uThick, uFlash; uniform vec3 uFog, uMoon; ${FOG}
      void main() {
        float fall = vF.z, run = mix(0.55, 5.5, fall); vec2 a = vec2(vF.x * 0.10 - uTime * run * 0.10, vF.y * 0.22), b = vec2(vF.x * 0.23 - uTime * run * 0.21, vF.y * 0.5 + 0.3); vec3 q = texture2D(uNoise, a).rgb, w = texture2D(uNoise, b).rgb;
        vec2 lean = (vec2(q.r, w.g) - 0.5) * 0.85; vec3 eye = normalize(cameraPosition - vP), n = normalize(vec3(lean.x, 1.6, lean.y)); float face = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 4.0);
        float threads = texture2D(uNoise, vec2(vF.x * 0.035 - uTime * 0.42, vF.y * 1.9)).r * 0.6 + texture2D(uNoise, vec2(vF.x * 0.08 - uTime * 0.7, vF.y * 4.3 + 0.2)).g * 0.5;
        float bank = smoothstep(0.62, 1.0, abs(vF.y) + (q.g - 0.5) * 0.4), white = max(smoothstep(0.34, 0.72, threads) * fall, smoothstep(0.62, 0.80, q.r * 0.6 + w.r * 0.5 + bank * 0.10) * 0.6);
        vec3 sky = vec3(0.050, 0.066, 0.078) + vec3(0.9, 0.88, 1.1) * uFlash * 0.7; vec3 col = mix(vec3(0.010, 0.017, 0.016), sky * 1.3, 0.12 + 0.6 * face) + vec3(0.42, 0.52, 0.62) * pow(max(dot(reflect(-eye, n), uMoon), 0.0), 90.0);
        col = mix(col, vec3(0.20, 0.25, 0.28) * (0.8 + 2.4 * uFlash), white); float d = length(cameraPosition - vP);
        gl_FragColor = vec4(mix(col, uFog, fogOf(d)), (1.0 - smoothstep(mix(0.74, 0.5, fall), 1.0, abs(vF.y) + mix((q.b - 0.5) * 0.25, (threads - 0.55) * -0.55, fall))) * mix(0.9, 0.55 + 0.45 * white, fall));
      }` }));
  mesh.renderOrder = 1; mesh.userData.noShadow = true; return mesh;
}

// ---- Air ---------------------------------------------------------------------------------------------------------
/** Storm clouds, with the flash inside them. */
export function thunderSky(air: Storm): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(620, 28, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...air },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uTime, uFlash; uniform vec3 uFog, uMoon, uBolt; uniform sampler2D uNoise;
      float cloud(vec2 p) { return texture2D(uNoise, p).r * 0.55 + texture2D(uNoise, p * 2.7 + 0.31).r * 0.29 + texture2D(uNoise, p * 6.9 + 0.13).g * 0.16; }
      void main() {
        vec3 d = normalize(vP); float up = max(d.y, 0.0); vec2 p = d.xz / (up + 0.22) * 0.085 - uTime * vec2(0.0016, -0.0010); float bend = cloud(p * 0.6 + 0.4), n = cloud(p + bend * 0.035), under = cloud(p * 1.7 + 0.2 + n * 0.02);
        float body = smoothstep(0.36, 0.66, n), torn = smoothstep(0.50, 0.70, under), m = max(dot(d, uMoon), 0.0);
        // Behind the clouds a clear night with the moon in it; its light comes through where they are thin
        vec3 col = mix(vec3(0.062, 0.090, 0.116), vec3(0.021, 0.030, 0.037), body) * (0.6 + 0.6 * up); col *= 1.0 - 0.4 * torn; col += vec3(0.30, 0.38, 0.46) * (pow(m, 9.0) * 0.16 + pow(m, 60.0) * 0.55) * (1.0 - body * 0.82); col += vec3(0.95, 1.0, 1.05) * smoothstep(0.9988, 0.9992, m) * (1.0 - body) * 1.2;
        float to = max(dot(normalize(vec3(d.x, d.y * 0.6, d.z)), uBolt), 0.0); col += vec3(0.62, 0.58, 0.95) * uFlash * (0.10 + 0.9 * pow(to, 5.0)) * (0.25 + 0.9 * body - 0.35 * torn) * smoothstep(1.1, 0.0, up);
        gl_FragColor = vec4(mix(col, uFog * (1.0 + 2.2 * uFlash), smoothstep(0.10, -0.02, d.y)), 1.0);
      }` }));
  m.frustumCulled = false; m.renderOrder = -3; m.userData.noShadow = true; return m;
}

/** The lightning itself, far behind the hills. `strike` draws a new one. */
export class Bolt {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private pos = new Float32Array(180 * 18); private r = seeded(5);
  constructor(air: Storm) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); const e = new Float32Array(180 * 6); for (let i = 0; i < 180; i++) e.set([-1, 1, -1, -1, 1, 1], i * 6); g.setAttribute('aEdge', new THREE.BufferAttribute(e, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...air }, vertexShader: 'attribute float aEdge; varying float vE; void main() { vE = aEdge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vE; uniform float uFlash; void main() { float a = 1.0 - abs(vE); gl_FragColor = vec4(vec3(0.72, 0.68, 1.0) * (a * a * 1.1 + smoothstep(0.62, 0.9, a) * 2.2) * smoothstep(0.35, 0.9, uFlash), 1.0); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -2; this.mesh.userData.noShadow = true;
  }
  strike(dir: THREE.Vector3) {
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), far = 560, r = this.r; let n = 0; this.pos.fill(0);
    const run = (u: number, v: number, to: number, wide: number, deep: number) => { while (v > to && n < 180) { const nu = u + (r() - 0.5) * 26, nv = v - 8 - r() * 13; const at = (a: number, b: number, e: number) => [dir.x * far + side.x * (a + e * wide), b, dir.z * far + side.z * (a + e * wide)]; this.pos.set([...at(u, v, -1), ...at(u, v, 1), ...at(nu, nv, -1), ...at(nu, nv, -1), ...at(u, v, 1), ...at(nu, nv, 1)], n * 18); n++; if (deep < 2 && r() < 0.16) run(nu, nv, nv - 40 - r() * 70, wide * 0.45, deep + 1); u = nu; v = nv; } };
    run((r() - 0.5) * 60, 300, 30, 3.4, 0); this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

/** Fog that lies in the valley and over the water. The lightning shines through it. */
export function valleyMist(air: Storm, land: Land): THREE.Mesh {
  const r = seeded(63), list: number[][] = [], count = DETAIL.lite ? 20 : 46;
  for (let i = 0; i < count * 6 && list.length < count; i++) { const a = STREAM[4 + Math.floor(r() * 5)], b = STREAM[5 + Math.floor(r() * 4)], wet = r() < 0.55, x = wet ? lerp(a[0], b[0], r()) : -30 + r() * 150, z = wet ? lerp(a[1], b[1], r()) + (r() - 0.5) * 12 : -40 - r() * 130, y = land.at(x, z); if (y > 9 || x > 130 || trailAt(x, z) < 14) continue; list.push([x, y - 0.5, z, i, 20 + r() * 24, 3 + r() * 4.5, 0.17 + r() * 0.2]); }
  list.push([-29, -1.6, -105.6, 3, 11, 6, 0.55], [-27, -1.6, -104.4, 8, 14, 4.5, 0.5]); // Spray at the foot of the fall
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = list.length; g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(0, 4))), 4)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(4))), 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...air },
    vertexShader: `attribute vec4 aAt; attribute vec3 aSize; uniform float uTime; varying vec2 vP; varying float vA, vI, vK; void main() { vec3 base = aAt.xyz; base.x += sin(uTime * 0.04 + aAt.w * 2.1) * 3.0; vec3 to = base - cameraPosition; float d = length(to.xz); vec3 side = normalize(vec3(-to.z, 0.0, to.x)); vec3 p = base + side * position.x * aSize.x + vec3(0.0, position.y * aSize.y, 0.0); vP = vec2(position.x + 0.5, position.y); vI = aAt.w; vK = aSize.z; vA = smoothstep(7.0, 24.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uFlash; uniform vec3 uFog; varying vec2 vP; varying float vA, vI, vK; void main() { float n = texture2D(uNoise, vP * vec2(0.4, 0.16) + vec2(vI * 0.37 + uTime * 0.004, vI * 0.19)).r * 0.65 + texture2D(uNoise, vP * vec2(0.9, 0.4) + vec2(vI * 0.11 - uTime * 0.007, 0.3)).g * 0.45; vec2 q = (vP - vec2(0.5, 0.3)) * vec2(2.0, 1.6); float a = smoothstep(1.0, 0.1, length(q)) * smoothstep(0.30, 0.78, n) * smoothstep(0.0, 0.14, vP.y); gl_FragColor = vec4(vec3(0.060, 0.088, 0.092) * (1.0 + 1.5 * uFlash), a * vA * vK * 1.7); }` }));
  m.frustumCulled = false; m.renderOrder = 4; m.userData.noShadow = true; return m;
}

/** Fireflies over the ferns. They go dark in a flash, as real ones do. */
export function fireflies(air: Storm, land: Land): THREE.Points {
  const r = seeded(17), n = DETAIL.lite ? 60 : 150, at: number[] = [], who: number[] = []; while (at.length < n * 3) { const k = Math.floor(r() * (TRAIL.length - 1)), t = r(), x = lerp(TRAIL[k][0], TRAIL[k + 1][0], t) + (r() - 0.5) * 20, z = lerp(TRAIL[k][1], TRAIL[k + 1][1], t) + (r() - 0.5) * 20; at.push(x, land.at(x, z) + 0.4 + r() * 1.7, z); who.push(r() * 100); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aWho', new THREE.Float32BufferAttribute(who, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air }, vertexShader: 'attribute float aWho; uniform float uTime, uFlash; varying float vK; void main() { float t = uTime * 0.35 + aWho; vec3 p = position + vec3(sin(t * 1.3 + aWho), 0.45 * sin(t * 1.9), cos(t + aWho * 2.0)) * 0.9; vK = pow(max(0.0, sin(uTime * 1.1 + aWho * 7.0)), 3.0) * (1.0 - min(1.0, uFlash * 3.0)); vec4 mv = viewMatrix * vec4(p, 1.0); gl_PointSize = clamp(52.0 / max(0.5, -mv.z), 1.5, 26.0); gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying float vK; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vec3(0.85, 1.25, 0.25) * vK * (exp(-r * r * 22.0) * 2.4 + exp(-r * 4.5) * 0.22 * (1.0 - r)), 1.0); }' }));
  m.frustumCulled = false; m.renderOrder = 5; m.userData.noShadow = true; return m;
}

// ---- Trees and what grows under them -------------------------------------------------------------------------------
export function forest(renderer: THREE.WebGLRenderer, air: Storm, list: readonly Tree[]): THREE.Group {
  const out = new THREE.Group(), r = seeded(8), blocks = new Map<string, THREE.Matrix4[]>(), far: FarTree[] = [], mat = treeMaterial('green'), q = new THREE.Quaternion(), e = new THREE.Euler(); rustle(mat, air.uTime, 'cedar in the wind');
  const reach = DETAIL.lite ? 15 : 26, wide = DETAIL.lite ? 44 : 34;
  for (const t of list) {
    const k = r(), vary = r();
    if (t.kind < 0 || (!(t.tall && trailAt(t.x, t.z) < 13) && !(t.real && trailAt(t.x, t.z) < reach) && insideAt(t.x, t.z) < -8)) { if (t.kind >= 0 || trailAt(t.x, t.z) > reach) { far.push({ x: t.x, y: t.y, z: t.z, scale: t.scale, kind: [0, 1, 0, 2, 3, 1, 4][Math.floor(k * 7)], vary }); continue; } }
    const key = `${t.kind},${Math.floor(t.x / wide)},${Math.floor(t.z / wide)}`; (blocks.get(key) ?? blocks.set(key, []).get(key)!).push(new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromEuler(e.set((r() - 0.5) * 0.05, vary * 6.2832, (r() - 0.5) * 0.05)), new THREE.Vector3(1, 0.92 + r() * 0.18, 1).multiplyScalar(t.scale)));
  }
  const shapes = new Map<number, THREE.BufferGeometry>();
  for (const [key, l] of blocks) { const kind = Number(key.split(',')[0]); let g = shapes.get(kind); if (!g) shapes.set(kind, (g = cedarShape(kind < 0 ? TRUNKS.length - 1 : kind))); const m = new THREE.InstancedMesh(g, mat, l.length); l.forEach((x, j) => m.setMatrixAt(j, x)); thinFar(m, DETAIL.lite ? 9 : 17); out.add(m); }
  if (far.length) { const g = farShape(far.length), mat = farTreeMaterial(renderer, 'green'); rustleFar(mat, air.uTime, 'far cedar in the wind'); setFar(g, far); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.userData.noShadow = true; out.add(m); } return out;
}

/** Ferns and herbs along the path and round the hides: three plants, drawn many times. */
export function undergrowth(land: Land, air: Storm, free: (x: number, z: number) => boolean): { group: THREE.Group; see(eye: THREE.Vector3, feet: number): void } {
  const out = new THREE.Group(), r = seeded(44), top = (x: number, z: number) => land.at(x, z) + tinyAt(x, z);
  const lie = (x: number, z: number, k = 0.7) => { const n = land.normal(x, z); return { tiltX: n.z * k + (r() - 0.5) * 0.16, tiltZ: -n.x * k + (r() - 0.5) * 0.16 }; };
  const ferns: Tuft[] = [], most = DETAIL.lite ? 550 : 1150;
  for (let i = 0; i < 30000 && ferns.length < most; i++) {
    const k = Math.floor(r() * (TRAIL.length - 1)), t = r(), x = lerp(TRAIL[k][0], TRAIL[k + 1][0], t) + (r() - 0.5) * 24, z = lerp(TRAIL[k][1], TRAIL[k + 1][1], t) + (r() - 0.5) * 24, on = insideAt(x, z), d = trailAt(x, z); if (on > 0.55 || (on > -0.2 && r() < 0.8) || r() > 1.25 - d / 11 || z > 10.5 || streamAt(x, z).d < 2.2 || noise(x * 0.24 + 60, z * 0.24) < 0.42 || !free(x, z)) continue;
    // Low where the player looks out over it
    const front = Object.values(HIDES).some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 3); ferns.push({ kind: front || r() < 0.4 ? 1 : 0, x, y: top(x, z), z, size: (0.7 + r() * 0.6) * (front ? 0.7 : 1), turn: r() * 6.28, ...lie(x, z, 0.4) });
  }
  // Grass: as thick as `grassAt` says
  const tufts: Tuft[] = [], thin = DETAIL.lite ? 0.8 : 1; for (let a = BOUNDS.minX; a < BOUNDS.maxX; a += 4) for (let b = BOUNDS.minZ; b < BOUNDS.maxZ; b += 4) {
    if (trailAt(a + 2, b + 2) > 21 && ![LANDING, RELAY, ...TOWERS].some((c) => Math.hypot(a + 2 - c.x, b + 2 - c.z) < 24)) continue;
    BLADES.forEach(({ per }, kind) => { for (let i = 0, n = Math.round(per * 16 * thin); i < n; i++) { const x = a + r() * 4, z = b + r() * 4, k = grassAt(x, z, kind); if (r() > k || !free(x, z)) continue; const steep = land.normal(x, z).y; if (steep < 0.72) continue; tufts.push({ kind, x, y: top(x, z), z, size: (0.72 + r() * 0.55) * (0.65 + 0.35 * k), turn: r() * 6.28, ...lie(x, z) }); } });
  }
  const near = meadowAir(air.uTime, 27), wide = meadowAir(air.uTime, 46), grass = new Plants(BLADES.map((_, i) => tuftShape(i)), plantMaterial(near), tufts, near, BLADES.map((_, i) => tuftShape(i, true))), fern = new Plants([fernShape(0), fernShape(1)], plantMaterial(wide), ferns, wide, [fernShape(0, true), fernShape(1, true)]);
  out.add(grass.group, fern.group); return { group: out, see(eye, feet) { grass.see(eye, feet); fern.see(eye, feet); } };
}

/** Trunks that lie about: the one across the first hide, the piles in the yard. */
export function logs(land: Land): THREE.InstancedMesh {
  const list: THREE.Matrix4[] = [], roll = new THREE.Matrix4(), v = new THREE.Vector3(), lay = (x: number, y: number, z: number, len: number, k: number, along: THREE.Vector3, turn: number) => { const side = new THREE.Vector3(0, 1, 0).cross(along).normalize(), up = new THREE.Vector3().crossVectors(side, along), m = new THREE.Matrix4().makeBasis(side, along, up).multiply(roll.makeRotationY(turn)); m.scale(v.set(k / 0.34, len / 6, k / 0.34)); m.setPosition(x - along.x * len / 2, y, z - along.z * len / 2); list.push(m); };
  lay(CEDAR.x, land.at(CEDAR.x, CEDAR.z) + CEDAR.k * 0.86, CEDAR.z, CEDAR.len, CEDAR.k, new THREE.Vector3(-1, 0.015, 0.02).normalize(), 0.7); const mesh = new THREE.InstancedMesh(logShape(0.3), treeMaterial('green'), list.length); list.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.computeBoundingSphere(); return mesh;
}

// ---- Built things --------------------------------------------------------------------------------------------------
const STEEL = old(0.55), RUST = old(0.85), GREY = 0x59625f, WOOD: Surf = OLD_WOOD, PALE = 0xdfe7ee;
/** Sawn trunks in a pile, with stakes that hold them. */
export function pile(s: Sculpt, x: number, y: number, z: number, len: number, alongX: boolean, wide: number, seed: number) {
  const r = seeded(seed * 7 + 1), rows = wide > 3 ? 3 : 2; stand(s, x, z, alongX ? 0 : Math.PI / 2, () => {
    for (let j = 0; j < rows; j++) for (let i = 0; i < wide - j; i++) { const lz = (i - (wide - j - 1) / 2) * LOG * 2, ly = LOG + j * LOG * 1.72, k = LOG * (0.9 + r() * 0.1), l = len - r() * 0.35, o = (r() - 0.5) * 0.2, c = 0.75 + r() * 0.5; s.rod(SURF.bark, shade(0x57402f, c), o, ly, lz, k, l, { axis: 'x', seg: 18 }); for (const e of [-1, 1]) { s.rod(WOOD, shade(0xb8895a, c), o + e * l / 2, ly, lz, k * 0.9, 0.02, { axis: 'x', seg: 18 }); s.rod(WOOD, shade(0x8c5f38, c), o + e * (l / 2 + 0.011), ly, lz, k * 0.42, 0.006, { axis: 'x', seg: 14 }); if (i === 0 && j === 0) s.box(SURF.satin, 0x2f6fd0, o + e * (l / 2 + 0.014), ly + 0.08, lz + 0.06, 0.004, 0.09, 0.13, { r: 0.002 }); } }
    for (const e of [-1, 1]) for (const f of [-1, 1]) s.rod(STEEL, 0x6d5a3c, e * len * 0.33, pileHeight(wide) * 0.45, f * (wide * LOG + 0.05), 0.045, pileHeight(wide) * 0.95, { seg: 10 });
  }, y);
}

/** A lookout for one marksman: four legs, a floor with a wall round it, a roof, a ladder at the back, a lamp under the floor. It looks to the south-west, where the ridge is. */
export function tower(s: Sculpt, x: number, y: number, z: number, h: number, name: string) {
  stand(s, x, z, 0, () => {
    const L = 1.5, foot = 2.1, at = (a: number, b: number, t: number): V3 => [a * lerp(foot, L, t), t * h, b * lerp(foot, L, t)], bays = 4, C: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [a, b] of C) { bar(s, STEEL, GREY, at(a, b, 0), at(a, b, 1), 0.085, 0.075, 12); s.box(SURF.poured, 0x777d78, a * foot, 0.1, b * foot, 0.62, 0.42, 0.62, { r: 0.04 }); s.box(STEEL, 0x4a504e, a * foot, 0.33, b * foot, 0.34, 0.04, 0.34, { r: 0.01 }); }
    for (let i = 0; i < bays; i++) for (let k = 0; k < 4; k++) { const [a, b] = C[k], [c, d] = C[(k + 1) % 4], t0 = i / bays, t1 = (i + 1) / bays; bar(s, RUST, 0x6b655c, at(a, b, t0), at(c, d, t1), 0.026, 0.026, 7); bar(s, RUST, 0x6b655c, at(c, d, t0), at(a, b, t1), 0.026, 0.026, 7); bar(s, STEEL, GREY, at(a, b, t1), at(c, d, t1), 0.042, 0.042, 8); }
    // The nest: planks, and a wall of plates in Orison white with a slit of blue
    for (let i = 0; i < 9; i++) s.box(WOOD, shade(0x5e4a36, 0.8 + ((i * 37) % 10) * 0.04), -1.4 + i * 0.35, h - 0.05, 0, 0.33, 0.09, DECK.half * 2 + 0.1, { r: 0.012 }); for (const e of [-1, 1]) iron(s, STEEL, GREY, [e * 1.5, h - 0.18, -1.6], [e * 1.5, h - 0.18, 1.6], 0.16, 'I');
    for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) { const a = k * Math.PI / 2, u = -1.03 + i * 1.03, c = Math.cos(a), q = Math.sin(a), px = c * u + q * DECK.half, pz = -q * u + c * DECK.half; s.box(SURF.armour, shade(PALE, 0.62 + ((i + k * 2) % 3) * 0.05), px, h + 0.5, pz, 1.0, 0.98, 0.05, { r: 0.02, ry: a }); s.box(SURF.satin, 0x2a62b8, px + q * 0.028, h + 0.82, pz + c * 0.028, 0.98, 0.07, 0.006, { ry: a, r: 0.002 }); }
    for (const [a, b] of C) bar(s, STEEL, GREY, [a * 1.52, h, b * 1.52], [a * 1.52, h + DECK.roof, b * 1.52], 0.05, 0.05, 10); s.box(STEEL, 0x4c5552, 0, h + DECK.roof + 0.05, 0, DECK.half * 2 + 0.7, 0.05, DECK.half * 2 + 0.7, { rx: 0.05, r: 0.01 }); for (let i = 0; i < 12; i++) s.box(STEEL, 0x59625f, -1.75 + i * 0.318, h + DECK.roof + 0.1, 0, 0.06, 0.05, DECK.half * 2 + 0.72, { rx: 0.05, r: 0.012 });
    for (const e of [-0.22, 0.22]) bar(s, STEEL, 0x7a7f78, [e, 0, -foot - 0.35], [e, h + 0.9, -L - 0.12], 0.024, 0.024, 7); for (let i = 1; i < h * 3; i++) { const t = i / (h * 3); s.rod(STEEL, 0x7a7f78, 0, t * h, lerp(-foot - 0.35, -L - 0.17, t), 0.014, 0.44, { axis: 'x', seg: 7 }); }
    s.box(SURF.satin, 0x23292c, 1.1, h + 1.12, -1.2, 0.34, 0.26, 0.24, { r: 0.03 }); hang(s, SURF.rubber, 0x101214, [1.2, h + 1.0, -1.3], [1.6, h * 0.5, -1.95], 0.4, 0.014); s.rod(SURF.metal, 0x30363a, 0, h - 0.24, 1.35, 0.17, 0.16, { top: 0.09, seg: 16 }); s.rod(SURF.glow, hdr(SODIUM, 3), 0, h - 0.33, 1.35, 0.11, 0.03, { seg: 14 });
    s.box(SURF.satin, 0xe8edf2, 0, h * 0.5, lerp(foot, L, 0.5) + 0.08, 1.5, 0.6, 0.03, { r: 0.01 }); lettering(s, name, 0.22, 0x1b3f86, { x: 0, y: h * 0.5, z: lerp(foot, L, 0.5) + 0.1 });
  }, y);
}

/** One big glazed insulator hanging in a frame, seen from far away as a cold blue light. Returned on its own, because it breaks. */
export function glassShape(): THREE.BufferGeometry { const pts: [number, number][] = [[0.001, -0.62]]; for (let i = 0; i < 5; i++) { const y = -0.5 + i * 0.23; pts.push([0.11, y - 0.05], [0.36 - Math.abs(i - 2) * 0.03, y], [0.33 - Math.abs(i - 2) * 0.03, y + 0.05], [0.11, y + 0.1]); } pts.push([0.001, 0.62]); const g = spun(pts, 26); g.computeVertexNormals(); return g; }
export function glassMaterial(air: Storm): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { ...air }, vertexShader: 'varying vec3 vN, vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying vec3 vN, vP; uniform float uTime, uThick, uFlash; uniform vec3 uFog; ${FOG} void main() { vec3 e = normalize(cameraPosition - vP), n = normalize(vN); float f = pow(1.0 - min(abs(dot(e, n)), 1.0), 2.0), beat = 0.75 + 0.25 * sin(uTime * 2.4 + vP.x); vec3 c = vec3(0.10, 0.50, 0.95) * (0.55 + 1.9 * f) * beat + vec3(0.8, 0.9, 1.1) * pow(max(dot(reflect(-e, n), normalize(vec3(-0.4, 0.8, 0.5))), 0.0), 40.0) * (0.8 + 3.0 * uFlash); gl_FragColor = vec4(mix(c, uFog, fogOf(length(cameraPosition - vP)) * 0.5), 1.0); }` });
}

/** The station on the cliff: a low hut, a mast, and three frames that hold the glasses. */
export function relay(s: Sculpt, glasses: readonly (readonly [number, number, number])[]) {
  const y = RELAY.y; stand(s, HUT.x, HUT.z, 0, () => {
    const { w, h, d } = HUT, z = d / 2; s.box(SURF.poured, 0x6d746f, 0, h / 2, 0, w, h, d, { r: 0.05 }); s.box(SURF.poured, 0x4d5450, 0, h + 0.1, 0, w + 0.5, 0.24, d + 0.5, { r: 0.04 }); s.box(SURF.armour, shade(PALE, 0.72), 0, 2.45, z + 0.03, w - 0.1, 0.62, 0.05, { r: 0.02 }); s.box(SURF.satin, 0x2a62b8, 0, 2.08, z + 0.03, w - 0.1, 0.07, 0.03); lettering(s, 'ORISON', 0.36, 0x1b3f86, { x: -1.6, y: 2.45, z: z + 0.06 }); lettering(s, '中継所', 0.34, 0x1b3f86, { x: 1.7, y: 2.45, z: z + 0.06 }, { jp: true });
    s.box(SURF.satin, 0x39423f, -2.1, 1.02, z + 0.03, 1.0, 2.04, 0.07, { r: 0.02 }); s.box(SURF.metal, 0x9aa3a6, -1.72, 1.0, z + 0.09, 0.05, 0.2, 0.05, { r: 0.012 }); for (const x of [0.3, 2.1]) { s.box(SURF.metal, 0x3a4244, x, 1.3, z + 0.03, 1.36, 0.8, 0.07, { r: 0.02 }); s.box(SURF.glow, hdr('#ffb066', 0.9), x, 1.3, z + 0.06, 1.2, 0.64, 0.02); for (const k of [-0.2, 0.2]) s.box(SURF.metal, 0x2c3335, x + k, 1.3, z + 0.075, 0.04, 0.66, 0.02); }
    for (const e of [-1, 1]) { s.box(SURF.satin, 0x717a78, e * 2.6, h + 0.5, -0.6, 0.9, 0.56, 0.7, { r: 0.05 }); for (let i = 0; i < 5; i++) s.box(SURF.rubber, 0x14181a, e * 2.6, h + 0.32 + i * 0.09, -0.24, 0.74, 0.03, 0.02); } warning(s, { x: 3.0, y: 1.3, z: z + 0.04 }, 0.42, '危険', 'DANGER');
  }, y);
  stand(s, MAST.x, MAST.z, 0, () => {
    const { h } = MAST, w = (t: number) => lerp(0.62, 0.16, t), C: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]], n = 9; s.box(SURF.poured, 0x747a75, 0, 0.12, 0, 1.7, 0.5, 1.7, { r: 0.04 });
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const [a, b] = C[k], [c, d] = C[(k + 1) % 4], t0 = i / n, t1 = (i + 1) / n, p = (u: number, v: number, t: number): V3 => [u * w(t), t * h, v * w(t)], tone = i % 2 ? 0xb23a2c : 0xc9d0d4; bar(s, STEEL, tone, p(a, b, t0), p(a, b, t1), 0.04, 0.036, 8); bar(s, STEEL, tone, p(a, b, t0), p(c, d, t1), 0.018, 0.018, 6); }
    s.rod(SURF.metal, 0xc7cfda, 0, h + 1.2, 0, 0.035, 2.4, { top: 0.015, seg: 8 }); for (const [t, a] of [[0.62, 0.4], [0.78, 2.6]] as const) { s.rod(SURF.satin, 0xd3d9e3, Math.cos(a) * 0.6, h * t, Math.sin(a) * 0.6 + 0.2, 0.44, 0.2, { axis: 'z', seg: 26 }); s.rod(SURF.satin, 0x9aa4ae, Math.cos(a) * 0.6, h * t, Math.sin(a) * 0.6 + 0.32, 0.36, 0.05, { axis: 'z', seg: 26 }); }
  }, y);
  for (const [x, gy, gz] of glasses) stand(s, x, gz, 0, () => { const h = gy - y; for (const e of [-1, 1]) { bar(s, STEEL, GREY, [e * 0.95, 0, 0], [e * 0.6, h + 0.85, 0], 0.07, 0.06, 10); bar(s, STEEL, GREY, [e * 0.95, 0, -1.3], [e * 0.6, h + 0.75, 0], 0.045, 0.04, 8); s.box(SURF.poured, 0x777d78, e * 0.95, 0.05, -0.4, 0.5, 0.3, 1.9, { r: 0.04 }); } s.box(STEEL, 0x4a514f, 0, h + 0.85, 0, 1.5, 0.14, 0.16, { r: 0.02 }); s.rod(SURF.metal, 0x8a9296, 0, h + 0.7, 0, 0.05, 0.26, { seg: 12 }); s.rod(SURF.metal, 0x8a9296, 0, h - 0.7, 0, 0.06, 0.2, { seg: 12 }); }, y);
  for (let i = 0; i < glasses.length; i++) { const [x, gy, gz] = glasses[i]; rope(s, SURF.rubber, 0x0d0f11, [[x, gy - 0.78, gz], [x + 0.3, y + 1.4, gz - 1.6], [lerp(x, HUT.x, 0.5), y + 2.2, -194], [HUT.x + (i - 1) * 1.2, y + HUT.h + 0.1, HUT.z + 1.9]], 0.03); }
}

/** The bridge over the line: two legs, a walk with a rail, four lamps for the trains. */
export function gantry(s: Sculpt) {
  stand(s, GANTRY.x, GANTRY.z, 0, () => {
    const h = GANTRY.y - RAILS.y; for (const e of [-1, 1]) { for (const f of [-0.45, 0.45]) bar(s, STEEL, GREY, [f, 0, e * 4.6], [f, h, e * 4.6], 0.08, 0.08, 10); for (let i = 0; i < 6; i++) bar(s, STEEL, GREY, [i % 2 ? -0.45 : 0.45, (i / 6) * h, e * 4.6], [i % 2 ? 0.45 : -0.45, ((i + 1) / 6) * h, e * 4.6], 0.03, 0.03, 7); s.box(SURF.poured, 0x71776f, 0, 0.1, e * 4.6, 1.6, 0.5, 0.9, { r: 0.05 }); }
    for (const f of [-1, 1]) { iron(s, STEEL, GREY, [f * 0.95, h - 0.16, -4.6], [f * 0.95, h - 0.16, 4.6], 0.26, 'I', [f, 0, 0]); for (let i = 0; i <= 6; i++) s.rod(STEEL, 0x767d79, f * 0.98, h + 0.5, -4.4 + i * 1.466, 0.022, 1, { seg: 7 }); for (const y of [0.52, 0.98]) s.rod(STEEL, 0x767d79, f * 0.98, h + y, 0, 0.026, 9, { axis: 'z', seg: 8 }); s.box(STEEL, 0x59615e, f * 0.99, h + 0.42, 0, 0.03, 0.78, 8.9, { r: 0.008 }); }
    for (let i = 0; i < 16; i++) s.box(STEEL, 0x4a504e, 0, h - 0.02, -4.2 + i * 0.56, 1.9, 0.04, 0.5, { r: 0.008 });
    for (const [z, c] of [[-2.2, '#ff3a2a'], [2.2, '#37e08a']] as const) { s.box(SURF.satin, 0x15191b, -1.2, h - 0.75, z, 0.24, 1.05, 0.5, { r: 0.05 }); for (const k of [-0.24, 0.24]) { s.rod(SURF.satin, 0x0d1012, -1.38, h - 0.75 + k, z, 0.17, 0.2, { axis: 'x', seg: 18 }); s.rod(SURF.glow, k > 0 === (c === '#ff3a2a') ? hdr(c, 2.6) : 0x101010, -1.35, h - 0.75 + k, z, 0.13, 0.03, { axis: 'x', seg: 18 }); } }
  }, RAILS.y);
}

/** The halt: a platform of old concrete, one shelter, a name on a board, one lamp. */
export function halt(s: Sculpt) {
  const { x0, x1, z0, z1, y } = PLATFORM, mid = (x0 + x1) / 2, z = (z0 + z1) / 2, len = x1 - x0; stand(s, mid, z, 0, () => {
    const d = z1 - z0; s.box(SURF.poured, 0x5f665f, 0, -0.95, 0.2, len, 1.92, d - 0.5, { r: 0.03 }); s.box(SURF.poured, 0x7a817a, 0, -0.03, d / 2 - 0.35, len, 0.1, 0.62, { r: 0.03 }); s.box(SURF.satin, 0xb99a3a, 0, 0.026, d / 2 - 0.86, len, 0.006, 0.16); for (let i = 0; i < 12; i++) s.box(SURF.rubber, 0x2a2f2b, -len / 2 + (i + 0.5) * (len / 12), 0.012, 0.15, 0.03, 0.03, d - 0.7);
    // Shelter: posts of cedar, a back of boards, a roof with moss on it
    stand(s, -10, -1.1, 0, () => { for (const a of [-1.9, 1.9]) for (const b of [-0.9, 0.9]) s.box(OILED_OAK, 0x4d3828, a, 1.25, b, 0.16, 2.5, 0.16, { r: 0.02 }); for (let i = 0; i < 14; i++) s.box(OILED_OAK, shade(0x5b4230, 0.75 + ((i * 29) % 10) * 0.05), -1.82 + i * 0.28, 1.2, -0.96, 0.27, 2.2, 0.05, { r: 0.01 }); s.box(OILED_OAK, 0x6b4d35, 0, 0.46, -0.55, 3.2, 0.08, 0.5, { r: 0.02 }); for (const a of [-1.3, 1.3]) s.box(OILED_OAK, 0x4d3828, a, 0.22, -0.55, 0.1, 0.44, 0.42, { r: 0.015 }); s.box(OILED_OAK, 0x3c3a26, 0, 2.68, 0, 4.7, 0.12, 2.7, { rx: 0.14, r: 0.03 }); for (let i = 0; i < 9; i++) s.box(SURF.cloth, shade(0x44562a, 0.8 + ((i * 31) % 10) * 0.05), -2.05 + i * 0.51, 2.755, 0, 0.5, 0.05, 2.72, { rx: 0.14, r: 0.02 }); });
    stand(s, 3.6, -1.75, 0, () => { for (const e of [-1, 1]) s.box(OILED_OAK, 0x4d3828, e * 1.15, 0.95, 0, 0.12, 1.9, 0.12, { r: 0.015 }); s.box(SURF.satin, 0xe6e2d2, 0, 1.45, 0.02, 2.2, 0.8, 0.06, { r: 0.02 }); for (const [e, turn] of [[1, 0], [-1, Math.PI]] as const) { s.box(SURF.satin, 0x2f6b4a, 0, 1.16, 0.02 + e * 0.036, 2.18, 0.1, 0.01); lettering(s, '杉ノ谷', 0.34, 0x1c1c1a, { x: 0, y: 1.6, z: 0.02 + e * 0.04, ry: turn }, { jp: true }); lettering(s, 'SUGINOTANI', 0.12, 0x1c1c1a, { x: 0, y: 1.32, z: 0.02 + e * 0.04, ry: turn }); } });
    s.rod(STEEL, 0x3f4744, 8.5, 1.8, -1.6, 0.06, 3.6, { top: 0.045, seg: 12 }); bar(s, STEEL, 0x3f4744, [8.5, 3.5, -1.6], [8.5, 3.7, -0.7], 0.035, 0.03, 8); s.rod(SURF.metal, 0x39413f, 8.5, 3.62, -0.7, 0.26, 0.16, { top: 0.08, seg: 20 }); s.ball(SURF.glow, hdr('#ffbe78', 2.6), 8.5, 3.5, -0.7, 0.09);
  }, y);
}

/** Sleepers, rails and stones, from the west to beyond the signals. */
export function track(land: Land, mats: { model: THREE.Material }): THREE.Group {
  const out = new THREE.Group(), n = 380, tie = new Sculpt(); tie.bare = true; tie.box(WOOD, 0x4a3b2e, 0, 0.04, 0, 0.24, 0.16, 2.5, { r: 0.02 }); for (const e of [-1, 1]) { tie.box(STEEL, 0x564c42, 0, 0.135, e * 0.72, 0.2, 0.03, 0.32, { r: 0.006 }); bolts(tie, [[0.06, 0.155, e * 0.72 + 0.1], [-0.06, 0.155, e * 0.72 - 0.1]], 'y', 0.016); } tie.bake(); const g = tie.merge(), r = seeded(33), m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (let b = 0; b < n; b += 95) { const m = new THREE.InstancedMesh(g, mats.model, 95); for (let i = 0; i < 95; i++) { const x = -78 + (b + i) * 0.62; m.setMatrixAt(i, m4.compose(new THREE.Vector3(x, land.at(x, RAILS.z) + 0.02, RAILS.z), q.setFromEuler(e.set(0, (r() - 0.5) * 0.04, 0)), one)); } m.computeBoundingSphere(); m.userData.noShadow = true; m.receiveShadow = true; out.add(m); }
  const s = new Sculpt(); for (const k of [-1, 1]) { const y = land.at(20, RAILS.z) + 0.16; s.box(SURF.steel, 0x8d9296, 40, y + 0.13, RAILS.z + k * 0.72, 240, 0.035, 0.07, { r: 0.01 }); s.box(RUST, 0x5d4a3a, 40, y + 0.06, RAILS.z + k * 0.72, 240, 0.11, 0.02); s.box(RUST, 0x5d4a3a, 40, y + 0.01, RAILS.z + k * 0.72, 240, 0.02, 0.14); } out.add(s.build(mats.model)); return out;
}

/** A gate of old cedar where the path leaves the platform, and two stone lanterns. Somebody has lit them. */
export const LANTERNS = [[-12.6, -0.6], [-27.4, -30.8]] as const;
export function shrine(s: Sculpt, land: Land) {
  const x = -5.4, z = 7.4; stand(s, x, z, -0.7, () => { const red: Paint = 0x6d2c20; for (const e of [-1, 1]) { s.rod(PAINTED, red, e * 1.75, 1.7, 0, 0.17, 3.9, { top: 0.14, seg: 18 }); s.rod(SURF.poured, 0x6a6f68, e * 1.75, 0.08, 0, 0.27, 0.4, { top: 0.24, seg: 16 }); s.rod(PAINTED, 0x1d1a18, e * 1.75, 0.42, 0, 0.18, 0.3, { seg: 18 }); } s.box(PAINTED, red, 0, 2.75, 0, 4.3, 0.2, 0.16, { r: 0.02 }); s.box(PAINTED, red, 0, 3.42, 0, 4.7, 0.2, 0.24, { r: 0.03 }); s.box(PAINTED, 0x23201d, 0, 3.58, 0, 5.1, 0.14, 0.34, { r: 0.03 }); for (const e of [-1, 1]) s.box(PAINTED, 0x23201d, e * 2.42, 3.64, 0, 0.5, 0.13, 0.34, { r: 0.03, rz: e * 0.2 }); s.box(PAINTED, 0x3a2a20, 0, 3.08, 0, 0.34, 0.5, 0.1, { r: 0.02 });
    rope(s, SURF.webbing, 0xb8a878, [[-1.6, 2.62, 0.12], [-0.8, 2.42, 0.14], [0, 2.36, 0.14], [0.8, 2.42, 0.14], [1.6, 2.62, 0.12]], 0.05); for (const k of [-0.8, 0, 0.8]) for (let i = 0; i < 3; i++) s.box(SURF.cloth, 0xd9d6c8, k + (i % 2 ? 0.05 : -0.05), 2.26 - i * 0.13, 0.15 + i * 0.015, 0.11, 0.14, 0.006, { rz: i % 2 ? -0.3 : 0.3 }); }, land.at(x, z));
  for (const [lx, lz] of LANTERNS) stand(s, lx, lz, 0.4, () => { const c: Paint = 0x757b70; s.box(SURF.rock, c, 0, 0.1, 0, 0.7, 0.3, 0.7, { r: 0.05 }); s.rod(SURF.rock, c, 0, 0.6, 0, 0.15, 0.8, { top: 0.13, seg: 14 }); s.add(spun([[0.001, 0.98], [0.2, 1.0], [0.34, 1.1], [0.34, 1.16], [0.001, 1.18]], 6), SURF.rock, c); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; s.box(SURF.rock, c, Math.cos(a) * 0.2, 1.33, Math.sin(a) * 0.2, 0.09, 0.32, 0.09, { r: 0.015 }); } s.add(spun([[0.001, 1.48], [0.46, 1.5], [0.48, 1.56], [0.2, 1.74], [0.07, 1.8], [0.09, 1.9], [0.001, 2.0]], 6), SURF.rock, 0x5c6b4c); s.ball(SURF.glow, hdr('#ffb45e', 2.2), 0, 1.3, 0, 0.07, 0.11, 0.07); }, land.at(lx, lz));
}
