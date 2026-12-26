import * as THREE from 'three';
import type { Box } from '../world/Collision';
import { DETAIL } from '../world/detail';
import { PINES, pineShape, thinFar, treeMaterial } from '../world/forest';
import { lerp, seeded, smooth } from '../world/random';
import { canvas, texture } from '../world/textures';
import { LAND, MOON, SKY, swaying, type Air } from './mountainScenery';
import { noise, ridge } from './mountainShape';
import { DOWN, NORTH, PLATFORM, ROAD, STREAM_HALF, TRAIL, YARD, edgesAt, groundAt, inStream, streamZ, type Trunk } from './valleyShape';

/** The night down here: greener and thicker than on the mountain. */
export const DUSK = 0x162a36;
/** The painted map of the ground: corner, size in metres, points to the metre. */
const MAP = { x0: -30, z0: 10, w: 60, d: 360 }, K = 6;

/** What lies on the ground, painted once from the shape of the place and everything that stands on it. */
function paintGround(boxes: readonly Box[], trees: readonly Trunk[]) {
  const W = MAP.w * K, H = MAP.d * K, X = (x: number) => (x - MAP.x0) * K, Y = (z: number) => (MAP.z0 - z) * K, r = seeded(9);
  const sheet = () => { const [c, g] = canvas(W, H); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; return [c, g] as const; };
  const line = (g: CanvasRenderingContext2D, pts: readonly [number, number][], wide: number, color: string, off = 0) => {
    g.strokeStyle = color; g.lineWidth = wide * K; g.beginPath();
    pts.forEach(([x, z], i) => { const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, px = X(x - ((bz - az) / l) * off), py = Y(z + ((bx - ax) / l) * off); if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke();
  };
  const fine = (pts: readonly [number, number][], wave: number) => { const out: [number, number][] = []; for (let i = 1; i < pts.length; i++) for (let k = 0; k < 14; k++) { const t = k / 14, a = pts[Math.max(0, i - 2)], b = pts[i - 1], c = pts[i], d = pts[Math.min(pts.length - 1, i + 1)], q = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([q(0) + Math.sin(out.length * 0.3) * wave, q(1)]); } out.push(pts[pts.length - 1]); return out; };
  // One: mud of the road (red; its ruts are twice as deep), trodden snow (green), concrete (blue)
  const [one, g] = sheet(), road = fine(ROAD, 0.05);
  for (const [w, a] of [[6.4, 40], [5.2, 50]] as const) line(g, road, w, `rgb(${a},0,0)`);
  for (const [off, a] of [[-1.15, 80], [1.15, 80], [-0.72, 45], [1.5, 40], [-1.6, 40]] as const) line(g, road, 0.42, `rgb(${a},0,0)`, off);
  for (const [w, a] of [[1.9, 60], [1.2, 70], [0.7, 60]] as const) { line(g, fine(TRAIL, 0.14), w, `rgb(0,${a},0)`); line(g, fine(DOWN, 0.14), w, `rgb(0,${a},0)`); }
  g.fillStyle = 'rgb(0,0,255)'; g.fillRect(0, Y(YARD.z0), W, (YARD.z0 - YARD.z1) * K); g.fillRect(X(-26.4), Y(PLATFORM), 52.8 * K, 11 * K);
  // Two: needles where the crowns keep the snow off (red), wet (green), shade and damp at the foot of things (blue)
  const [two, q] = sheet();
  for (const t of trees) { const R = (1.7 + r() * 1.1) * t.scale * K, f = q.createRadialGradient(X(t.x), Y(t.z), R * 0.15, X(t.x), Y(t.z), R); f.addColorStop(0, 'rgba(255,0,150,.95)'); f.addColorStop(0.4, 'rgba(210,0,40,.8)'); f.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = f; q.beginPath(); q.ellipse(X(t.x), Y(t.z), R, R * (0.75 + r() * 0.4), r() * 3, 0, 7); q.fill(); }
  q.fillStyle = 'rgb(0,255,0)'; q.beginPath(); for (let x = MAP.x0; x <= MAP.x0 + MAP.w; x += 0.5) q.lineTo(X(x), Y(streamZ(x) + STREAM_HALF * 1.3)); for (let x = MAP.x0 + MAP.w; x >= MAP.x0; x -= 0.5) q.lineTo(X(x), Y(streamZ(x) - STREAM_HALF * 1.3)); q.fill();
  q.filter = `blur(${K * 0.4}px)`; q.fillStyle = 'rgb(60,0,210)';
  for (const b of boxes) if (b.bulletproof && b.minY < 0.25 && b.maxY > 0.35 && b.maxX - b.minX < 22 && b.maxZ - b.minZ < 22) q.fillRect(X(b.minX - 0.12), Y(b.maxZ + 0.12), (b.maxX - b.minX + 0.24) * K, (b.maxZ - b.minZ + 0.24) * K);
  q.filter = 'none';
  return [one, two].map((c) => { const t = texture(c, false, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; return t; });
}

let litter: THREE.Texture | null = null;
/** Brown needles, twigs, cones and dead leaves. Height in alpha. Made once and kept. */
function litterSheet(): THREE.Texture {
  if (litter) return litter;
  const S = 1024, [c, g] = canvas(S, S), r = seeded(61); g.fillStyle = '#1d150f'; g.fillRect(0, 0, S, S);
  const wrapped = (x: number, y: number, m: number, f: () => void) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox < -m || x + ox > S + m || y + oy < -m || y + oy > S + m) continue; g.save(); g.translate(x + ox, y + oy); f(); g.restore(); } };
  for (let i = 0; i < 90; i++) { const a = r() * 6.28, w = 60 + r() * 120, k = r(); wrapped(r() * S, r() * S, 200, () => { g.rotate(a); const f = g.createRadialGradient(0, 0, 0, 0, 0, w); f.addColorStop(0, k < 0.35 ? 'rgba(38,46,20,.5)' : k < 0.7 ? 'rgba(12,9,7,.5)' : 'rgba(62,42,26,.4)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(-w, -w, w * 2, w * 2); }); }
  const ink = ['#33231a', '#4a3222', '#62442c', '#7a5736', '#8d6a44', '#2a2b16']; g.lineCap = 'round';
  for (let i = 0; i < 15000; i++) { const a = r() * 6.28, l = 9 + r() * 15, t = Math.floor(i / 2600); g.strokeStyle = ink[Math.min(5, Math.floor(r() * (t + 1.6)))]; g.lineWidth = 1.1 + r() * 0.9; g.globalAlpha = 0.5 + r() * 0.5; wrapped(r() * S, r() * S, 26, () => { g.rotate(a); g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, (r() - 0.5) * 5, l / 2, 0); g.stroke(); }); }
  g.globalAlpha = 1;
  for (let i = 0; i < 130; i++) { const a = r() * 6.28, l = 30 + r() * 90, w = 2 + r() * 4; wrapped(r() * S, r() * S, 130, () => { g.rotate(a); g.strokeStyle = '#120c08'; g.lineWidth = w + 2.4; g.beginPath(); g.moveTo(-l / 2, 1.6); g.lineTo(l * 0.1, 3); g.lineTo(l / 2, -2); g.stroke(); g.strokeStyle = '#5c4632'; g.lineWidth = w; g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l * 0.1, 1.4); g.lineTo(l / 2, -3.4); g.stroke(); }); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.28; wrapped(r() * S, r() * S, 40, () => { g.rotate(a); g.fillStyle = '#0e0906'; g.beginPath(); g.ellipse(2, 3, 19, 12, 0, 0, 7); g.fill(); for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#6d4d31' : '#4a3321'; g.beginPath(); g.ellipse(-13 + k * 5, 0, 6, 11 - Math.abs(k - 2) * 1.8, 0, 0, 7); g.fill(); } }); }
  litter = texture(c, true, true); litter.anisotropy = 8; return litter;
}

function floorMaterial(air: Air, maps: THREE.Texture[]): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.7 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uOne: { value: maps[0] }, uTwo: { value: maps[1] }, uLitter: { value: litterSheet() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vG, vGN; uniform sampler2D uOne, uTwo, uLitter; float gSnow, gRough; vec3 gN; ${SKY(1)} ${LAND}
        float lum(vec3 c) { return dot(c, vec3(0.33)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = vG.xz; float far = length(vViewPosition), near = 1.0 - smoothstep(9.0, 24.0, far); vec3 gn = normalize(vGN), eye = normalize(cameraPosition - vG);
        vec2 mapUv = vec2((p.x - ${MAP.x0.toFixed(1)}) / ${MAP.w.toFixed(1)}, (${MAP.z0.toFixed(1)} - p.y) / ${MAP.d.toFixed(1)}); bool onMap = all(greaterThan(mapUv, vec2(0.002))) && all(lessThan(mapUv, vec2(0.998)));
        vec3 one = onMap ? texture2D(uOne, mapUv).rgb : vec3(0.0), two = onMap ? texture2D(uTwo, mapUv).rgb : vec3(0.0);
        vec2 slope; float high, crust; snowAt(p * 1.25, near, slope, high, crust); float big = texture2D(uNoise, p * 0.021).r, mid = texture2D(uNoise, p * 0.093 + 0.3).g, small = texture2D(uNoise, p * 0.41).b;
        // Needles and earth
        vec2 lu = p / 1.9, step1 = vec2(0.0016, 0.0); vec3 leaf = texture2D(uLitter, lu).rgb, leaf2 = texture2D(uLitter, p.yx / 5.3 + 0.4).rgb; leaf = mix(leaf, leaf2, 0.35) * (0.75 + mid * 0.7);
        vec2 lean = vec2(lum(texture2D(uLitter, lu + step1.xy).rgb) - lum(leaf), lum(texture2D(uLitter, lu + step1.yx).rgb) - lum(leaf)) * 5.0 * near;
        float moss = smoothstep(0.52, 0.68, mid * 0.7 + big * 0.4); leaf = mix(leaf, vec3(0.055, 0.085, 0.028) * (0.6 + small), moss * 0.6);
        // Snow lies where nothing holds it off, in patches with thin edges
        float cover = 1.02 - one.g * 0.34 - two.r * 0.95 - one.r * 1.25 - two.b * 0.18 + (big - 0.5) * 0.9 + (mid - 0.5) * 0.55 + (small - 0.5) * 0.25 + (high - 0.5) * 0.35;
        gSnow = smoothstep(0.42, 0.66, cover); float rim = smoothstep(0.36, 0.5, cover) * (1.0 - gSnow);
        vec3 snow = mix(vec3(0.60, 0.70, 0.84), vec3(0.86, 0.91, 0.97), clamp(high * 0.8 + big * 0.35, 0.0, 1.0));
        float tread = smoothstep(0.12, 0.6, one.g * 0.9 + (mid - 0.5) * 0.35 + (small - 0.5) * 0.3) * step(0.01, one.g); snow = mix(snow, vec3(0.30, 0.31, 0.33), tread * 0.85); snow = mix(snow, leaf * 1.4, smoothstep(0.55, 0.8, small) * 0.22 * (1.0 - big));
        // Mud: dark, wet in the ruts, with a skin of ice on the puddles
        float rut = smoothstep(0.52, 0.95, one.r + (small - 0.5) * 0.25), mud = smoothstep(0.12, 0.35, one.r + (mid - 0.5) * 0.2), pool = smoothstep(0.55, 0.72, rut * 0.6 + big * 0.5 + mid * 0.18);
        vec3 earth = mix(leaf, mix(vec3(0.066, 0.050, 0.038), vec3(0.030, 0.024, 0.020), rut) * (0.7 + small * 0.7), mud); earth *= 1.0 - two.b * 0.45;
        // Concrete slabs: joints, stains, cracks
        float slab = smoothstep(0.3, 0.7, one.b); vec2 j = abs(fract(p / 4.0) - 0.5) * 4.0; float joint = smoothstep(1.955, 1.985, max(j.x, j.y)), crack = smoothstep(0.55, 0.9, texture2D(uCracks, p / 9.0).r);
        vec2 id = floor(p / 4.0); vec3 stoneC = vec3(0.150, 0.155, 0.158) * (0.72 + 0.3 * sh(id) + (mid - 0.5) * 0.5) * (0.85 + small * 0.3); stoneC *= 1.0 - 0.75 * max(joint, crack) - two.b * 0.35; stoneC = mix(stoneC, vec3(0.075, 0.058, 0.042), smoothstep(0.62, 0.8, big) * 0.6);
        bool under = p.y < -215.0 && p.y > -262.6 && abs(p.x) < 19.2; // The hall has a roof
        float blown = under ? 0.0 : smoothstep(0.55, 0.78, big * 0.65 + mid * 0.4 + joint * 0.12 + two.b * 0.22 + (small - 0.5) * 0.25);
        gSnow = mix(gSnow, blown, slab); earth = mix(earth, stoneC, slab);
        vec3 col = mix(earth, snow, gSnow); col = mix(col, vec3(0.30, 0.36, 0.42), rim * 0.4 * (1.0 - slab));
        // The bed of the stream: dark stones under water
        float bed = smoothstep(0.4, 0.75, two.g + (small - 0.5) * 0.3), rh = 0.5, rt = 0.5; vec3 rg = vec3(0.0); if (bed > 0.0 || gn.y < 0.9) rockAt(vG, gn, rg, rh, rt);
        col = mix(col, stone(rh, rt, vG) * 0.42, bed); gSnow *= 1.0 - bed;
        float steep = smoothstep(0.86, 0.66, gn.y + (0.5 - rh) * 0.3); col = mix(col, stone(rh, rt, vG), steep); gSnow *= 1.0 - steep;
        vec2 dirt = slope * 0.35 * (1.0 - slab) + (texture2D(uSnow, p / 0.9).rg - 0.5) * mud * 1.6 * near; dirt.x += (smoothstep(0.55, 0.8, one.r) * 0.6) * (small - 0.5);
        slope = mix(mix(lean, dirt, max(mud, slab)), slope * (1.0 + tread), gSnow); float ice = pool * mud * (1.0 - gSnow); slope *= 1.0 - ice * 0.9;
        gN = normalize(gn - vec3(slope.x, 0.0, slope.y) * gn.y); gN = normalize(mix(gN, normalize(gn - (rg - gn * dot(rg, gn))), max(steep, bed * 0.7)));
        gRough = mix(mix(mix(0.92, 0.55, mud), 0.78, slab), 0.82 - crust * 0.2, gSnow); gRough = mix(gRough, 0.12, ice); gRough = mix(gRough, 0.4, bed); col = mix(col, vec3(0.016, 0.022, 0.028), ice * 0.8);
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `outgoingLight += vec3(0.85, 0.93, 1.0) * glitter(p, eye, far) * gSnow * (0.10 + 4.0 * dot(outgoingLight, vec3(0.33))) * step(0.7, far);\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'valley-floor';
  return Object.assign(mat, { held: [...maps] });
}

/** The ground in strips, so what is behind the player is not drawn. */
export function floorMesh(air: Air, boxes: readonly Box[], trees: readonly Trunk[]): THREE.Group {
  const xs: number[] = [], out = new THREE.Group(), mat = floorMaterial(air, paintGround(boxes, trees)), wide = DETAIL.lite ? 1.2 : 0.6, v = new THREE.Vector3();
  for (let x = -110; x < -32; x += 3.4) xs.push(x); for (let x = -32; x < 32; x += wide) xs.push(x); for (let x = 32; x <= 112; x += 3.4) xs.push(x);
  const strips: number[][] = []; for (let z = 34; z > NORTH - 8; z -= 32) { const n = DETAIL.lite ? 26 : 50; strips.push(Array.from({ length: n + 1 }, (_, i) => z - (i * 32) / n)); }
  const far: number[] = []; for (let z = strips[strips.length - 1].at(-1)!; z > NORTH - 120; z -= 4) far.push(z); strips.push(far);
  for (const zs of strips) {
    const n = xs.length, pos: number[] = [], nor: number[] = [], idx: number[] = [], e = 0.5;
    zs.forEach((z, j) => xs.forEach((x, i) => { pos.push(x, groundAt(x, z), z); v.set((groundAt(x - e, z) - groundAt(x + e, z)) / (2 * e), 1, (groundAt(x, z - e) - groundAt(x, z + e)) / (2 * e)).normalize(); nor.push(v.x, v.y, v.z); if (i < n - 1 && j < zs.length - 1) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.userData.noShadow = true; out.add(m);
  }
  return out;
}

/** The cliff they fell down: buttresses, gullies and ledges with snow on them, 110 m of it. For `rockMaterial`. */
export function cliffShape(): THREE.BufferGeometry {
  const cols = DETAIL.lite ? 70 : 150, rows = DETAIL.lite ? 56 : 120, pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    // Upright faces with set-backs between them, where the snow lies; buttresses and gullies run from top to bottom
    const x = lerp(-95, 95, i / cols), t = j / rows, y = -1 + t * (96 + 34 * ridge(x * 0.03 + 8, 2.2) + 16 * noise(x * 0.16, 4.4)) * (1 - 0.86 * smooth(34, 95, Math.abs(x) + 16 * (noise(x * 0.07, 6.1) - 0.5))), /* falls away to both sides */ side = Math.max(0, Math.abs(x) - 11), col0 = Math.floor((x + noise(x * 0.09, 3) * 9) / 7.5), jump = noise(col0 * 1.7, 9.3);
    const beds = y / 8.5 + jump * 1.6 + noise(x * 0.05, y * 0.03) * 1.2, up = Math.floor(beds) + smooth(0.72, 1, beds - Math.floor(beds)), but = ridge(x * 0.022 + 3, y * 0.006), fold = ridge(x * 0.085, y * 0.02 + 5), chip = noise(x * 0.42, y * 0.3);
    const z = 7.4 + up * 1.7 + t * 5 - side * 0.12 * (1 - t) + (jump - 0.5) * 4.5 * smooth(0, 0.08, t) + (1 - but) * 11 * smooth(0, 0.12, t) + (1 - fold) * 3.4 * smooth(0, 0.05, t) + (chip - 0.5) * 1.5 * smooth(0, 0.04, t);
    pos.push(x + (noise(x * 0.3, y * 0.3) - 0.5) * 1.2, y, z); col.push(0.55 + 0.4 * fold, 0, noise(x * 0.05, y * 0.04));
    if (i < cols && j < rows) { const a = j * (cols + 1) + i; idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Tall pines in blocks of 30 m, real trees all of them: the player walks among the trunks. */
export function pines(air: Air, list: readonly Trunk[]): THREE.Group {
  const out = new THREE.Group(), mat = swaying2(treeMaterial(), air), blocks = new Map<string, Trunk[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), r = seeded(3);
  for (const t of list) { const k = `${t.kind},${Math.floor(t.z / 30)},${t.x > 0 ? 1 : 0}`; (blocks.get(k) ?? blocks.set(k, []).get(k)!).push(t); }
  const shapes = Array.from({ length: PINES }, (_, i) => pineShape(i));
  for (const [k, l] of blocks) { const mesh = new THREE.InstancedMesh(shapes[Number(k[0])], mat, l.length); l.forEach((t, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q.setFromEuler(e.set((r() - 0.5) * 0.05, t.turn, (r() - 0.5) * 0.05)), new THREE.Vector3(t.scale, t.scale * (0.92 + r() * 0.16), t.scale)))); thinFar(mesh, DETAIL.lite ? 9 : 24); out.add(mesh); }
  return out;
}
const swaying2 = (mat: THREE.MeshStandardMaterial, air: Air) => { swaying(mat, air); return mat; };

/** Brambles, dead bracken and grass that came through the snow. Flat cards in clumps: one draw call for each block of ground. */
export function undergrowth(air: Air, keep: (x: number, z: number) => boolean, count: number): THREE.Group {
  const S = 512, [c, g] = canvas(S, S), r = seeded(17), out = new THREE.Group(); g.lineCap = 'round';
  const frond = (x: number, y: number, a: number, len: number, ink: string, snow: boolean) => { // Bracken: a bent stem with leaflets that shorten towards the tip
    let px = x, py = y; for (let i = 0; i < 22; i++) { const t = i / 22, nx = px + Math.cos(a) * (len / 22), ny = py + Math.sin(a) * (len / 22); g.strokeStyle = ink; g.lineWidth = 3.2 * (1 - t) + 0.8; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      if (i > 3) for (const s of [-1, 1]) { const l = (1 - t) * 34 * Math.sin(Math.min(1, t * 3) * 1.57), b = a + s * 1.15; g.lineWidth = 3.4 * (1 - t) + 1.2; g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo(nx + Math.cos(b) * l * 0.6, ny + Math.sin(b) * l * 0.6, nx + Math.cos(b + s * 0.3) * l, ny + Math.sin(b + s * 0.3) * l + l * 0.25); g.stroke(); if (snow && r() < 0.5) { g.fillStyle = '#c8d8ee'; g.beginPath(); g.ellipse(nx + Math.cos(b) * l * 0.5, ny + Math.sin(b) * l * 0.5 - 2, 6, 3, b, 0, 7); g.fill(); } }
      px = nx; py = ny; a += (a > -1.57 ? 1 : -1) * 0.055 * (0.5 + t); } };
  // Four pictures: bracken, bracken with snow, dry grass, thin twigs
  for (const [ox, oy, kind] of [[0, 0, 0], [256, 0, 1], [0, 256, 2], [256, 256, 3]] as const) {
    g.save(); g.beginPath(); g.rect(ox + 2, oy + 2, 252, 252); g.clip();
    if (kind < 2) for (let i = 0; i < 9; i++) frond(ox + 128 + (r() - 0.5) * 34, oy + 252, -1.57 + (i - 4) * 0.27 + (r() - 0.5) * 0.12, 150 + r() * 70, ['#5a3a20', '#6e4a28', '#43301c', '#4d4a22'][i % 4], kind === 1);
    else if (kind === 2) for (let i = 0; i < 120; i++) { const x = ox + 128 + (r() - 0.5) * 130, l = 90 + r() * 130, b = (r() - 0.5) * 100; g.strokeStyle = ['#6f6238', '#8a7a4c', '#4e4a2a', '#a09064'][Math.floor(r() * 4)]; g.lineWidth = 1.4 + r() * 1.4; g.beginPath(); g.moveTo(x, oy + 254); g.quadraticCurveTo(x + b * 0.15, oy + 254 - l * 0.7, x + b, oy + 254 - l); g.stroke(); }
    else for (let i = 0; i < 16; i++) { let x = ox + 128 + (r() - 0.5) * 60, y = oy + 254, a = -1.57 + (r() - 0.5) * 0.9; g.strokeStyle = i % 3 ? '#2c211a' : '#48362a'; for (let k = 0; k < 9; k++) { g.lineWidth = 4 - k * 0.38; g.beginPath(); g.moveTo(x, y); x += Math.cos(a) * 24; y += Math.sin(a) * 24; g.lineTo(x, y); g.stroke(); if (r() < 0.6) { const b = a + (r() < 0.5 ? -0.7 : 0.7); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 30, y + Math.sin(b) * 30); g.stroke(); } a += (r() - 0.5) * 0.35; } }
    g.restore();
  }
  const tex = texture(c, true, true); tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 });
  mat.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'); }; mat.customProgramCacheKey = () => 'undergrowth'; // Lit from above on both sides, as the ground is
  const blocks = new Map<string, { p: number[]; n: number[]; u: number[]; i: number[] }>();
  for (let i = 0, n = 0; n < count && i < count * 12; i++) {
    const z = SOUTHMOST - r() * (SOUTHMOST - NORTH), { west, east } = edgesAt(z), x = lerp(west - 7, east + 7, r()); if (!keep(x, z) || noise(x * 0.16 + 5, z * 0.16) < 0.38) continue; n++;
    const kind = noise(x * 0.07, z * 0.07 + 8) < 0.5 ? (r() < 0.6 ? 0 : 1) : r() < 0.72 ? 2 : 3, w = (kind === 3 ? 0.55 : 0.42) * (0.7 + r() * 0.7), h = w * (kind === 2 ? 1.15 : 1.5), y = groundAt(x, z) - 0.05, a0 = r() * 3.14, key = `${Math.floor(z / 26)},${x > 0 ? 1 : 0}`, b = blocks.get(key) ?? blocks.set(key, { p: [], n: [], u: [], i: [] }).get(key)!;
    for (let k = 0; k < 3; k++) { const a = a0 + (k * Math.PI) / 3, dx = Math.cos(a) * w, dz = Math.sin(a) * w, at = b.p.length / 3, u = (kind % 2) / 2, v = kind < 2 ? 0.5 : 0, lx = Math.sin(a) * w * 0.35 * (k - 1), lz = -Math.cos(a) * w * 0.35 * (k - 1);
      b.p.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx + lx, y + h, z + dz + lz, x - dx + lx, y + h, z - dz + lz); for (let q = 0; q < 4; q++) b.n.push(0, 1, 0); b.u.push(u + 0.006, v + 0.006, u + 0.494, v + 0.006, u + 0.494, v + 0.494, u + 0.006, v + 0.494); b.i.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  }
  for (const b of blocks.values()) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); q.setIndex(b.i); const m = new THREE.Mesh(q, mat); m.userData.noShadow = true; m.userData.until = 55; m.receiveShadow = true; out.add(m); }
  void air; return out;
}
const SOUTHMOST = 4;

/** Black water with the sky in it, broken where it runs over stones, with ice along both banks. */
export function streamMesh(air: Air): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = 90; let run = 0;
  for (let i = 0; i <= n; i++) { const x = lerp(-34, 34, i / n), z = streamZ(x), h = groundAt(x + 0, z) > 1 ? groundAt(x, z) + 0.2 : 0.015 + Math.max(0, Math.abs(x) - 22) * 0.02; run += 0.75; for (const s of [-1, 0, 1]) { pos.push(x, h, z + s * STREAM_HALF * 1.12); uv.push(run, s); } if (i < n) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air },
    vertexShader: 'varying vec3 vW; varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vW; varying vec2 vUv; varying float vD; uniform float uThick; ${SKY(1)}
      void main() {
        vec2 q = vec2(vUv.x * 0.16 - uTime * 0.16, vUv.y * 0.33); vec3 a = texture2D(uNoise, q).rgb, b = texture2D(uNoise, q * vec2(2.3, 2.9) - vec2(uTime * 0.21, 0.1)).rgb, c = texture2D(uNoise, q * 6.1 - vec2(uTime * 0.5, 0.0)).rgb;
        vec2 tilt = (a.rg + b.rg * 0.8 + c.rg * 0.5 - 1.15) * 0.55; vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y)), eye = normalize(cameraPosition - vW), rd = reflect(-eye, n); rd.y = abs(rd.y);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(eye, n), 0.0), 5.0), glint = pow(max(dot(rd, uMoon), 0.0), 90.0) * 2.4;
        float edge = abs(vUv.y) + (texture2D(uNoise, vW.xz * 0.23).r - 0.5) * 0.7, ice = smoothstep(0.62, 0.70, edge), foam = smoothstep(0.60, 0.78, b.b * 0.6 + c.g * 0.5) * smoothstep(0.45, 0.62, texture2D(uNoise, vW.xz * 0.12 + 0.3).g);
        vec3 col = vec3(0.004, 0.012, 0.016) + skyLight(rd) * fres * 1.6 + vec3(0.7, 0.82, 1.0) * glint; col = mix(col, vec3(0.20, 0.27, 0.36), foam * 0.7); col = mix(col, vec3(0.17, 0.23, 0.31) * (0.7 + c.r * 0.7) + skyLight(rd) * 0.2, ice);
        float t = uThick * vD; col = mix(uFog, col, exp(-t * t)); gl_FragColor = vec4(col, mix(0.90, 0.95, ice) * smoothstep(1.02, 0.94, edge * 0.92));
      }`,
  })); m.userData.noShadow = true; m.renderOrder = 1; return m;
}

/** Fog lying between the trees, and moonlight that comes through the crowns. Soft pictures that face the player and thin out close to them. */
export class Mist {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(air: Air, banks: readonly { x: number; y: number; z: number; w: number; h: number; k: number; warm?: number; ray?: boolean }[]) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = banks.length;
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(banks.flatMap((b, i) => [b.x, b.y, b.z, i])), 4)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(banks.flatMap((b) => [b.w, b.h, b.k, b.ray ? 2 : b.warm ?? 0])), 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air },
      vertexShader: `attribute vec4 aAt, aSize; uniform float uTime; varying vec2 vP; varying vec4 vS; varying float vA, vI;
        void main() {
          vec3 base = aAt.xyz; bool ray = aSize.w > 1.5; if (!ray) base.x += sin(uTime * 0.05 + aAt.w * 2.1) * 2.0; vec3 to = base - cameraPosition; float d = length(to.xz); vec3 side = normalize(vec3(-to.z, 0.0, to.x)), up = ray ? vec3(${(-MOON.x / MOON.y).toFixed(3)}, -1.0, ${(-MOON.z / MOON.y).toFixed(3)}) * -1.0 : vec3(0.0, 1.0, 0.0);
          vec3 p = base + side * position.x * aSize.x + up * position.y * aSize.y; vP = vec2(position.x + 0.5, position.y); vS = aSize; vI = aAt.w; vA = smoothstep(2.0, 9.0, d) * (1.0 - smoothstep(38.0, 62.0, d)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 vP; varying vec4 vS; varying float vA, vI;
        void main() {
          float a;
          if (vS.w > 1.5) a = pow(max(0.0, sin(vP.x * 3.1416)), 1.5) * smoothstep(0.0, 0.2, vP.y) * smoothstep(1.0, 0.45, vP.y) * (0.6 + 0.8 * texture2D(uNoise, vec2(vP.x * 0.5 + vI * 0.13, uTime * 0.004)).r);
          else { float n = texture2D(uNoise, vP * vec2(0.35, 0.16) + vec2(vI * 0.37 + uTime * 0.006, vI * 0.19)).r * 0.65 + texture2D(uNoise, vP * vec2(0.8, 0.4) + vec2(vI * 0.11 - uTime * 0.009, 0.3)).g * 0.45; vec2 q = (vP - vec2(0.5, 0.35)) * vec2(2.0, 1.75); a = smoothstep(1.0, 0.1, length(q)) * smoothstep(0.32, 0.8, n) * smoothstep(0.0, 0.12, vP.y); }
          vec3 c = vS.w > 1.5 ? vec3(0.34, 0.46, 0.66) : mix(vec3(0.20, 0.30, 0.40), vec3(0.85, 0.48, 0.20), vS.w);
          gl_FragColor = vec4(c * a * vA * vS.z, 1.0);
        }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
}
/** Banks of fog and shafts of moonlight, wherever there is forest. */
export function mistSpots(count: number, rays: number) {
  const r = seeded(29), out: { x: number; y: number; z: number; w: number; h: number; k: number; ray?: boolean }[] = [];
  for (let i = 0; i < count; i++) { const z = 2 - r() * 340, hard = z < -152 && z > -264, { west, east } = edgesAt(z), x = hard ? (r() < 0.5 ? west - 3 - r() * 9 : east + 3 + r() * 9) : lerp(west - 12, east + 12, r()); out.push({ x, y: -0.2, z, w: 11 + r() * 13, h: 2.4 + r() * 3.4, k: 0.16 + r() * 0.17 }); }
  for (let i = 0; i < rays; i++) { const wood = r() < 0.62, z = wood ? -6 - r() * 72 : -266 - r() * 60, { west, east } = edgesAt(z); out.push({ x: lerp(west, east, r()), y: 0, z, w: 1.6 + r() * 3, h: 9 + r() * 4, k: 0.07 + r() * 0.09, ray: true }); }
  return out;
}
export const wadesAt = (x: number, z: number) => z < -48 && z > -61 && inStream(x, z) < 1.1;
