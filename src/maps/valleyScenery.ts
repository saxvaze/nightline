import * as THREE from 'three';
import type { Box } from '../world/Collision';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DETAIL } from '../world/detail';
import { PINES, logShape, pineShape, thinFar, treeMaterial } from '../world/forest';
import { clamp, lerp, seeded, smooth } from '../world/random';
import { relief, shattered, tiled } from '../world/relief';
import { canvas, texture } from '../world/textures';
import { BOOT, LAND, MOON, SKY, swaying, type Air } from './mountainScenery';
import { noise, ridge } from './mountainShape';
import { DOWN, NORTH, PLATFORM, ROAD, STREAM_HALF, TRAIL, YARD, edgesAt, groundAt, inStream, paved, streamZ, type Trunk } from './valleyShape';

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
  for (const t of trees) { const R = (1.45 + r() * 0.9) * t.scale * K, f = q.createRadialGradient(X(t.x), Y(t.z), R * 0.15, X(t.x), Y(t.z), R); f.addColorStop(0, 'rgba(235,0,110,.95)'); f.addColorStop(0.3, 'rgba(190,0,40,.8)'); f.addColorStop(0.65, 'rgba(90,0,8,.6)'); f.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = f; q.beginPath(); q.ellipse(X(t.x), Y(t.z), R, R * (0.75 + r() * 0.4), r() * 3, 0, 7); q.fill(); }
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

let soft: { snow: THREE.Texture; trodden: THREE.Texture } | null = null;
/**
 * Snow in a wood is not worked by the wind as on the mountain: it lies soft, dimpled by what the branches let fall.
 * `snow` covers 5 m, `trodden` 2.2 m: the same after many boots, all of them across one another.
 */
function softSnow() {
  if (soft) return soft;
  const N = DETAIL.lite ? 256 : 512, r = seeded(733), wide = tiled(3, 3, r), mid = tiled(7, 6, r), small = tiled(19, 21, r), grain = tiled(80, 80, r), fine = tiled(170, 170, r), pits = shattered(9, r), pits2 = shattered(21, r), size = new Float32Array(499).map(() => r());
  const snow = relief(N, 5, 0.14, (u, v) => {
    const [, a, x, y] = pits(u + mid(u, v) * 0.01, v), [, b, x2, y2] = pits2(u, v), pit = (id: number, d: number, k: number) => { const s = size[id % 499]; if (s > k) return 0; const R = 0.1 + s * 0.5, q = d / R; return q > 1.5 ? 0 : -Math.exp(-q * q * 2.2) * 0.6 * R + 0.12 * R * Math.exp(-(((q - 1) / 0.3) ** 2)); };
    const drop = pit(a, Math.hypot(x, y), 0.42) * 0.07 + pit(b, Math.hypot(x2, y2), 0.36) * 0.05;
    return [wide(u, v) * 0.05 + mid(u, v) * 0.018 + small(u, v) * 0.0045 + drop + grain(u, v) * 0.0016 + fine(u, v) * 0.0008, clamp(0.5 + grain(u, v) * 0.6 + drop * 8, 0, 1)];
  });
  const q = seeded(734), M = 64, soles: [number, number, number, number][] = Array.from({ length: M }, () => [q(), q(), q() * 6.283, 0.6 + q() * 0.4]), crumb = tiled(33, 33, q), crumb2 = tiled(90, 90, q), roll = tiled(5, 5, q);
  const trodden = relief(256, 2.2, 0.1, (u, v) => {
    let h = 0; for (const [x, y, a, k] of soles) { let dx = u - x, dy = v - y; dx -= Math.round(dx); dy -= Math.round(dy); if (dx * dx + dy * dy > 0.009) continue; const c = Math.cos(a), s = Math.sin(a), px = (dx * c + dy * s) * 2.2, py = (dy * c - dx * s) * 2.2, d = Math.hypot(px / 0.055, py / 0.15); h = Math.min(h, -0.024 * k * smooth(1.25, 0.55, d)) + 0.0018 * Math.exp(-(((d - 1.3) / 0.2) ** 2)); }
    return [h + roll(u, v) * 0.012 + crumb(u, v) * 0.005 + crumb2(u, v) * 0.0022, clamp(0.5 + h * 12, 0, 1)];
  });
  return (soft = { snow, trodden });
}

