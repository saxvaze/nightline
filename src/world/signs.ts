import * as THREE from 'three';
import type { Batcher } from './Batcher';
import { JP, canvas, texture } from './textures';

export interface Sign { region: [number, number, number, number]; aspect: number; color: string }

const SIZE = 2048;

/** Packs every neon sign on a map into one texture, so they all draw in one call. */
export class SignAtlas {
  readonly material: THREE.MeshBasicMaterial;
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private x = 8;
  private y = 8;
  private rowH = 0;

  constructor() {
    const [c, g] = canvas(SIZE, SIZE);
    this.g = g;
    g.fillStyle = '#000'; g.fillRect(0, 0, SIZE, SIZE);
    this.tex = texture(c, true, false);
    this.material = new THREE.MeshBasicMaterial({ map: this.tex, vertexColors: true, side: THREE.DoubleSide });
    this.material.color.setScalar(2.1);
  }

  add(text: string, color: string, o: { vertical?: boolean; size?: number; frame?: boolean; plate?: string } = {}): Sign {
    const { g } = this, size = o.size ?? 88, pad = Math.round(size * 0.32);
    g.font = `800 ${size}px ${JP}`;
    const chars = [...text];
    const w = Math.ceil(o.vertical ? size * 1.05 + pad * 2 : g.measureText(text).width + pad * 2);
    const h = Math.ceil(o.vertical ? chars.length * size * 1.06 + pad * 2 : size * 1.05 + pad * 2);
    if (this.x + w + 8 > SIZE) { this.x = 8; this.y += this.rowH + 8; this.rowH = 0; }
    const { x, y } = this;
    this.x += w + 8; this.rowH = Math.max(this.rowH, h);
    g.save();
    g.fillStyle = o.plate ?? '#07080d'; g.fillRect(x, y, w, h);
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const put = (fill: string, blur: number) => {
      g.shadowColor = color; g.shadowBlur = blur; g.fillStyle = fill;
      if (o.vertical) chars.forEach((c, i) => g.fillText(c, x + w / 2, y + pad + size * (0.55 + i * 1.06)));
      else g.fillText(text, x + w / 2, y + h / 2 + size * 0.04);
    };
    put(color, size * 0.4); put(color, size * 0.14);
    if (!o.plate) { g.globalAlpha = 0.5; put('#ffffff', 0); g.globalAlpha = 1; }
    if (o.frame !== false) {
      g.shadowBlur = size * 0.2; g.strokeStyle = color; g.lineWidth = Math.max(3, size * 0.05);
      g.strokeRect(x + pad * 0.4, y + pad * 0.4, w - pad * 0.8, h - pad * 0.8);
    }
    g.restore();
    this.tex.needsUpdate = true;
    return { region: [x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE], aspect: w / h, color };
  }

  /** Hangs a two-sided sign box. `h` is its height in metres; the width follows the text. */
  place(b: Batcher, body: THREE.Material, s: Sign, x: number, y: number, z: number, h: number, ry = 0, depth = 0.22, dim = 1) {
    const w = h * s.aspect;
    const nx = Math.sin(ry), nz = Math.cos(ry), off = depth / 2 + 0.012;
    b.box(body, x, y - h / 2, z, w + 0.08, h + 0.08, depth, { ry, color: 0x14161d });
    const color = new THREE.Color(dim, dim, dim);
    b.panel(this.material, x + nx * off, y, z + nz * off, w, h, { ry, region: s.region, color });
    b.panel(this.material, x - nx * off, y, z - nz * off, w, h, { ry: ry + Math.PI, region: s.region, color });
  }
}
