import * as THREE from 'three';
import { pick, seeded } from './random';

export const JP = '"Hiragino Kaku Gothic StdN","Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif';
export const LATIN = '"Chakra Petch","Hiragino Sans",sans-serif';

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

export function texture(c: HTMLCanvasElement, color = true, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export type FacadeStyle = 'grid' | 'ribbon' | 'fins' | 'homes';
/** Metres covered by one repeat of a facade: 8 bays by 16 floors. */
export const FACADE_TILE: [number, number] = [20, 51.2];
export const BAY = 2.5, FLOOR = 3.2;
/** Window openings inside one bay, in shares of its width and height, measured from the top left. */
const OPENINGS: Record<FacadeStyle, [x: number, y: number, w: number, h: number][]> = {
  grid: [[0.14, 0.17, 0.72, 0.64]], ribbon: [[0, 0.2, 1, 0.55]], fins: [[0.17, 0.05, 0.29, 0.9], [0.58, 0.05, 0.25, 0.9]], homes: [[0.15, 0.22, 0.7, 0.5]],
};

/** Rain and dirt that has run down a wall. */
function streaks(g: CanvasRenderingContext2D, r: () => number, w: number, h: number, n: number, k: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, len = 40 + r() * h * 0.3, f = g.createLinearGradient(0, y, 0, y + len);
    f.addColorStop(0, `rgba(8,9,14,${k * r()})`); f.addColorStop(1, 'rgba(8,9,14,0)'); g.fillStyle = f; g.fillRect(x, y, 2 + r() * 14, len);
  }
}

/**
 * The outside skin of a building. `map` is its colour. `detail` carries glass (red) and height (green);
 * what is behind the glass is worked out per pixel in facadeMaterial.ts.
 */
export function facade(style: FacadeStyle, seed: number): { map: THREE.Texture; detail: THREE.Texture } {
  const r = seeded(seed), S = 128, W = S * 8, H = S * 16;
  const [a, base] = canvas(W, H), [b, det] = canvas(W, H);
  base.fillStyle = { grid: '#80868f', ribbon: '#6d7482', fins: '#5f6675', homes: '#8b8580' }[style]; base.fillRect(0, 0, W, H);
  det.fillStyle = 'rgb(0,120,0)'; det.fillRect(0, 0, W, H);
  const cut = (x: number, y: number, w: number, h: number, depth = 60) => { det.fillStyle = `rgb(0,${depth},0)`; det.fillRect(x, y, w, h); base.fillStyle = 'rgba(0,0,0,.42)'; base.fillRect(x, y, w, h); };
  if (style === 'homes') for (let y = 0; y < H; y += 10) for (let x = (y / 10) % 2 ? -11 : 0; x < W; x += 22) { // Tiles
    base.fillStyle = `rgba(${r() < 0.5 ? '40,30,28' : '200,190,185'},${r() * 0.2})`; base.fillRect(x, y, 21, 9); det.fillStyle = `rgb(0,${132 + r() * 16},0)`; det.fillRect(x + 1, y + 1, 20, 8);
  } else for (let i = 0; i < 900; i++) { base.fillStyle = `rgba(${r() < 0.5 ? '20,22,30' : '170,175,185'},${r() * 0.09})`; base.fillRect(r() * W, r() * H, 4 + r() * 60, 4 + r() * 60); }
  for (let row = 0; row < 16; row++) for (let c = 0; c < 8; c++) {
    const x = c * S, y = row * S;
    // Joints between cladding panels, with fixings
    if (style !== 'homes') { cut(x - 1, y, 3, S, 40); cut(x, y - 1, S, 3, 40); }
    if (style === 'grid') { base.fillStyle = 'rgba(255,255,255,.07)'; base.fillRect(x + 6, y + 6, S - 12, 10); for (const [px, py] of [[8, 8], [S - 9, 8], [8, S - 9], [S - 9, S - 9]]) { det.fillStyle = 'rgb(0,190,0)'; det.fillRect(x + px, y + py, 4, 4); base.fillStyle = 'rgba(0,0,0,.35)'; base.fillRect(x + px, y + py + 4, 4, 2); } }
    if (style === 'ribbon') for (let k = 0; k < 6; k++) { const py = y + S * 0.78 + k * 4.4; base.fillStyle = 'rgba(0,0,0,.3)'; base.fillRect(x, py, S, 2); det.fillStyle = 'rgb(0,160,0)'; det.fillRect(x, py + 2, S, 2); }
    if (style === 'fins') { base.fillStyle = 'rgba(255,255,255,.09)'; base.fillRect(x + S * 0.48, y, 9, S); det.fillStyle = 'rgb(0,235,0)'; det.fillRect(x + S * 0.48, y, 9, S); det.fillRect(x, y, 7, S); det.fillRect(x + S - 7, y, 7, S); }
    for (const [ox, oy, ow, oh] of OPENINGS[style]) {
      const wx = x + ox * S, wy = y + oy * S, ww = ow * S, wh = oh * S, side = style === 'ribbon' ? 0 : 5;
      // Reveal, frame, then panes with bars between them
      base.fillStyle = '#23262e'; base.fillRect(wx - side, wy - 5, ww + side * 2, wh + 10); det.fillStyle = 'rgb(0,170,0)'; det.fillRect(wx - side, wy - 5, ww + side * 2, wh + 10);
      base.fillStyle = '#0b0d12'; base.fillRect(wx, wy, ww, wh);
      const bars = style === 'grid' ? 2 : style === 'ribbon' ? 3 : style === 'homes' ? 2 : 1, pw = ww / bars;
      for (let k = 0; k < bars; k++) { det.fillStyle = 'rgb(255,60,0)'; const split = style === 'fins' ? [[0, 0.3], [0.32, 0.68]] : style === 'grid' ? [[0, 0.74], [0.77, 0.23]] : [[0, 1]]; for (const [p0, p1] of split) det.fillRect(wx + k * pw + 1.5, wy + p0 * wh + 1.5, pw - 3, p1 * wh - 3); }
      if (style !== 'fins') { base.fillStyle = 'rgba(255,255,255,.14)'; base.fillRect(wx - side, wy + wh + 5, ww + side * 2, 4); }
    }
  }
  streaks(base, r, W, H, 300, 0.42);
  const map = texture(a), detail = texture(b, false);
  return { map, detail };
}