/** Boot prints, one for each half metre of ground: the patrol's from before, and the player's as they walk. */
export class Prints {
  readonly map: THREE.DataTexture; private w = MAP.w * 2; private h = MAP.d * 2; private data = new Uint8Array(this.w * this.h * 4); private last = new THREE.Vector2(1e9, 0); private right = false;
  constructor() {
    const r = seeded(88);
    for (const line of [TRAIL, DOWN]) for (const lane of [-0.95, -0.35, 0.3, 0.9]) { let k = 0, over = 0; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az), fx = (bx - ax) / l, fz = (bz - az) / l; for (let s = over; s < l; s += 0.62 + r() * 0.16, k++) { const side = lane * (1 + 0.4 * Math.sin(k * 0.13 + lane * 7)) + (k % 2 ? 0.11 : -0.11), back = lane > 0.2 && lane < 0.5; if (r() > 0.1) this.put(ax + fx * s - fz * side, az + fz * s + fx * side, Math.atan2(fx, -fz) + (back ? Math.PI : 0) + (r() - 0.5) * 0.3, k % 2 > 0); } over = r() * 0.4; } }
    // Somebody went off into the trees and came back, more than once
    for (let n = 0; n < 34; n++) { const line = r() < 0.7 ? TRAIL : DOWN, [x, z] = line[1 + Math.floor(r() * (line.length - 1))], side = r() < 0.5 ? -1 : 1, R = 3 + r() * 5, turn = 1 + r() * 3, a0 = side < 0 ? 0 : Math.PI; for (let a = 0, k = 0; a < turn; a += 0.7 / R, k++) { const e = R + (k % 2 ? 0.12 : -0.12); this.put(x + side * R + Math.cos(a0 + a) * e, z + Math.sin(a0 + a) * e, a0 + a + Math.PI + (r() - 0.5) * 0.2, k % 2 > 0); } }
    this.map = new THREE.DataTexture(this.data as Uint8Array<ArrayBuffer>, this.w, this.h); this.map.needsUpdate = true;
  }
  put(x: number, z: number, yaw: number, right: boolean) {
    const i = (x - MAP.x0) * 2, j = (MAP.z0 - z) * 2; if (i < 0 || j < 0 || i >= this.w || j >= this.h || paved(z) || inStream(x, z) < 1.4) return;
    this.data.set([(i % 1) * 255, (j % 1) * 255, ((((yaw / 6.2832) % 1) + 1) % 1) * 255, right ? 255 : 130], (Math.floor(j) * this.w + Math.floor(i)) * 4);
  }
  /** Follows somebody walking: `x`, `z` is where they are now. In the air nobody leaves a mark. */
  follow(x: number, z: number, grounded: boolean) {
    const dx = x - this.last.x, dz = z - this.last.y, d = Math.hypot(dx, dz); if (d < 0.74) return; this.last.set(x, z); if (d > 3 || !grounded) return;
    this.right = !this.right; const side = this.right ? 0.12 : -0.12; this.put(x - (dz / d) * side, z + (dx / d) * side, Math.atan2(dx, -dz) + side * 0.6, this.right); this.map.needsUpdate = true;
  }
}

