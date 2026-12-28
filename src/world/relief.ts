import * as THREE from 'three';

/** Heights worked out once into pictures that repeat: slope in red and green, height in blue, one more mask in alpha. For snow, rock, ice and bark. */

/** Noise that repeats after `nu` by `nv` cells, for pictures that must tile. About -1 to 1. */
export function tiled(nu: number, nv: number, r: () => number) {
  const g = new Float32Array(nu * nv * 2); for (let i = 0; i < nu * nv; i++) { const a = r() * 6.2832; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
  return (u: number, v: number) => {
    const x = u * nu, y = v * nv, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, s = fx * fx * (3 - 2 * fx), t = fy * fy * (3 - 2 * fy);
    const i0 = ((ix % nu) + nu) % nu, i1 = (i0 + 1) % nu, j0 = (((iy % nv) + nv) % nv) * nu, j1 = ((((iy + 1) % nv) + nv) % nv) * nu;
    const a = g[(j0 + i0) * 2] * fx + g[(j0 + i0) * 2 + 1] * fy, b = g[(j0 + i1) * 2] * (fx - 1) + g[(j0 + i1) * 2 + 1] * fy, c = g[(j1 + i0) * 2] * fx + g[(j1 + i0) * 2 + 1] * (fy - 1), d = g[(j1 + i1) * 2] * (fx - 1) + g[(j1 + i1) * 2 + 1] * (fy - 1);
    return (a + (b - a) * s + (c + (d - c) * s - a - (b - a) * s) * t) * 1.45;
  };
}
/** Broken into angular cells: distance to the nearest edge, and which cell. Repeats after `n` cells. */
export function shattered(n: number, r: () => number) {
  const p = new Float32Array(n * n * 2).map(() => 0.12 + r() * 0.76);
  return (u: number, v: number): [edge: number, id: number, dx: number, dy: number] => {
    const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y); let f1 = 9, f2 = 9, id = 0, ax = 0, ay = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (((iy + j) % n + n) % n) * n + ((ix + i) % n + n) % n, dx = ix + i + p[k * 2] - x, dy = iy + j + p[k * 2 + 1] - y, d = Math.hypot(dx, dy); if (d < f1) { f2 = f1; f1 = d; id = k; ax = dx; ay = dy; } else if (d < f2) f2 = d; }
    return [f2 - f1, id, ax, ay];
  };
}
/** Flat faces that meet in sharp creases, as when stone breaks. Height of the face in cells, and which one. */
export function chiselled(nu: number, nv: number, steep: number, r: () => number, R = 2) {
  const p = new Float32Array(nu * nv * 5).map((_, i) => (i % 5 < 2 ? 0.1 + r() * 0.8 : i % 5 === 2 ? r() * 0.5 : (r() - 0.5) * steep));
  return (u: number, v: number): [high: number, id: number] => {
    const x = u * nu, y = v * nv, ix = Math.floor(x), iy = Math.floor(y); let best = -9, id = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = (((iy + j) % nv + nv) % nv) * nu + ((ix + i) % nu + nu) % nu, o = k * 5, dx = x - ix - i - p[o], dy = y - iy - j - p[o + 1], h = p[o + 2] + dx * p[o + 3] + dy * p[o + 4] - (dx * dx + dy * dy) * 0.42; if (h > best) { best = h; id = k; } }
    return [best, id];
  };
}
/** Slopes are stored up to this steep. */
export const STEEP = 1.4;
/** Turns heights in metres into a tiling relief picture, so distance blurs it cleanly instead of making it crawl. */
export function relief(size: number, metres: number, high: number, f: (u: number, v: number) => [height: number, mask: number], edges = 0): THREE.DataTexture {
  const h = new Float32Array(size * size), data = new Uint8Array(size * size * 4), k = size / metres / 2, m = size - 1, pack = (v: number) => Math.min(255, Math.max(0, Math.round((v / STEEP / 2 + 0.5) * 255)));
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) { const [a, b] = f(x / size, y / size); h[i] = a; data[i * 4 + 3] = Math.min(255, Math.max(0, b * 255)); }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    data[i * 4] = pack((h[y * size + ((x + 1) & m)] - h[y * size + ((x - 1) & m)]) * k); data[i * 4 + 1] = pack((h[((y + 1) & m) * size + x] - h[((y - 1) & m) * size + x]) * k); data[i * 4 + 2] = Math.min(255, Math.max(0, (h[i] / high + 0.5) * 255));
  }
  // Edges stand out pale and hollows go dark, by the difference to the height round about: it reads even where no lamp shines
  if (edges) { let soft = h.slice(); for (const step of [1, size]) { const from = soft, to = new Float32Array(size * size), R = 7; for (let i = 0; i < size * size; i++) { const base = step === 1 ? i - (i & m) : i & m, at = step === 1 ? i & m : i >> Math.log2(size); let sum = 0; for (let q = -R; q <= R; q++) sum += from[base + ((at + q) & m) * step]; to[i] = sum / (R * 2 + 1); } soft = to; } for (let i = 0; i < size * size; i++) data[i * 4 + 3] = Math.min(255, Math.max(0, data[i * 4 + 3] + (h[i] - soft[i]) * edges * 255)); }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
