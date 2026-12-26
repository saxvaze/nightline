// Draws the home screen icons: the same train mark as the tab icon. Run `node scripts/icons.mjs` after changing it.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BACK = [10, 11, 18], INK = [255, 210, 63], SHAPES = [[[4, 22], [14, 8], [14, 22]], [[16, 8], [20, 8], [20, 18], [28, 18], [28, 22], [16, 22]]];
const inside = (p, x, y) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) on = !on; } return on; };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };

for (const size of [180, 192, 512]) {
  const rows = Buffer.alloc((size * 3 + 1) * size), N = 4;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let k = 0; // The mark fills the middle three quarters, so a round mask does not cut it
    for (let i = 0; i < N * N; i++) { const u = 16 + (((x + ((i % N) + 0.5) / N) / size) * 32 - 16) / 0.75, v = 16 + (((y + (Math.floor(i / N) + 0.5) / N) / size) * 32 - 16) / 0.75 - 1; if (SHAPES.some((s) => inside(s, u, v))) k += 1 / (N * N); }
    for (let c = 0; c < 3; c++) rows[y * (size * 3 + 1) + 1 + x * 3 + c] = Math.round(BACK[c] + (INK[c] - BACK[c]) * k);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8);
  writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
