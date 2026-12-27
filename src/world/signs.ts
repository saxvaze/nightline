import * as THREE from 'three';
import type { Batcher } from './Batcher';
import { JP, canvas, neon, texture } from './textures';

export interface Sign { region: [number, number, number, number]; aspect: number; color: string }

const SIZE = 2048;

/** Packs many small pictures into one texture, so they all draw in one call. */
class Atlas {
  protected g: CanvasRenderingContext2D;
  protected tex: THREE.CanvasTexture;
  private x = 8;
  private y = 8;
  private rowH = 0;

  constructor(private wide = SIZE, private high = SIZE) {
    const [c, g] = canvas(wide, high);
    this.g = g;
    g.fillStyle = '#000'; g.fillRect(0, 0, wide, high);
    this.tex = texture(c, true, false);
  }

  /** Room for a picture of w by h pixels, painted by `f` with 0,0 at its top left. */
  draw(w: number, h: number, color: string, f: (g: CanvasRenderingContext2D) => void): Sign {
    if (this.x + w + 8 > this.wide) { this.x = 8; this.y += this.rowH + 8; this.rowH = 0; }
    const { g, x, y, wide: W, high: H } = this; this.x += w + 8; this.rowH = Math.max(this.rowH, h);
    if (y + h > H) console.warn('A sheet of signs is full: this picture will be smeared'); // Give the new ones a sheet of their own
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(g); g.restore();
    this.tex.needsUpdate = true;
    return { region: [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H], aspect: w / h, color };
  }

}

/** Everything printed: posters, menus, notices, cloth with letters on it. Lit by lamps, unlike neon. */
export class PrintAtlas extends Atlas {
  readonly material = new THREE.MeshStandardMaterial({ map: this.tex, vertexColors: true, side: THREE.DoubleSide, roughness: 0.72, metalness: 0, alphaTest: 0.5 });
  constructor() { super(); this.g.clearRect(0, 0, SIZE, SIZE); }
}

/** Every neon sign on a map. */
export class SignAtlas extends Atlas {
  readonly material = new THREE.MeshBasicMaterial({ map: this.tex, vertexColors: true, side: THREE.DoubleSide });
  // Bright enough to glow, dark enough to read
  constructor(wide?: number, high?: number) { super(wide, high); this.material.color.setScalar(1.55); }

  add(text: string, color: string, o: { vertical?: boolean; size?: number; frame?: boolean; plate?: string } = {}): Sign {
    const { g } = this, size = o.size ?? 88, pad = Math.round(size * 0.32), chars = [...text];
    g.font = `800 ${size}px ${JP}`;
    const w = Math.ceil(o.vertical ? size * 1.05 + pad * 2 : g.measureText(text).width + pad * 2), h = Math.ceil(o.vertical ? chars.length * size * 1.06 + pad * 2 : size * 1.05 + pad * 2);
    return this.draw(w, h, color, (c) => {
      c.fillStyle = o.plate ?? '#07080d'; c.fillRect(0, 0, w, h);
      if (o.plate) { // Painted, lit from inside
        c.font = `800 ${size}px ${JP}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color;
        if (o.vertical) chars.forEach((t, i) => c.fillText(t, w / 2, pad + size * (0.55 + i * 1.06))); else c.fillText(text, w / 2, h / 2 + size * 0.04);
      } else {
        // The plate behind the tubes: panels, screws, and the colour of the tubes lying on it
        const f = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.6); f.addColorStop(0, color); f.addColorStop(1, '#000'); c.globalAlpha = 0.13; c.fillStyle = f; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
        const put = (t: string, x: number, y: number) => neon(c, t, x, y, size, color, { weight: 800, align: 'center', core: color === '#ffffff' ? 0 : 0.10 });
        if (o.vertical) chars.forEach((t, i) => put(t, w / 2, pad + size * (0.55 + i * 1.06))); else put(text, w / 2, h / 2 + size * 0.04);
      }
      if (o.frame !== false) {
        const q = pad * 0.42, r = size * 0.14; c.lineWidth = Math.max(2.5, size * 0.042); c.strokeStyle = color; c.shadowColor = color; c.shadowBlur = size * 0.16; c.globalAlpha = 0.75;
        c.beginPath(); c.roundRect(q, q, w - q * 2, h - q * 2, r); c.stroke(); c.shadowBlur = 0;
      }
    });
  }

  /** Hangs a two-sided sign box. `h` is its height in metres; the width follows the text. */
  place(b: Batcher, body: THREE.Material, s: Sign, x: number, y: number, z: number, h: number, ry = 0, depth = 0.22, dim = 1) {
    const w = h * s.aspect, nx = Math.sin(ry), nz = Math.cos(ry), off = depth / 2 + 0.012, c = Math.cos(ry), sn = Math.sin(ry), t = Math.min(0.07, h * 0.06);
    b.box(body, x, y - h / 2, z, w + 0.06, h + 0.06, depth, { ry, color: 0x14161d });
    // A lip round the face, so the sign is a case and not a card
    for (const e of [-1, 1]) {
      b.box(body, x, y + e * (h / 2 + t / 2) - t / 2, z, w + t * 2, t, depth + 0.09, { ry, color: 0x2b2f38 });
      b.box(body, x + c * e * (w / 2 + t / 2), y - h / 2, z - sn * e * (w / 2 + t / 2), t, h, depth + 0.09, { ry, color: 0x2b2f38 });
    }
    const color = new THREE.Color(dim, dim, dim);
    b.panel(this.material, x + nx * off, y, z + nz * off, w, h, { ry, region: s.region, color });
    b.panel(this.material, x - nx * off, y, z - nz * off, w, h, { ry: ry + Math.PI, region: s.region, color });
  }
}