/** Shop units are 4 m wide; two rows of ten, so 80 m go by before one repeats. */
export const SHOP_TILE: [number, number] = [40, 8.4];
const SHOPS: [string, string][] = [
  ['酒場', 'SAKABA'], ['麺屋', 'NOODLES'], ['電子部品', 'PARTS'], ['PAWN', '質屋'], ['薬局', 'PHARMACY'], ['ARCADE', 'ゲーム'], ['床屋', 'BARBER'], ['TAILOR', '仕立屋'], ['24H', 'コンビニ'], ['時計', 'WATCHES'],
  ['銭湯', 'BATH'], ['古本', 'BOOKS'], ['HOTEL KAI', '空室'], ['鍵', 'LOCKSMITH'], ['花屋', 'FLOWERS'], ['音盤', 'RECORDS'], ['刺青', 'INK'], ['義肢', 'LIMBS & REPAIR'], ['茶', 'TEA'], ['歯科', 'DENTIST'],
];

export function shopfronts(seed: number): { map: THREE.Texture; glow: THREE.Texture; detail: THREE.Texture } {
  const r = seeded(seed), W = 4096, H = 1024, U = W / 10, R = H / 2;
  const [a, base] = canvas(W, H), [b, glow] = canvas(W / 2, H / 2), [d, det] = canvas(W / 2, H / 2);
  glow.scale(0.5, 0.5); det.scale(0.5, 0.5);
  base.fillStyle = '#2f333d'; base.fillRect(0, 0, W, H); glow.fillStyle = '#000'; glow.fillRect(0, 0, W, H); det.fillStyle = 'rgb(0,120,0)'; det.fillRect(0, 0, W, H);
  for (let i = 0; i < 20; i++) {
    const x = (i % 10) * U, y = Math.floor(i / 10) * R, open = r() < 0.7, [big, small] = SHOPS[i], ink = pick(r, ['#ff3d81', '#2fe0ff', '#ffd23f', '#ff7a2f', '#f4f7ff', '#7dffb8']);
    const wall = pick(r, ['#3a2a26', '#26323a', '#2c2f38', '#3b3a34', '#1f2b2a']);
    base.fillStyle = wall; base.fillRect(x, y, U, R);
    for (let k = 0; k < 60; k++) { base.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '180,180,190'},${r() * 0.08})`; base.fillRect(x + r() * U, y + r() * R, 6 + r() * 60, 3 + r() * 30); }
    // Name board
    base.fillStyle = '#0a0b10'; base.fillRect(x + 16, y + 18, U - 32, 82); det.fillStyle = 'rgb(0,210,0)'; det.fillRect(x + 16, y + 18, U - 32, 82);
    glow.fillStyle = ink; glow.globalAlpha = open ? 0.9 : 0.14; glow.textBaseline = 'middle';
    glow.font = `800 ${big.length > 6 ? 46 : 58}px ${JP}`; glow.textAlign = 'left'; const bw = Math.min(U * 0.56, glow.measureText(big).width); glow.fillText(big, x + 36, y + 61, U * 0.56);
    glow.font = `700 25px ${LATIN}`; glow.fillText(small, x + 54 + bw, y + 66, U - bw - 90); glow.globalAlpha = open ? 0.75 : 0.1; glow.fillRect(x + 16, y + 98, U - 32, 4); glow.globalAlpha = 1;
    const x0 = x + 22, w = U - 44, y0 = y + 122, y1 = y + R - 14, plinth = 46;
    if (open) {
      const left = r() < 0.5, dw = 122, dx = left ? x0 + 6 : x0 + w - dw - 6, wx = left ? dx + dw + 12 : x0 + 6, ww = w - dw - 24;
      const panes = (px: number, py: number, pw: number, ph: number, n: number) => { base.fillStyle = '#17191f'; base.fillRect(px - 7, py - 7, pw + 14, ph + 14); det.fillStyle = 'rgb(0,200,0)'; det.fillRect(px - 7, py - 7, pw + 14, ph + 14); for (let k = 0; k < n; k++) { base.fillStyle = '#07080b'; base.fillRect(px + (pw / n) * k + 3, py + 3, pw / n - 6, ph - 6); det.fillStyle = 'rgb(255,70,0)'; det.fillRect(px + (pw / n) * k + 3, py + 3, pw / n - 6, ph - 6); } };
      panes(wx, y0, ww, 58, 3); panes(wx, y0 + 70, ww, y1 - y0 - 70 - plinth, 2); panes(dx, y0, dw, 58, 1); panes(dx, y0 + 70, dw, y1 - y0 - 74, 1);
      base.fillStyle = '#c9ccd2'; base.fillRect(left ? dx + dw - 18 : dx + 10, y0 + 170, 7, 74); det.fillStyle = 'rgb(0,250,0)'; det.fillRect(left ? dx + dw - 18 : dx + 10, y0 + 170, 7, 74);
      for (let k = 0; k < 3; k++) if (r() < 0.7) { const px = wx + 12 + r() * (ww - 60), py = y1 - plinth - 70 - r() * 90; base.fillStyle = pick(r, ['#d8c9a0', '#b8433f', '#3f7f8a', '#d0d4da']); base.fillRect(px, py, 36, 50); det.fillStyle = 'rgb(0,90,0)'; det.fillRect(px, py, 36, 50); base.fillStyle = 'rgba(0,0,0,.6)'; for (let q = 0; q < 4; q++) base.fillRect(px + 5, py + 8 + q * 10, 14 + r() * 12, 4); }
      if (r() < 0.6) { glow.fillStyle = pick(r, ['#ff4a5a', '#4dffb0', '#ffd23f']); glow.font = `700 30px ${JP}`; glow.textAlign = 'center'; glow.fillText(pick(r, ['営業中', 'OPEN', '開']), dx + dw / 2, y0 + 128); }
    } else {
      // Shutter, scrawled on
      for (let q = y0; q < y1; q += 13) { base.fillStyle = '#4d525e'; base.fillRect(x0, q, w, 8); base.fillStyle = '#2a2d36'; base.fillRect(x0, q + 8, w, 5); det.fillStyle = 'rgb(0,170,0)'; det.fillRect(x0, q, w, 7); }
      base.save(); base.translate(x + U / 2 + (r() - 0.5) * 60, y + R * 0.62); base.rotate(-0.1 + r() * 0.15); base.globalAlpha = 0.75; base.lineJoin = 'round';
      const word = pick(r, ['夜', 'NOVA', '無電', 'KIRI', '9区', '停電', 'RUN']), size = word.length > 2 ? 120 : 170; base.font = `900 ${size}px ${JP}`; base.textAlign = 'center'; base.textBaseline = 'middle';
      base.strokeStyle = pick(r, ['#e8e8ee', '#15161c']); base.lineWidth = 16; base.strokeText(word, 0, 0, w * 0.9); base.fillStyle = pick(r, ['#d63a6c', '#36a8bd', '#d6a93a', '#6a4fd0']); base.fillText(word, 0, 0, w * 0.9); base.restore();
    }
    base.fillStyle = '#1b1d23'; base.fillRect(x, y + R - 14, U, 14); base.fillStyle = '#15171c'; base.fillRect(x, y, 14, R); base.fillRect(x + U - 14, y, 14, R); det.fillStyle = 'rgb(0,240,0)'; det.fillRect(x, y, 14, R); det.fillRect(x + U - 14, y, 14, R);
  }
  streaks(base, r, W, H, 130, 0.35);
  return { map: texture(a), glow: texture(b), detail: texture(d, false) };
}

/** Cast concrete with formwork joints, tie holes and stains, or sheet metal with seams and rivets. 1024 px square. */
export function slabs(kind: 'concrete' | 'sheet', seed: number): { map: THREE.Texture; bump: THREE.Texture } {
  const r = seeded(seed), S = 1024, [a, base] = canvas(S, S), [b, h] = canvas(S, S), sheet = kind === 'sheet';
  base.fillStyle = sheet ? '#c9ccd2' : '#bfc0c2'; base.fillRect(0, 0, S, S); h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
  for (let i = 0; i < (sheet ? 500 : 2600); i++) { const q = 1 + r() * (sheet ? 40 : 7); base.fillStyle = `rgba(${r() < 0.6 ? '30,32,40' : '255,255,255'},${r() * (sheet ? 0.05 : 0.13)})`; base.fillRect(r() * S, r() * S, q, sheet ? 1 + r() * 3 : q); if (!sheet && i % 5 === 0) { h.fillStyle = `rgba(0,0,0,${r() * 0.5})`; h.beginPath(); h.arc(r() * S, r() * S, 1 + r() * 3, 0, 7); h.fill(); } }
  const nx = 2, ny = sheet ? 2 : 4, w = S / nx, d = S / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = i * w, y = j * d; base.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.1})`; base.fillRect(x, y, w, d); h.fillStyle = `rgba(255,255,255,${r() * 0.1})`; h.fillRect(x, y, w, d);
    base.fillStyle = 'rgba(0,0,0,.5)'; base.fillRect(x, y, w, sheet ? 5 : 3); base.fillRect(x, y, sheet ? 5 : 3, d); h.fillStyle = '#202020'; h.fillRect(x, y, w, sheet ? 7 : 4); h.fillRect(x, y, sheet ? 7 : 4, d);
    if (sheet) for (let k = 0; k < 9; k++) for (const [px, py] of [[x + 26 + k * (w - 52) / 8, y + 22], [x + 26 + k * (w - 52) / 8, y + d - 18], [x + 22, y + 26 + k * (d - 52) / 8], [x + w - 18, y + 26 + k * (d - 52) / 8]]) { h.fillStyle = '#e8e8e8'; h.beginPath(); h.arc(px, py, 5, 0, 7); h.fill(); base.fillStyle = 'rgba(0,0,0,.28)'; base.beginPath(); base.arc(px, py + 2, 6, 0, 7); base.fill(); }
    else for (const [px, py] of [[0.2, 0.5], [0.8, 0.5]]) { base.fillStyle = 'rgba(0,0,0,.45)'; h.fillStyle = '#101010'; for (const g of [base, h]) { g.beginPath(); g.arc(x + px * w, y + py * d, 7, 0, 7); g.fill(); } }
  }
  streaks(base, r, S, S, 90, sheet ? 0.2 : 0.4);
  return { map: texture(a), bump: texture(b, false) };
}