function floorMaterial(air: Air, maps: THREE.Texture[], prints: Prints): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.7 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uOne: { value: maps[0] }, uTwo: { value: maps[1] }, uLitter: { value: litterSheet() }, uSoft: { value: softSnow().snow }, uTrodden: { value: softSnow().trodden }, uPrints: { value: prints.map } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeap; varying float vHeap; varying vec3 vG, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGN = normal; vHeap = aHeap;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vG, vGN; varying float vHeap; uniform sampler2D uOne, uTwo, uLitter, uSoft, uTrodden, uPrints; float gSnow, gRough; vec3 gN; ${SKY(1)} ${LAND} ${BOOT}
        float lum(vec3 c) { return dot(c, vec3(0.33)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = vG.xz; float far = length(vViewPosition), near = 1.0 - smoothstep(9.0, 24.0, far); vec3 gn = normalize(vGN), eye = normalize(cameraPosition - vG);
        vec2 mapUv = vec2((p.x - ${MAP.x0.toFixed(1)}) / ${MAP.w.toFixed(1)}, (${MAP.z0.toFixed(1)} - p.y) / ${MAP.d.toFixed(1)}); bool onMap = all(greaterThan(mapUv, vec2(0.002))) && all(lessThan(mapUv, vec2(0.998)));
        vec3 one = onMap ? texture2D(uOne, mapUv).rgb : vec3(0.0), two = onMap ? texture2D(uTwo, mapUv).rgb : vec3(0.0);
        // Soft snow at three sizes, turned against each other so that no pattern repeats in view
        const mat2 M = mat2(0.83, 0.558, -0.558, 0.83); vec4 sa = texture2D(uSoft, p / 5.0), sb = texture2D(uSoft, M * p / 17.0 + 0.37), sc = texture2D(uSoft, p.yx / 1.3 + 0.2);
        vec2 slope = slopeOf(sa) * 0.9 + slopeOf(sb) * M * 0.55 + slopeOf(sc).yx * 0.3 * near; float high = sa.b * 0.6 + sb.b * 0.4, crust = 0.35 + 0.4 * (sa.a - 0.5), sunk = 0.0; float big = texture2D(uNoise, p * 0.021).r, mid = texture2D(uNoise, p * 0.093 + 0.3).g, small = texture2D(uNoise, p * 0.41).b;
        // Needles and earth
        vec2 lu = p / 1.9, step1 = vec2(0.0016, 0.0); vec3 leaf = texture2D(uLitter, lu).rgb, leaf2 = texture2D(uLitter, p.yx / 5.3 + 0.4).rgb; leaf = mix(leaf, leaf2, 0.35) * (0.75 + mid * 0.7);
        vec2 lean = vec2(lum(texture2D(uLitter, lu + step1.xy).rgb) - lum(leaf), lum(texture2D(uLitter, lu + step1.yx).rgb) - lum(leaf)) * 5.0 * near;
        float moss = smoothstep(0.52, 0.68, mid * 0.7 + big * 0.4); leaf = mix(leaf, vec3(0.055, 0.085, 0.028) * (0.6 + small), moss * 0.6);
        // Snow lies where nothing holds it off, in patches with thin edges
        float heap = smoothstep(0.0, 0.85, vHeap), cover = 1.04 - one.g * 0.2 - two.r * 0.92 - one.r * 1.25 - two.b * 0.10 + (big - 0.5) * 0.7 + (mid - 0.5) * 0.6 + (small - 0.5) * 0.5 + (high - 0.5) * 0.5 + (lum(leaf2) - 0.08) * -1.2;
        cover = mix(cover, 1.4, heap * heap) + heap * 0.35; gSnow = smoothstep(0.34, 0.72, cover); float rim = smoothstep(0.30, 0.45, cover) * (1.0 - gSnow);
        vec3 snow = mix(vec3(0.60, 0.70, 0.84), vec3(0.86, 0.91, 0.97), clamp(high * 0.8 + big * 0.35, 0.0, 1.0));
        float tread = smoothstep(0.12, 0.6, one.g * 0.9 + (mid - 0.5) * 0.35 + (small - 0.5) * 0.3) * step(0.01, one.g) * (1.0 - heap); vec4 tr = texture2D(uTrodden, p / 2.2);
        slope = mix(slope, slope * 0.4 + slopeOf(tr) * (0.35 + 0.65 * near), tread); snow = mix(snow, vec3(0.47, 0.51, 0.57) * (0.72 + 0.5 * tr.b), tread * 0.75); snow = mix(snow, leaf * 1.4, smoothstep(0.66, 0.85, small) * 0.12 * (1.0 - big));
        if (near > 0.0 && onMap && one.b < 0.5 && vHeap < 0.3) { // Boot prints: the four cells around this point
          vec2 cell = (p - vec2(${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)})) * vec2(2.0, -2.0), base = floor(cell - 0.5);
          for (int i = 0; i < 4; i++) {
            vec2 c = base + vec2(float(i & 1), float(i >> 1)); vec4 t = texelFetch(uPrints, ivec2(c), 0); if (t.a < 0.1) continue;
            vec2 v = (cell - c - t.rg) * vec2(0.5, -0.5); float a = t.b * 6.2832, foot = t.a > 0.7 ? 1.0 : -1.0; vec2 f = vec2(sin(a), -cos(a)), sd = vec2(cos(a), sin(a));
            vec2 q = vec2(dot(v, sd), dot(v, f)); if (dot(q, q) > 0.05) continue; float h0 = boot(q, foot), hx = boot(q + vec2(0.006, 0.0), foot), hy = boot(q + vec2(0.0, 0.006), foot);
            slope = mix(slope, slope * 0.3, smoothstep(0.0, -0.02, h0)) + (sd * (hx - h0) + f * (hy - h0)) / 0.006 * near * 0.5; sunk += smoothstep(0.0, -0.03, h0) * near;
          }
        }
        snow *= mix(vec3(1.0), vec3(0.52, 0.62, 0.78), min(1.0, sunk) * 0.75);
        // Mud: dark, wet in the ruts, with a skin of ice on the puddles
        float rut = smoothstep(0.52, 0.95, one.r + (small - 0.5) * 0.25), mud = smoothstep(0.12, 0.35, one.r + (mid - 0.5) * 0.2), pool = smoothstep(0.55, 0.72, rut * 0.6 + big * 0.5 + mid * 0.18);
        vec3 earth = mix(leaf, mix(vec3(0.066, 0.050, 0.038), vec3(0.030, 0.024, 0.020), rut) * (0.7 + small * 0.7), mud); earth *= 1.0 - two.b * 0.45;
        // Concrete slabs: joints, stains, cracks
        float slab = smoothstep(0.3, 0.7, one.b); vec2 j = abs(fract(p / 4.0) - 0.5) * 4.0; float joint = smoothstep(1.955, 1.985, max(j.x, j.y)), crack = smoothstep(0.55, 0.9, texture2D(uCracks, p / 9.0).r);
        vec2 id = floor(p / 4.0); vec3 stoneC = vec3(0.150, 0.155, 0.158) * (0.72 + 0.3 * sh(id) + (mid - 0.5) * 0.5) * (0.85 + small * 0.3); stoneC *= 1.0 - 0.75 * max(joint, crack) - two.b * 0.35; stoneC = mix(stoneC, vec3(0.075, 0.058, 0.042), smoothstep(0.62, 0.8, big) * 0.6);
        bool under = p.y < -215.0 && p.y > -262.6 && abs(p.x) < 19.2; // The hall has a roof
        float blown = under ? 0.0 : smoothstep(0.50, 0.86, big * 0.55 + texture2D(uNoise, M * p * vec2(0.036, 0.20)).r * 0.5 + mid * 0.12 + joint * 0.12 + two.b * 0.25 + (small - 0.5) * 0.16);
        gSnow = mix(gSnow, blown, slab); earth = mix(earth, stoneC, slab);
        vec3 col = mix(earth, snow, gSnow); col = mix(col, vec3(0.30, 0.36, 0.42), rim * 0.4 * (1.0 - slab));
        // The bed of the stream: dark stones under water
        float bed = smoothstep(0.4, 0.75, two.g + (small - 0.5) * 0.3), rh = 0.5, rt = 0.5; vec3 rg = vec3(0.0); if (bed > 0.0 || gn.y < 0.9) rockAt(vG, gn, rg, rh, rt);
        // Light gathers in moving lines on the bottom, as under any running water
        if (bed > 0.0 && near > 0.0) { vec2 cu = p * vec2(0.34, 0.5) + vec2(uTime * 0.045, 0.0); float ca = texture2D(uNoise, cu).r, cb = texture2D(uNoise, cu * 1.7 - vec2(uTime * 0.03, 0.2)).g; ca = 1.0 - abs(ca + cb - 1.0) * 5.0; bed *= 1.0 - heap; rt += max(0.0, ca) * max(0.0, ca) * 0.5 * near; }
        bed *= 1.0 - heap; col = mix(col, stone(rh, rt, vG) * vec3(0.62, 0.66, 0.60), bed); gSnow *= 1.0 - bed;
        // The broken edge of the ice over the stream shows what is under the snow
        col = mix(col, vec3(0.20, 0.36, 0.46) * (0.7 + 0.5 * small), heap * smoothstep(0.75, 0.35, gn.y) * step(vG.y, 0.12)); float steep = smoothstep(0.86, 0.66, gn.y + (0.5 - rh) * 0.3) * (1.0 - heap); col = mix(col, stone(rh, rt, vG), steep); gSnow *= 1.0 - steep;
        vec2 dirt = slope * 0.35 * (1.0 - slab) + slopeOf(tr) * mud * 0.9 * near; dirt.x += (smoothstep(0.55, 0.8, one.r) * 0.6) * (small - 0.5);
        slope = mix(mix(lean, dirt, max(mud, slab)), slope, gSnow); float ice = pool * mud * (1.0 - gSnow); slope *= 1.0 - ice * 0.9;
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
export function floorMesh(air: Air, boxes: readonly Box[], trees: readonly Trunk[], prints: Prints, drifts: readonly THREE.BufferGeometry[]): THREE.Group {
  const xs: number[] = [], out = new THREE.Group(), mat = floorMaterial(air, paintGround(boxes, trees), prints), wide = DETAIL.lite ? 1.2 : 0.6, v = new THREE.Vector3();
  for (let x = -110; x < -32; x += 3.4) xs.push(x); for (let x = -32; x < 32; x += wide) xs.push(x); for (let x = 32; x <= 112; x += 3.4) xs.push(x);
  const strips: number[][] = []; for (let z = 34; z > NORTH - 8; z -= 32) { const n = DETAIL.lite ? 26 : 50; strips.push(Array.from({ length: n + 1 }, (_, i) => z - (i * 32) / n)); }
  const far: number[] = []; for (let z = strips[strips.length - 1].at(-1)!; z > NORTH - 120; z -= 4) far.push(z); strips.push(far);
  for (const zs of strips) {
    const n = xs.length, pos: number[] = [], nor: number[] = [], idx: number[] = [], e = 0.5;
    zs.forEach((z, j) => xs.forEach((x, i) => { pos.push(x, groundAt(x, z), z); v.set((groundAt(x - e, z) - groundAt(x + e, z)) / (2 * e), 1, (groundAt(x, z - e) - groundAt(x, z + e)) / (2 * e)).normalize(); nor.push(v.x, v.y, v.z); if (i < n - 1 && j < zs.length - 1) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aHeap', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.userData.noShadow = true; out.add(m);
  }
  // Snow blown against things, and the ice along the stream: the same surface, so there is no seam where they meet the ground
  const heaps = new Map<number, THREE.BufferGeometry[]>();
  for (const d of [...drifts, ...iceShelves()]) {
    d.deleteAttribute('uv'); d.deleteAttribute('color'); if (!d.attributes.normal) d.computeVertexNormals(); d.computeBoundingBox(); const p = d.attributes.position, h = new Float32Array(p.count), k = Math.floor(-d.boundingBox!.max.z / 60);
    for (let i = 0; i < p.count; i++) h[i] = d.attributes.aHeap ? d.attributes.aHeap.getX(i) : smooth(-0.01, 0.15, p.getY(i)); if (!d.attributes.aHeap) { const nn = d.attributes.normal; for (let i = 0; i < p.count; i++) { const w = smooth(-0.01, 0.26, p.getY(i)); v.set(nn.getX(i) * w, nn.getY(i) * w + 1 - w, nn.getZ(i) * w).normalize(); nn.setXYZ(i, v.x, v.y, v.z); } } // Level where it meets the ground, or its outline would show
    d.setAttribute('aHeap', new THREE.BufferAttribute(h, 1)); (heaps.get(k) ?? heaps.set(k, []).get(k)!).push(d.index ? d.toNonIndexed() : d);
  }
  for (const list of heaps.values()) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.receiveShadow = true; m.userData.noShadow = true; m.userData.until = 90; out.add(m); }
  return out;
}

/** Where the ice ends and open water begins, as a share of half the stream, for one bank. It breaks off where people cross. */
const iceTo = (x: number, side: number) => { const k = 0.78 + (noise(x * 0.55 + side * 40, 3) - 0.5) * 0.5 + (noise(x * 2.1, side * 9) - 0.5) * 0.12; return lerp(k, 1.15, smooth(2.3, 1.3, Math.abs(x - 3))); };
/** Ice along both banks, a hand thick, with snow on top. It hangs over the water. */
function iceShelves(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], step = DETAIL.lite ? 0.5 : 0.2;
  for (const s of [-1, 1]) {
    const pos: number[] = [], heap: number[] = [], idx: number[] = [], cols = 8; let rows = 0;
    for (let x = -21; x <= 21.01; x += step, rows++) {
      const e = iceTo(x, s) * STREAM_HALF, back = STREAM_HALF * (1.62 + 0.3 * noise(x * 0.7, 21 + s)), z0 = streamZ(x), rise = 0.045 + 0.05 * noise(x * 0.4, 5 + s), rim = 0.012 * Math.sin(x * 9.1);
      for (const [q, y, h] of [[back, groundAt(x, z0 + s * back) - 0.03, 0], [lerp(back, e, 0.3), rise * 0.75, 0.45], [lerp(back, e, 0.62), rise, 1], [e + 0.10, rise, 1], [e + 0.035, rise - 0.012, 1], [e + rim, rise - 0.045, 1], [e + 0.02 + rim, rise - 0.095, 1], [e + 0.16, -0.12, 1]] as const) { pos.push(x, y, z0 + s * q); heap.push(h); }
      if (rows) for (let c = 0; c < cols - 1; c++) { const a = (rows - 1) * cols + c, b = a + cols; if (s < 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aHeap', new THREE.Float32BufferAttribute(heap, 1)); g.setIndex(idx); g.computeVertexNormals(); out.push(g);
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
  for (const [k, l] of blocks) { const mesh = new THREE.InstancedMesh(shapes[Number(k[0])], mat, l.length); l.forEach((t, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q.setFromEuler(e.set((r() - 0.5) * 0.05, t.turn, (r() - 0.5) * 0.05)), new THREE.Vector3(t.scale, t.scale * (0.92 + r() * 0.16), t.scale)))); thinFar(mesh, DETAIL.lite ? 9 : 15); out.add(mesh); }
  return out;
}
/** Fallen pines: middle, length, whether along z, thickness. One draw call for all of them. */
export function fallen(list: readonly (readonly [number, number, number, number, number])[]): THREE.InstancedMesh {
  const out = new THREE.InstancedMesh(logShape(), treeMaterial(), list.length), m = new THREE.Matrix4(), roll = new THREE.Matrix4(), v = new THREE.Vector3();
  list.forEach(([x, z, len, ry, k], i) => {
    // The butt lies at +x or +z, as the shape stands on it: its own y runs towards the thin end
    const along = ry ? new THREE.Vector3(0, -0.02, -1) : new THREE.Vector3(-1, -0.02, 0), side = new THREE.Vector3(0, 1, 0).cross(along).normalize(); along.normalize(); const up = new THREE.Vector3().crossVectors(side, along);
    m.makeBasis(side, along, up).multiply(roll.makeRotationY(i * 1.9)); m.scale(v.set(k / 0.34, len / 6, k / 0.34)); m.setPosition(x + (ry ? 0 : len / 2), k * 0.9, z + (ry ? len / 2 : 0)); out.setMatrixAt(i, m);
  });
  out.computeBoundingSphere(); return out;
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
    else if (kind === 2 && !DETAIL.lite) { for (let i = 0; i < 8; i++) { const f = g.createLinearGradient(0, oy + 256, 0, oy); ['#cfdcee', '#8f8f80', ['#54482c', '#463d26', '#5d4b2a', '#3e3a22'][i % 4], ['#a08c5a', '#7d6c43', '#b49c66', '#8a7d4e'][i % 4]].forEach((q, k) => f.addColorStop([0, 0.09, 0.22, 1][k], q)); g.fillStyle = f; g.fillRect(ox + i * 32, oy, 32, 256); } } // Blades are real shapes on a computer: this is only their colour, eight kinds side by side
    else if (kind === 2) for (let i = 0; i < 120; i++) { const x = ox + 128 + (r() - 0.5) * 130, l = 90 + r() * 130, b = (r() - 0.5) * 100; g.strokeStyle = ['#6f6238', '#8a7a4c', '#4e4a2a', '#a09064'][Math.floor(r() * 4)]; g.lineWidth = 1.4 + r() * 1.4; g.beginPath(); g.moveTo(x, oy + 254); g.quadraticCurveTo(x + b * 0.15, oy + 254 - l * 0.7, x + b, oy + 254 - l); g.stroke(); }
    else for (let i = 0; i < 16; i++) { let x = ox + 128 + (r() - 0.5) * 60, y = oy + 254, a = -1.57 + (r() - 0.5) * 0.9; g.strokeStyle = i % 3 ? '#2c211a' : '#48362a'; for (let k = 0; k < 9; k++) { g.lineWidth = 4 - k * 0.38; g.beginPath(); g.moveTo(x, y); x += Math.cos(a) * 24; y += Math.sin(a) * 24; g.lineTo(x, y); g.stroke(); if (r() < 0.6) { const b = a + (r() < 0.5 ? -0.7 : 0.7); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 30, y + Math.sin(b) * 30); g.stroke(); } a += (r() - 0.5) * 0.35; } }
    g.restore();
  }
  const tex = texture(c, true, true); tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 });
  mat.onBeforeCompile = (q) => {
    q.uniforms.uTime = air.uTime;
    // Bends in the draught, the more the higher; `aTall` is the height above the snow
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTall; varying float vTall; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vTall = aTall; { float gust = 0.6 + 0.4 * sin(uTime * 0.45 + position.x * 0.13), w = sin(uTime * 1.9 + position.x * 0.9 + position.z * 0.7) + 0.4 * sin(uTime * 4.3 + position.x * 3.0); transformed.xz += vec2(0.8, 0.6) * w * gust * aTall * aTall * 0.10; }`);
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTall;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(0.55, 0.64, 0.78), diffuseColor.rgb, smoothstep(-0.02, 0.10, vTall)); diffuseColor.a *= smoothstep(-0.03, 0.03, vTall);')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;');
  }; mat.customProgramCacheKey = () => 'undergrowth'; // Lit from above on both sides, as the ground is
  const blocks = new Map<string, { p: number[]; n: number[]; u: number[]; i: number[]; t: number[] }>();
  for (let i = 0, n = 0; n < count && i < count * 12; i++) {
    const z = SOUTHMOST - r() * (SOUTHMOST - NORTH), { west, east } = edgesAt(z), x = lerp(west - 7, east + 7, r()); if (!keep(x, z) || noise(x * 0.16 + 5, z * 0.16) < 0.38) continue; n++;
    const kind = noise(x * 0.07, z * 0.07 + 8) < 0.5 ? (r() < 0.6 ? 0 : 1) : r() < 0.72 ? 2 : 3, w = (kind === 3 ? 0.55 : 0.42) * (0.7 + r() * 0.7), h = w * (kind === 2 ? 1.15 : 1.5), y = groundAt(x, z) - 0.05, a0 = r() * 3.14, key = `${Math.floor(z / 26)},${x > 0 ? 1 : 0}`, b = blocks.get(key) ?? blocks.set(key, { p: [], n: [], u: [], i: [], t: [] }).get(key)!;
    if (kind === 2 && !DETAIL.lite) { // A tussock: some twenty blades, each bent its own way
      const blades = 22 + Math.floor(r() * 20), size = 0.3 + r() * 0.36, lean = a0 * 2, R = 0.07 + r() * 0.13;
      for (let k = 0; k < blades; k++) {
        const a = r() * 6.2832, q = Math.sqrt(r()) * R, bx = x + Math.cos(a) * q, bz = z + Math.sin(a) * q, l = size * (0.55 + r() * 0.75), out = (0.25 + r() * 0.75) * l * (0.5 + q / R * 0.6), dx = Math.cos(a) * out + Math.cos(lean) * l * 0.18, dz = Math.sin(a) * out + Math.sin(lean) * l * 0.18, wx = -Math.sin(a + r() - 0.5) * 0.0085, wz = Math.cos(a + r() - 0.5) * 0.0085, at = b.p.length / 3, tint = Math.floor(r() * 8), cu = (tint + 0.5) / 16;
        for (let j = 0; j < 4; j++) { const t = j / 3, h = l * (t - 0.32 * t ** 3) , w = 1 - t * 0.85, px = bx + dx * t * t, pz = bz + dz * t * t; for (const e of j === 3 ? [0] : [-1, 1]) { b.p.push(px + wx * w * e, y + 0.02 + h, pz + wz * w * e); b.n.push(dx * 0.6 / l, 1, dz * 0.6 / l); b.u.push(cu, 0.02 + t * 0.46); b.t.push(h - 0.03); } }
        b.i.push(at, at + 1, at + 2, at + 1, at + 3, at + 2, at + 2, at + 3, at + 4, at + 3, at + 5, at + 4, at + 4, at + 5, at + 6);
      }
      continue;
    }
    for (let k = 0; k < 3; k++) { const a = a0 + (k * Math.PI) / 3, dx = Math.cos(a) * w, dz = Math.sin(a) * w, at = b.p.length / 3, u = (kind % 2) / 2, v = kind < 2 ? 0.5 : 0, lx = Math.sin(a) * w * 0.35 * (k - 1), lz = -Math.cos(a) * w * 0.35 * (k - 1);
      b.p.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx + lx, y + h, z + dz + lz, x - dx + lx, y + h, z - dz + lz); for (let q = 0; q < 4; q++) b.n.push(0, 1, 0); b.t.push(-0.05, -0.05, h - 0.05, h - 0.05); b.u.push(u + 0.006, v + 0.006, u + 0.494, v + 0.006, u + 0.494, v + 0.494, u + 0.006, v + 0.494); b.i.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  }
  for (const b of blocks.values()) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); q.setAttribute('aTall', new THREE.Float32BufferAttribute(b.t, 1)); q.setIndex(b.i); const m = new THREE.Mesh(q, mat); m.userData.noShadow = true; m.userData.until = 55; m.receiveShadow = true; out.add(m); }
  return out;
}
const SOUTHMOST = 4;

/** Stones that stand out of the stream: x, how far across (-1 to 1), size. Low enough to step over, and none where people cross. */
export const STONES: readonly (readonly [number, number, number])[] = (() => { const r = seeded(341), out: [number, number, number][] = []; while (out.length < 26) { const x = -20 + r() * 40, q = (r() - 0.5) * 1.5; if (Math.abs(x - 3) < 2.6 || out.some((o) => Math.abs(o[0] - x) < 0.9)) continue; out.push([x, q, 0.26 + r() * r() * 0.55]); } return out; })();
const WATER = -0.07;
/** One of them, worn round by the water, sitting on the bed. For `rockMaterial`, which puts the snow on top. */
export function streamStone(x: number, q: number, k: number): THREE.BufferGeometry {
  const seed = Math.round(x * 31), g = new THREE.SphereGeometry(1, DETAIL.lite ? 12 : 22, DETAIL.lite ? 8 : 15), p = g.attributes.position, col = new Float32Array(p.count * 3), a = noise(seed, 1) * 6, c = Math.cos(a), t = Math.sin(a), z0 = streamZ(x) + q * STREAM_HALF;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), lump = 0.86 + 0.13 * Math.sin(px * 2.3 + seed) * Math.sin(pz * 2.9 + seed * 2) + 0.08 * Math.sin(px * 5 + py * 4 + seed) * Math.cos(pz * 4.4), wx = px * lump * k * 0.62, wz = pz * lump * k * 0.46, flat = Math.sign(py) * Math.abs(py) ** 0.8;
    p.setXYZ(i, x + wx * c - wz * t, -0.13 + flat * lump * (0.17 + k * 0.16), z0 + wx * t + wz * c); col.set([0.5 + 0.5 * smooth(-0.5, 0.5, py), 0, noise(seed, 4)], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g.toNonIndexed();
}
/** What disturbs the water, painted once along the stream: foam behind stones and along the ice (red), and how high the bed lies under it (green). */
function streamMap(): THREE.Texture {
  const W = 1024, H = 64, [c, g] = canvas(W, H), X = (x: number) => ((x + 34) / 68) * W, Y = (s: number) => (0.5 + s / 2.5) * H; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  for (const [x, q, k] of STONES) { const w = X(k) - X(0), cx = X(x), cy = Y(q); const f = g.createLinearGradient(cx - w * 0.6, 0, cx + w * 5, 0); f.addColorStop(0, 'rgba(255,0,0,0)'); f.addColorStop(0.1, 'rgba(255,0,0,.9)'); f.addColorStop(0.3, 'rgba(190,0,0,.6)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(cx - w * 0.6, cy); g.quadraticCurveTo(cx, cy - k * 15, cx + w * 5, cy - k * 9); g.lineTo(cx + w * 5, cy + k * 9); g.quadraticCurveTo(cx, cy + k * 15, cx - w * 0.6, cy); g.fill(); }
  for (const s of [-1, 1]) for (let i = 0; i < W; i += 2) { const x = (i / W) * 68 - 34; g.fillStyle = 'rgba(120,0,0,.8)'; g.fillRect(i, Y(s * iceTo(x, s)) - 2.5, 2, 5); }
  const t = texture(c, false, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; return t;
}
/**
 * Clear water running over stones. What comes back from the surface is added on top of the bed, and the bed is dimmed by
 * the water above it: shallow at the edges, dark in the middle. Where the stream comes down the slopes it is frozen.
 */
export function streamMesh(air: Air): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], how: number[] = [], idx: number[] = [], n = DETAIL.lite ? 90 : 180, m = 8; let run = 0;
  for (let i = 0; i <= n; i++) {
    const x = lerp(-34, 34, i / n), z = streamZ(x), fall = groundAt(x, z) + 0.22; run += 68 / n;
    for (let k = 0; k <= m; k++) { const s = (k / m) * 2.5 - 1.25, h = Math.max(WATER, fall + Math.cos(s * 1.3) * 0.12 - 0.12); pos.push(x, h, z + s * STREAM_HALF); uv.push(run, s); how.push(Math.max(0, h - groundAt(x, z + s * STREAM_HALF)), smooth(WATER + 0.05, 0.5, h)); }
    if (i < n) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k; idx.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aHow', new THREE.Float32BufferAttribute(how, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...air, uStream: { value: streamMap() } },
    vertexShader: 'attribute vec2 aHow; varying vec3 vW, vNo; varying vec2 vUv, vHow; varying float vD; void main() { vUv = uv; vHow = aHow; vNo = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vW, vNo; varying vec2 vUv, vHow; varying float vD; uniform float uThick; uniform sampler2D uStream; ${SKY(1)}
      // Height of the ripples. They are drawn out along the current, which is slower near the banks.
      vec2 ripple(vec2 p, float t) {
        vec2 bend = (texture2D(uNoise, p * vec2(0.05, 0.11) - vec2(t * 0.02, 0.0)).rg - 0.5) * 5.0, sum = vec2(0.0); float turn = 0.3, f = 3.4, k = 0.55;
        for (int i = 0; i < 6; i++) { vec2 d = vec2(cos(turn), sin(turn)); sum += d * cos(dot(p + bend * 0.35, d) * f - t * (1.1 + f * 0.42) + bend.x * float(i)) * k; turn += 2.1; f *= 1.72; k *= 0.92; }
        return sum * (0.4 + 0.9 * texture2D(uNoise, p * vec2(0.09, 0.2) - vec2(t * 0.05, 0.3)).b);
      }
      void main() {
        vec2 p = vec2(vUv.x, vUv.y * ${STREAM_HALF.toFixed(1)}); p.y += sin(p.x * 1.1) * 0.06; vec4 map = texture2D(uStream, vec2((vW.x + 34.0) / 68.0, 0.5 + vUv.y / 2.5)); float depth = vHow.x, frozen = vHow.y, near = 1.0 - smoothstep(8.0, 30.0, vD);
        vec2 tilt = ripple(p, uTime) * (0.018 + 0.040 * near) * (1.0 + map.r * 1.4);
        vec3 up = vNo.y < 0.0 ? -vNo : vNo, n = normalize(up + vec3(-tilt.x, 0.0, -tilt.y)), eye = normalize(cameraPosition - vW), rd = reflect(-eye, n); rd.y = abs(rd.y);
        float fres = 0.025 + 0.975 * pow(1.0 - max(dot(eye, n), 0.0), 5.0);
        // The forest stands round it: only what is reflected from well above the trees is sky
        float open = smoothstep(0.10, 0.42, rd.y + (texture2D(uNoise, rd.xz * 0.9).r - 0.5) * 0.25); vec3 mirrored = mix(vec3(0.010, 0.020, 0.026), min(skyLight(normalize(vec3(rd.x, rd.y + 0.12, rd.z))) * vec3(0.8, 0.62, 0.8), vec3(0.16, 0.24, 0.34)), open);
        float crest = smoothstep(0.34, 0.72, texture2D(uNoise, p * vec2(0.55, 1.5) - vec2(uTime * 0.21, 0.0)).g * 0.6 + texture2D(uNoise, p * vec2(1.7, 4.6) - vec2(uTime * 0.5, 0.2)).b * 0.45); // Only some of the crests stand right for the moon
        float glint = pow(max(dot(rd, uMoon), 0.0), 340.0) * 1.1 * crest + pow(max(dot(rd, uMoon), 0.0), 36.0) * 0.05;
        float path = depth / max(0.25, eye.y); vec3 through = exp(-path * vec3(3.4, 1.7, 1.45)); // Red goes first
        float bubbles = texture2D(uNoise, p * vec2(0.9, 1.9) - vec2(uTime * 0.36, 0.0)).g * 0.6 + texture2D(uNoise, p * vec2(2.6, 3.8) - vec2(uTime * 0.9, 0.3)).r * 0.5, foam = smoothstep(0.80 - map.r * 0.42, 0.98 - map.r * 0.30, bubbles) * smoothstep(0.02, 0.3, map.r);
        vec3 col = mirrored * fres * 1.5 + vec3(0.72, 0.83, 1.0) * glint * (0.35 + 0.65 * open) + vec3(0.006, 0.020, 0.024) * (1.0 - through.g); float a = 1.0 - dot(through, vec3(0.33)) * (1.0 - fres);
        col = mix(col, vec3(0.19, 0.25, 0.33), foam * 0.8); a = max(a, foam * 0.85);
        // Frozen: milky ribs one over another, with blue in the folds
        float rib = texture2D(uNoise, vec2(p.y * 0.9, vW.y * 0.10 + p.x * 0.05)).r * 0.7 + texture2D(uNoise, vec2(p.y * 2.7, vW.y * 0.3)).g * 0.4; vec3 ice = mix(vec3(0.045, 0.095, 0.130), vec3(0.20, 0.27, 0.35), smoothstep(0.3, 0.75, rib)) * (0.55 + 0.6 * max(0.0, dot(normalize(up + vec3(0.0, 0.0, (rib - 0.5) * 1.2)), uMoon))) + skyLight(rd) * fres * 0.8;
        col = mix(col, ice, frozen); a = mix(a, 0.96, frozen); float edge = smoothstep(0.0, 0.03, depth) * smoothstep(1.25, 1.16, abs(vUv.y)); col *= edge; a *= edge;
        float t = uThick * vD, k = exp(-t * t); gl_FragColor = vec4(mix(uFog * a, col, k), a);
      }`,
  })); mesh.userData.noShadow = true; mesh.renderOrder = 1; return mesh;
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
          vec3 p = base + side * position.x * aSize.x + up * position.y * aSize.y;
          if (ray) { vec3 v = p - cameraPosition; p = cameraPosition + v * d / max(dot(v.xz, to.xz) / d, 0.35 * d); } // As deep as an upright sheet, in the same place on the screen: a leaning one cuts a ring into every trunk it meets
          vP = vec2(position.x + 0.5, position.y); vS = aSize; vI = aAt.w; vA = smoothstep(2.0, 9.0, d) * (1.0 - smoothstep(38.0, 62.0, d)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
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
