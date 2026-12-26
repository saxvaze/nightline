import * as THREE from 'three';
import { DETAIL } from './detail';
import { pick, seeded } from './random';

export const JP = '"Hiragino Kaku Gothic StdN","Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif';
export const LATIN = '"Chakra Petch","Hiragino Sans",sans-serif';

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'), k = w * h > 1.2e6 ? DETAIL.paper : 1;
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d')!; if (k !== 1) g.scale(k, k); // Whoever draws on it need not know that it is smaller
  return [c, g];
}

export function texture(c: HTMLCanvasElement, color = true, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = DETAIL.lite ? 4 : 8;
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

/** Tubes bent into letters: dark glass holders, a coloured tube, a pale core and a soft glow. Never one flat bright slab, or it cannot be read. */
export function neon(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, o: { font?: string; weight?: number; max?: number; align?: CanvasTextAlign; core?: number } = {}) {
  g.save(); g.font = `${o.weight ?? 700} ${size}px ${o.font ?? JP}`; g.textAlign = o.align ?? 'left'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round';
  g.shadowColor = color; g.shadowBlur = size * 0.30; g.globalAlpha = 0.35; g.fillStyle = color; g.fillText(text, x, y, o.max); g.shadowBlur = 0; g.globalAlpha = 0.72;
  g.fillStyle = color; g.fillText(text, x, y, o.max);
  // The core is a little thinner than the tube
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = o.core ?? 0.30; g.font = `${Math.max(400, (o.weight ?? 700) - 300)} ${size}px ${o.font ?? JP}`; g.fillStyle = '#ffffff'; g.fillText(text, x, y, o.max); g.restore(); g.restore();
}

export function shopfronts(seed: number): { map: THREE.Texture; glow: THREE.Texture; detail: THREE.Texture } {
  // `r` decides the layout (which side the door is on, open or shut) and must keep its order; `q` is for paint and wear only.
  const r = seeded(seed), q = seeded(seed + 900), W = 4096, H = 1024, U = W / 10, R = H / 2;
  const [a, base] = canvas(W, H), [b, glow] = canvas(W / 2, H / 2), [d, det] = canvas(W / 2, H / 2);
  glow.scale(0.5, 0.5); det.scale(0.5, 0.5);
  base.fillStyle = '#2f333d'; base.fillRect(0, 0, W, H); glow.fillStyle = '#000'; glow.fillRect(0, 0, W, H); det.fillStyle = 'rgb(0,120,0)'; det.fillRect(0, 0, W, H);
  const high = (x: number, y: number, w: number, h: number, v: number) => { det.fillStyle = `rgb(0,${v},0)`; det.fillRect(x, y, w, h); };
  /** Dirt that gathers along an edge. */
  const grime = (x: number, y: number, w: number, h: number, k: number, up = false) => { const f = base.createLinearGradient(0, y, 0, y + h); f.addColorStop(up ? 1 : 0, `rgba(6,6,9,${k})`); f.addColorStop(up ? 0 : 1, 'rgba(6,6,9,0)'); base.fillStyle = f; base.fillRect(x, y, w, h); };
  for (let i = 0; i < 20; i++) {
    const x = (i % 10) * U, y = Math.floor(i / 10) * R, open = r() < 0.7, [big, small] = SHOPS[i], ink = pick(r, ['#ff3d81', '#2fe0ff', '#ffd23f', '#ff7a2f', '#f4f7ff', '#7dffb8']);
    const wall = pick(r, ['#3a2a26', '#26323a', '#2c2f38', '#3b3a34', '#1f2b2a']);
    base.fillStyle = wall; base.fillRect(x, y, U, R);
    // Small tiles, bricks or planks between the frames
    const skin = Math.floor(q() * 3), tw = [26, 46, U][skin], th = [26, 16, 22][skin];
    for (let ty = 0, row = 0; ty < R; ty += th, row++) for (let tx = skin === 1 && row % 2 ? -tw / 2 : 0; tx < U; tx += tw) { base.fillStyle = `rgba(${q() < 0.5 ? '0,0,0' : '190,185,180'},${q() * 0.13})`; base.fillRect(x + Math.max(0, tx), y + ty, Math.min(tw, U - tx) - 2, th - 2); high(x + Math.max(0, tx) + 1, y + ty + 1, tw - 3, th - 3, 124 + q() * 18); }
    for (let k = 0; k < 60; k++) { base.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '180,180,190'},${r() * 0.08})`; base.fillRect(x + r() * U, y + r() * R, 6 + r() * 60, 3 + r() * 30); }
    // Name board: tubes on a dark plate, or a lit box with letters cut out of it
    const box = open && q() < 0.36, bx = x + 16, by = y + 18, bw0 = U - 32; base.fillStyle = '#0a0b10'; base.fillRect(bx, by, bw0, 82); high(bx, by, bw0, 82, 210);
    base.fillStyle = 'rgba(150,155,170,.28)'; base.fillRect(bx, by, bw0, 3); base.fillStyle = 'rgba(0,0,0,.6)'; base.fillRect(bx, by + 78, bw0, 4); for (const [sx, sy] of [[8, 9], [bw0 - 12, 9], [8, 70], [bw0 - 12, 70]]) { base.fillStyle = 'rgba(170,174,184,.5)'; base.fillRect(bx + sx, by + sy, 5, 5); base.fillStyle = 'rgba(94,52,26,.5)'; base.fillRect(bx + sx + 1, by + sy + 5, 3, 4 + q() * 12); }
    const tall = big.length > 6 ? 46 : 58; glow.font = `800 ${tall}px ${JP}`; const wide = Math.min(U * 0.56, glow.measureText(big).width);
    if (box) {
      const dark = pick(q, ['#2a1410', '#10202a', '#0f2018', '#241326']), pale = ink === '#f4f7ff' ? '#e8dcc0' : ink, f = glow.createLinearGradient(0, by, 0, by + 82); f.addColorStop(0, pale); f.addColorStop(0.5, '#fff3dc'); f.addColorStop(1, pale); glow.globalAlpha = 0.30; glow.fillStyle = f; glow.fillRect(bx + 8, by + 8, bw0 - 16, 66); glow.globalAlpha = 1;
      for (let k = 1; k < 4; k++) { glow.fillStyle = 'rgba(0,0,0,.35)'; glow.fillRect(bx + (bw0 * k) / 4, by + 8, 3, 66); }
      glow.textBaseline = 'middle'; glow.textAlign = 'left'; glow.fillStyle = dark; glow.font = `800 ${tall}px ${JP}`; glow.fillText(big, x + 36, y + 61, U * 0.56); glow.font = `700 25px ${LATIN}`; glow.fillText(small, x + 54 + wide, y + 66, U - wide - 90);
    } else {
      glow.globalAlpha = 1; if (open) { glow.globalAlpha = 0.8; neon(glow, big, x + 36, y + 61, tall, ink, { weight: 800, max: U * 0.56, core: 0.05 }); neon(glow, small, x + 54 + wide, y + 66, 25, ink, { font: LATIN, max: U - wide - 90, core: 0.04 }); } else { glow.globalAlpha = 0.12; glow.fillStyle = ink; glow.textBaseline = 'middle'; glow.textAlign = 'left'; glow.fillText(big, x + 36, y + 61, U * 0.56); glow.font = `700 25px ${LATIN}`; glow.fillText(small, x + 54 + wide, y + 66, U - wide - 90); }
      glow.fillStyle = ink; glow.globalAlpha = open ? 0.6 : 0.08; glow.fillRect(x + 16, y + 98, U - 32, 3); glow.globalAlpha = 1;
    }
    grime(bx, by, bw0, 40, 0.35);
    const x0 = x + 22, w = U - 44, y0 = y + 122, y1 = y + R - 14, plinth = 46;
    if (open) {
      const left = r() < 0.5, dw = 122, dx = left ? x0 + 6 : x0 + w - dw - 6, wx = left ? dx + dw + 12 : x0 + 6, ww = w - dw - 24, metal = pick(q, ['#1a1c22', '#2b211b', '#262a2e', '#3a3e44', '#14251f']);
      const panes = (px: number, py: number, pw: number, ph: number, n: number) => {
        base.fillStyle = metal; base.fillRect(px - 7, py - 7, pw + 14, ph + 14); high(px - 7, py - 7, pw + 14, ph + 14, 200); base.fillStyle = 'rgba(200,205,215,.20)'; base.fillRect(px - 7, py - 7, pw + 14, 2); base.fillRect(px - 7, py - 7, 2, ph + 14); base.fillStyle = 'rgba(0,0,0,.5)'; base.fillRect(px - 7, py + ph + 5, pw + 14, 2);
        for (let k = 0; k < n; k++) { base.fillStyle = '#07080b'; base.fillRect(px + (pw / n) * k + 3, py + 3, pw / n - 6, ph - 6); det.fillStyle = 'rgb(255,70,0)'; det.fillRect(px + (pw / n) * k + 3, py + 3, pw / n - 6, ph - 6); }
      };
      panes(wx, y0, ww, 58, 3); panes(wx, y0 + 70, ww, y1 - y0 - 70 - plinth, 2); panes(dx, y0, dw, 58, 1); panes(dx, y0 + 70, dw, y1 - y0 - 74, 1);
      // A ledge with a lip under the window, a panel below it, a kick plate on the door
      const sill = y1 - plinth + 7; base.fillStyle = '#6c6f76'; base.fillRect(wx - 8, sill - 6, ww + 16, 5); high(wx - 8, sill - 7, ww + 16, 8, 250); for (let k = 0; k < 3; k++) { const px = wx + (ww / 3) * k + 5, pw = ww / 3 - 10; base.fillStyle = 'rgba(0,0,0,.30)'; base.fillRect(px, sill + 6, pw, plinth - 16); base.fillStyle = 'rgba(210,205,200,.10)'; base.fillRect(px + 2, sill + plinth - 13, pw - 4, 2); high(px, sill + 6, pw, plinth - 16, 90); }
      base.fillStyle = '#595d66'; base.fillRect(dx + 6, y1 - 26, dw - 12, 18); high(dx + 6, y1 - 26, dw - 12, 18, 225); for (let k = 0; k < 7; k++) { base.fillStyle = `rgba(20,20,24,${0.2 + q() * 0.4})`; base.fillRect(dx + 8 + q() * (dw - 40), y1 - 24 + q() * 12, 6 + q() * 26, 1.5); }
      base.fillStyle = '#c9ccd2'; base.fillRect(left ? dx + dw - 18 : dx + 10, y0 + 170, 7, 74); high(left ? dx + dw - 18 : dx + 10, y0 + 170, 7, 74, 250);
      // Notices taped to the glass, a little crooked
      for (let k = 0; k < 3; k++) if (r() < 0.7) {
        const px = wx + 12 + r() * (ww - 60), py = y1 - plinth - 70 - r() * 90, c = pick(r, ['#d8c9a0', '#b8433f', '#3f7f8a', '#d0d4da']), lines = [r(), r(), r(), r()], pale = c === '#d8c9a0' || c === '#d0d4da';
        for (const [g, isDet] of [[base, 0], [det, 1]] as const) { g.save(); g.translate(px + 18, py + 25); g.rotate((lines[0] - 0.5) * 0.12); if (isDet) { g.fillStyle = 'rgb(0,150,0)'; g.fillRect(-18, -25, 36, 50); } else { g.fillStyle = c; g.globalAlpha = 0.86; g.fillRect(-18, -25, 36, 50); g.globalAlpha = 1; g.fillStyle = pale ? 'rgba(40,30,30,.75)' : 'rgba(240,235,220,.85)'; g.font = `800 13px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(pick(q, ['求人', '特売', '本日', '注意', '予約', '新着']), 0, -14); for (let e = 0; e < 4; e++) g.fillRect(-13, -3 + e * 6, 10 + lines[e] * 14, 1.6); g.fillStyle = 'rgba(235,235,225,.5)'; g.fillRect(-20, -27, 9, 5); g.fillRect(11, -27, 9, 5); } g.restore(); }
      }
      if (r() < 0.6) { const c = pick(r, ['#ff4a5a', '#4dffb0', '#ffd23f']), t = pick(r, ['営業中', 'OPEN', '開']); glow.save(); neon(glow, t, dx + dw / 2, y0 + 128, 27, c, { align: 'center', max: dw - 16, core: 0.04 }); glow.restore(); }
    } else {
      // Shutter: slats in a frame with a rail, rust at the foot, scrawled on
      for (let k = y0; k < y1; k += 13) { const f = base.createLinearGradient(0, k, 0, k + 13); f.addColorStop(0, '#6a6f7a'); f.addColorStop(0.5, '#474b55'); f.addColorStop(1, '#24272e'); base.fillStyle = f; base.fillRect(x0, k, w, 13); high(x0, k, w, 7, 170); high(x0, k + 7, w, 3, 145); }
      base.save(); base.translate(x + U / 2 + (r() - 0.5) * 60, y + R * 0.62); base.rotate(-0.1 + r() * 0.15); base.lineJoin = 'round';
      const word = pick(r, ['夜', 'NOVA', '無電', 'KIRI', '9区', '停電', 'RUN']), size = word.length > 2 ? 120 : 170; base.font = `900 ${size}px ${JP}`; base.textAlign = 'center'; base.textBaseline = 'middle';
      const edge = pick(r, ['#e8e8ee', '#15161c']), fill = pick(r, ['#d63a6c', '#36a8bd', '#d6a93a', '#6a4fd0']);
      // Sprayed: a soft cloud behind, a shadow, the fill fading downwards, a loose outline and drips
      base.globalAlpha = 0.35; base.shadowColor = fill; base.shadowBlur = 40; base.fillStyle = fill; base.fillText(word, 0, 0, w * 0.9); base.shadowBlur = 0; base.globalAlpha = 0.6; base.fillStyle = '#0c0c10'; base.fillText(word, 9, 10, w * 0.9); base.globalAlpha = 0.72;
      const f = base.createLinearGradient(0, -size * 0.5, 0, size * 0.5); f.addColorStop(0, edge === '#e8e8ee' ? '#f2e6d8' : fill); f.addColorStop(0.55, fill); f.addColorStop(1, '#1d1a2a'); base.fillStyle = f; base.fillText(word, 0, 0, w * 0.9); base.globalAlpha = 0.6; base.strokeStyle = edge; base.lineWidth = 6; base.strokeText(word, 0, 0, w * 0.9);
      for (let k = 0; k < 9; k++) { base.fillStyle = fill; base.globalAlpha = 0.35; base.fillRect((q() - 0.5) * size * 1.7, size * 0.3, 2.5, 12 + q() * 44); } base.restore();
      for (let k = y0; k < y1; k += 13) { base.fillStyle = 'rgba(0,0,0,.30)'; base.fillRect(x0, k + 9, w, 4); }
      for (let k = 0; k < 26; k++) { base.fillStyle = `rgba(${96 + q() * 40},${48 + q() * 16},22,${0.12 + q() * 0.25})`; const h2 = 10 + q() * 60; base.fillRect(x0 + q() * w, y1 - h2, 2 + q() * 9, h2); }
      base.fillStyle = '#23262c'; base.fillRect(x0 - 6, y0, 10, y1 - y0); base.fillRect(x0 + w - 4, y0, 10, y1 - y0); base.fillRect(x0, y1 - 14, w, 14); high(x0 - 6, y0, 10, y1 - y0, 235); high(x0 + w - 4, y0, 10, y1 - y0, 235); high(x0, y1 - 14, w, 12, 220); base.fillStyle = '#8b8f98'; base.fillRect(x0 + w / 2 - 16, y1 - 11, 32, 6);
    }
    base.fillStyle = '#1b1d23'; base.fillRect(x, y + R - 14, U, 14); base.fillStyle = '#15171c'; base.fillRect(x, y, 14, R); base.fillRect(x + U - 14, y, 14, R); high(x, y, 14, R, 240); high(x + U - 14, y, 14, R, 240);
    grime(x, y + R - 90, U, 90, 0.55, true);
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
/** Old brickwork: 3 m by 3 m, 40 courses. */
export function brickwork(seed: number): { map: THREE.Texture; bump: THREE.Texture } {
  const r = seeded(seed), S = 1024, rows = 40, n = 13, [a, g] = canvas(S, S), [b, h] = canvas(S, S), bh = S / rows, bw = S / n;
  g.fillStyle = '#4a4542'; g.fillRect(0, 0, S, S); h.fillStyle = 'rgb(70,70,70)'; h.fillRect(0, 0, S, S);
  for (let j = 0; j < rows; j++) for (let i = -1; i < n; i++) {
    const x = (i + (j % 2) * 0.5) * bw, y = j * bh, q = r(), l = 20 + q * 15, dark = r() < 0.1, x1 = i < 0 && j % 2 === 0 ? -bw : x, up = 150 + r() * 70;
    g.fillStyle = dark ? `hsl(12,12%,${14 + q * 8}%)` : `hsl(${8 + r() * 12},${24 + r() * 16}%,${l}%)`; g.fillRect(x1 + 2, y + 2, bw - 4, bh - 4); if (i < 0) g.fillRect(x1 + S + 2, y + 2, bw - 4, bh - 4);
    for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '210,190,175'},${r() * 0.14})`; g.fillRect(x1 + 3 + r() * (bw - 16), y + 3 + r() * (bh - 9), 4 + r() * 18, 2 + r() * 5); }
    h.fillStyle = `rgb(${up},${up},${up})`; h.fillRect(x1 + 2.5, y + 2.5, bw - 5, bh - 5); if (i < 0) h.fillRect(x1 + S + 2.5, y + 2.5, bw - 5, bh - 5);
    if (r() < 0.12) { h.fillStyle = 'rgb(95,95,95)'; h.beginPath(); h.arc(x1 + r() * bw, y + r() * bh, 3 + r() * 7, 0, 7); h.fill(); }
  }
  // Damp, soot and white salt coming out of the joints
  for (let i = 0; i < 50; i++) { const x = r() * S, y = r() * S, w = 40 + r() * 190, f = g.createRadialGradient(x, y, 0, x, y, w); f.addColorStop(0, i % 5 ? `rgba(10,10,14,${0.1 + r() * 0.25})` : `rgba(190,185,178,${0.05 + r() * 0.1})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(x - w, y - w, w * 2, w * 2); }
  streaks(g, r, S, S, 90, 0.4);
  return { map: texture(a), bump: texture(b, false) };
}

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