/** Speckled grey used for asphalt, concrete and metal wear. */
export function grit(seed: number, light: number, spread: number): THREE.Texture {
  const r = seeded(seed);
  const [c, g] = canvas(512, 512);
  const img = g.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = light + (r() - 0.5) * spread + (r() < 0.02 ? spread * 0.6 : 0);
    img.data[i] = n; img.data[i + 1] = n; img.data[i + 2] = n * 1.03; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.03 + r() * 0.08})`; g.lineWidth = 1 + r();
    g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo((x += (r() - 0.5) * 70), (y += (r() - 0.5) * 70));
    g.stroke();
  }
  return texture(c);
}

/** Tileable cloud noise. R: big shapes, G: fine detail. */
export function noiseTexture(seed = 7, size = 256): THREE.DataTexture {
  const r = seeded(seed);
  const layer = (cells: number) => {
    const g = Array.from({ length: cells * cells }, () => r());
    return (x: number, y: number) => {
      const fx = (x / size) * cells, fy = (y / size) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const s = (t: number) => t * t * (3 - 2 * t);
      const tx = s(fx - x0), ty = s(fy - y0);
      const at = (i: number, j: number) => g[(j % cells) * cells + (i % cells)];
      return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
    };
  };
  const [a, b, c, d, f] = [4, 8, 16, 32, 64].map(layer);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    data[i] = 255 * (a(x, y) * 0.5 + b(x, y) * 0.28 + c(x, y) * 0.14 + d(x, y) * 0.08);
    data[i + 1] = 255 * (d(x, y) * 0.55 + f(x, y) * 0.45);
    data[i + 2] = 255 * c(x, y);
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Soft round dot used for glows, smoke and snow. */
export function softDot(): THREE.Texture {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return texture(c, true, false);
}
