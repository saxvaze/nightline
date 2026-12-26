import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { JP, LATIN, canvas, texture } from './textures';

type G = CanvasRenderingContext2D;
const grad = (g: G, x0: number, y0: number, x1: number, y1: number, ...stops: string[]) => {
  const l = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s));
  return l;
};
const type = (g: G, t: string, x: number, y: number, size: number, fill: string, o: { font?: string; align?: CanvasTextAlign; weight?: number; max?: number } = {}) => {
  g.font = `${o.weight ?? 700} ${size}px ${o.font ?? LATIN}`; g.textAlign = o.align ?? 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = fill; g.fillText(t, x, y, o.max);
};

/** Four wide adverts, 1024 x 512 each. */
const WIDE: ((g: G) => void)[] = [
  (g) => { // The villain's public face: calm, clean, everywhere.
    g.fillStyle = grad(g, 0, 0, 1024, 512, '#06122e', '#0f4a86', '#bfe9ff'); g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(235,250,255,${0.9 - i * 0.09})`; g.lineWidth = 10 - i; g.beginPath(); g.arc(790, 256, 34 + i * 30, 0, 7); g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(790, 256, 26, 0, 7); g.fill();
    type(g, 'ORISON', 54, 250, 132, '#fff'); type(g, 'WE KEEP THE LIGHTS ON', 60, 312, 40, '#cfeeff', { weight: 500 });
    type(g, '私たちが灯す', 60, 420, 52, '#8fd0ff', { font: JP });
  },
  (g) => { // The way out.
    g.fillStyle = grad(g, 0, 0, 0, 512, '#130b2b', '#4a1a5e', '#ff6a4d'); g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#ffd9a0'; g.beginPath(); g.arc(760, 270, 90, 0, 7); g.fill();
    for (const [c, h, k] of [['#3a1950', 260, 90], ['#1c0f33', 330, 60]] as const) {
      g.fillStyle = c; g.beginPath(); g.moveTo(0, 512);
      for (let x = 0; x <= 1024; x += 64) g.lineTo(x, h + ((x / 64) % 2 ? -k : k * 0.4) * (0.6 + ((x * 7) % 90) / 120));
      g.lineTo(1024, 512); g.fill();
    }
    g.fillStyle = '#ffe28a'; g.fillRect(0, 432, 1024, 10); for (let x = 20; x < 1000; x += 46) g.fillRect(x, 412, 28, 12);
    type(g, '夜行', 50, 190, 170, '#fff', { font: JP, weight: 900 });
    type(g, 'NIGHTLINE', 410, 110, 84, '#ffe28a'); type(g, 'LAST TRAIN NORTH  23:40', 414, 160, 36, '#fff', { weight: 500 });
  },
  (g) => { // Loud drink.
    g.fillStyle = '#e8122f'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#ffcf1f'; for (let i = 0; i < 18; i++) { g.save(); g.translate(300, 256); g.rotate((i / 18) * 6.283); g.beginPath(); g.moveTo(0, -30); g.lineTo(900, -90); g.lineTo(900, 20); g.fill(); g.restore(); }
    g.fillStyle = grad(g, 200, 0, 400, 0, '#7a0015', '#ff4a5f', '#7a0015'); g.fillRect(205, 60, 190, 400);
    g.fillStyle = '#dfe5ea'; g.fillRect(214, 40, 172, 22); g.fillRect(214, 458, 172, 22);
    g.save(); g.translate(300, 400); g.rotate(-Math.PI / 2); type(g, 'TENGU', 0, 32, 96, '#fff', { weight: 700 }); g.restore();
    type(g, '天狗コーラ', 450, 270, 104, '#fff', { font: JP, weight: 900, max: 540 }); g.fillStyle = '#14060a'; g.fillRect(450, 310, 520, 84);
    type(g, 'BITES BACK', 470, 376, 72, '#ffcf1f', { max: 480 });
  },
  (g) => { // News: the story, told in public.
    g.fillStyle = '#0b0d13'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#d41f2c'; g.fillRect(0, 0, 1024, 74); type(g, 'CITY NEWS 9', 28, 54, 52, '#fff'); type(g, 'LIVE', 990, 54, 48, '#fff', { align: 'right' });
    g.strokeStyle = '#27e0b0'; g.lineWidth = 7; g.beginPath();
    for (let x = 0; x <= 560; x += 14) g.lineTo(40 + x, 220 + Math.sin(x * 0.03) * 34 + (x > 330 ? (x - 330) * 0.52 : 0)); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; for (let y = 120; y < 380; y += 40) { g.beginPath(); g.moveTo(40, y); g.lineTo(600, y); g.stroke(); }
    type(g, 'DISTRICT 9', 640, 180, 66, '#fff', { max: 350 }); type(g, 'POWER REVIEW', 640, 240, 46, '#ffce3d', { max: 350 }); type(g, '停電 23:59', 640, 330, 60, '#ff5964', { font: JP, max: 350 });
    g.fillStyle = '#f2f4f7'; g.fillRect(0, 416, 1024, 96); type(g, 'Orison: residents "already relocated"', 28, 480, 46, '#10131a', { weight: 600, max: 960 });
  },
];

/** Four tall adverts, 512 x 1024 each. */
const TALL: ((g: G) => void)[] = [
  (g) => {
    g.fillStyle = grad(g, 0, 0, 0, 1024, '#ff2f7d', '#7b1fd1', '#120830'); g.fillRect(0, 0, 512, 1024);
    g.fillStyle = '#1a0b2c'; g.beginPath(); g.moveTo(70, 1024); g.bezierCurveTo(90, 760, 180, 780, 190, 690); g.bezierCurveTo(90, 610, 80, 330, 256, 300); g.bezierCurveTo(432, 330, 422, 610, 322, 690); g.bezierCurveTo(332, 780, 422, 760, 442, 1024); g.fill();
    g.fillStyle = grad(g, 0, 380, 0, 700, '#ffd9c7', '#ff8fa6'); g.beginPath(); g.moveTo(150, 430); g.bezierCurveTo(150, 640, 210, 700, 256, 712); g.bezierCurveTo(302, 700, 362, 640, 362, 430); g.fill();
    g.fillStyle = grad(g, 120, 0, 392, 0, '#19f0ff', '#fff', '#19f0ff'); g.fillRect(122, 452, 268, 62);
    g.fillStyle = '#c3144e'; g.beginPath(); g.ellipse(256, 634, 34, 11, 0, 0, 7); g.fill();
    type(g, 'HALO', 256, 170, 176, '#fff', { align: 'center' }); type(g, 'SEE LESS. FEEL FINE.', 256, 960, 44, '#fff', { align: 'center' });
  },
  (g) => {
    g.fillStyle = '#ffb300'; g.fillRect(0, 0, 512, 1024);
    g.fillStyle = '#d7261e'; g.beginPath(); g.arc(256, 620, 220, 0, 7); g.fill();
    g.fillStyle = '#17120f'; g.beginPath(); g.arc(256, 640, 190, 0, Math.PI); g.fill(); g.fillRect(66, 622, 380, 22);
    g.strokeStyle = '#fff3cf'; g.lineWidth = 11; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(110 + i * 40, 622); g.bezierCurveTo(90 + i * 40, 560, 150 + i * 40, 540, 126 + i * 38, 470); g.stroke(); }
    [...'拉麺'].forEach((c, i) => type(g, c, 130 + i * 250, 330, 230, '#17120f', { font: JP, weight: 900, align: 'center' }));
    type(g, '24H', 256, 990, 150, '#17120f', { align: 'center' });
  },
  (g) => {
    g.fillStyle = grad(g, 0, 0, 0, 1024, '#04070d', '#0c2b33', '#04070d'); g.fillRect(0, 0, 512, 1024);
    g.strokeStyle = '#1ff2d0'; for (let i = 0; i < 26; i++) { g.lineWidth = 1 + (i % 4); g.globalAlpha = 0.2 + (i % 5) * 0.15; g.beginPath(); g.moveTo((i * 97) % 300, 520 + i * 9); g.lineTo(512, 520 + i * 9); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = '#e8ecf2'; g.beginPath(); g.moveTo(30, 640); g.lineTo(60, 580); g.lineTo(160, 560); g.lineTo(230, 500); g.lineTo(350, 500); g.lineTo(440, 566); g.lineTo(486, 584); g.lineTo(490, 640); g.fill();
    g.fillStyle = '#0a1016'; g.beginPath(); g.moveTo(180, 560); g.lineTo(238, 512); g.lineTo(344, 512); g.lineTo(410, 564); g.fill();
    for (const x of [130, 400]) { g.fillStyle = '#0a0c10'; g.beginPath(); g.arc(x, 640, 42, 0, 7); g.fill(); g.fillStyle = '#9fb2bd'; g.beginPath(); g.arc(x, 640, 22, 0, 7); g.fill(); }
    g.fillStyle = '#ff3b30'; g.fillRect(486, 590, 12, 14);
    type(g, 'KUROI', 256, 200, 150, '#fff', { align: 'center', max: 460 }); type(g, 'MOTORS', 256, 290, 84, '#1ff2d0', { align: 'center' }); type(g, '走れ', 256, 890, 170, '#fff', { font: JP, weight: 900, align: 'center' });
  },
  (g) => {
    g.fillStyle = '#e9f5ee'; g.fillRect(0, 0, 512, 1024);
    g.save(); g.translate(256, 480); g.rotate(-0.6); g.fillStyle = '#00a878'; g.beginPath(); g.roundRect(-210, -80, 210, 160, [80, 0, 0, 80]); g.fill(); g.fillStyle = '#10231d'; g.beginPath(); g.roundRect(0, -80, 210, 160, [0, 80, 80, 0]); g.fill(); g.restore();
    type(g, 'SLEEP', 256, 180, 150, '#10231d', { align: 'center' }); type(g, 'LATER', 256, 800, 150, '#00a878', { align: 'center' });
    type(g, '眠らない薬', 256, 930, 78, '#10231d', { font: JP, align: 'center' });
  },
];

let shared: THREE.ShaderMaterial | null = null;

/** Animated billboard material. All screens on a map share it and share one mesh. */
export function screenMaterial(): THREE.ShaderMaterial {
  if (shared) return shared;
  const [c, g] = canvas(2048, 2048);
  const tex = texture(c, true, false);
  const paint = () => {
    WIDE.forEach((f, i) => { g.save(); g.translate((i % 2) * 1024, Math.floor(i / 2) * 512); g.beginPath(); g.rect(0, 0, 1024, 512); g.clip(); f(g); g.restore(); });
    TALL.forEach((f, i) => { g.save(); g.translate(i * 512, 1024); g.beginPath(); g.rect(0, 0, 512, 1024); g.clip(); f(g); g.restore(); });
    tex.needsUpdate = true;
  };
  paint();
  void document.fonts?.load(`700 80px "Chakra Petch"`).then(paint);
  shared = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: tex }, uTime: { value: 0 }, uPower: { value: 1 }, uFog: { value: new THREE.Color(0x0a0d18) }, uDensity: { value: 0.008 } },
    vertexShader: `
      attribute vec3 aInfo; varying vec2 vUv; varying vec3 vInfo; varying float vD;
      void main() { vUv = uv; vInfo = aInfo; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uTime, uPower, uDensity; uniform vec3 uFog;
      varying vec2 vUv; varying vec3 vInfo; varying float vD; // seed, width, height
      float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      vec3 ad(float n, vec2 uv) {
        float asp = vInfo.y / vInfo.z; bool tall = asp < 1.0;
        float want = tall ? 0.5 : 2.0;
        uv = (uv - 0.5) * (asp > want ? vec2(1.0, want / asp) : vec2(asp / want, 1.0)) + 0.5;
        float i = floor(h1(n) * 3.999);
        uv = clamp(uv, 0.004, 0.996);
        return tall ? texture2D(uMap, vec2((i + uv.x) * 0.25, uv.y * 0.5)).rgb
                    : texture2D(uMap, vec2((mod(i, 2.0) + uv.x) * 0.5, 0.5 + (1.0 - floor(i / 2.0) + uv.y) * 0.25)).rgb;
      }
      void main() {
        float seed = vInfo.x, period = 6.0 + h1(seed) * 5.0, t = uTime / period + h1(seed + 3.0);
        float n = floor(t), f = fract(t);
        float glitch = smoothstep(0.06, 0.0, f) + step(0.992, h1(floor(uTime * 9.0) + seed)) * 0.7;
        vec2 uv = vUv;
        float band = floor(uv.y * 22.0);
        uv.x += (h1(band + floor(uTime * 24.0)) - 0.5) * 0.22 * glitch * step(0.55, h1(band * 3.1 + floor(uTime * 15.0)));
        float ab = 0.002 + glitch * 0.02;
        vec3 c = vec3(ad(seed + n, uv + vec2(ab, 0.0)).r, ad(seed + n, uv).g, ad(seed + n, uv - vec2(ab, 0.0)).b);
        c = c * c * 0.35 + c * 0.75;
        c *= 0.86 + 0.14 * sin(vUv.y * vInfo.z * 42.0 - uTime * 3.0) * exp(-vD * 0.05);
        c *= 0.93 + 0.07 * smoothstep(0.0, 0.03, abs(fract(vUv.y + uTime * 0.13) - 0.5));
        vec2 px = fract(vUv * vInfo.yz * 26.0); float led = smoothstep(0.02, 0.24, px.x) * smoothstep(0.02, 0.24, px.y);
        c *= mix(1.0, led * 1.35, exp(-vD * 0.16));
        vec2 e = smoothstep(vec2(0.0), 0.12 / vInfo.yz, vUv) * smoothstep(vec2(0.0), 0.12 / vInfo.yz, 1.0 - vUv);
        c *= e.x * e.y;
        float fog = 1.0 - exp(-uDensity * uDensity * vD * vD * 0.55);
        gl_FragColor = vec4(mix(c * 1.5 / (1.0 + dot(c, vec3(0.33)) * 0.75) * uPower, uFog, fog), 1.0);
      }`,
  });
  return shared;
}

/** Collects the screens of one map into a single mesh. */
export class ScreenWall {
  private parts: THREE.BufferGeometry[] = [];

  add(x: number, y: number, z: number, w: number, h: number, ry: number, seed: number, rx = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z));
    const info = new Float32Array(12);
    for (let i = 0; i < 4; i++) info.set([seed, w, h], i * 3);
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
    this.parts.push(g);
  }

  build(): THREE.Mesh {
    return new THREE.Mesh(mergeGeometries(this.parts), screenMaterial());
  }
}
