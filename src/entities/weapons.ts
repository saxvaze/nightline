import * as THREE from 'three';
import type { WeaponId } from '../core/Save';
import { hdr, type Materials } from '../world/materials';
import { SURF, Sculpt, place, profile } from '../world/sculpt';
import { LATIN, canvas, texture } from '../world/textures';
import { fist } from './figures';
import { RELOADS } from './reload';

export interface WeaponSpec {
  id: WeaponId; name: string; damage: number; head: number; pellets: number;
  /** Seconds between shots. */
  gap: number; auto: boolean; mag: number; maxReserve: number; reload: number;
  /** Widest angle a shot can stray, in radians, from the hip and when aiming. */
  spread: number; aimSpread: number; kick: number; endless: boolean;
  /** Colour of everything this gun fires. Never red or orange: those are enemy fire. */
  tracer: string;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  pistol: { id: 'pistol', name: 'Kestrel 9', damage: 30, head: 2.4, pellets: 1, gap: 0.16, auto: false, mag: 12, maxReserve: 0, reload: 0.92, spread: 0.006, aimSpread: 0.0006, kick: 0.014, endless: true, tracer: '#3fd8ff' },
  smg: { id: 'smg', name: 'Wasp', damage: 17, head: 2, pellets: 1, gap: 0.072, auto: true, mag: 32, maxReserve: 224, reload: 1.28, spread: 0.0145, aimSpread: 0.0025, kick: 0.0065, endless: false, tracer: '#9a5cff' },
  shotgun: { id: 'shotgun', name: 'Bulwark 12', damage: 14, head: 1.5, pellets: 9, gap: 0.82, auto: false, mag: 6, maxReserve: 42, reload: 1.68, spread: 0.042, aimSpread: 0.026, kick: 0.046, endless: false, tracer: '#3dffb0' },
};
export const WEAPON_ORDER: WeaponId[] = ['pistol', 'smg', 'shotgun'];

export interface WeaponModel {
  root: THREE.Group; mag: THREE.Group; slide: THREE.Group;
  /** The left hand, which does the reloading. Empty for a gun lying on the ground. */
  hand: THREE.Group;
  muzzle: THREE.Vector3; sight: number;
  /** Small screen on the gun with the rounds left. */
  counter: Counter | null;
}

/** The screen on the back of a gun. Redrawn only when what it says changes. */
export class Counter {
  readonly mesh: THREE.Mesh;
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private last = '';

  constructor(private color: string, w: number) {
    const [c, g] = canvas(128, 72);
    this.g = g; this.tex = texture(c, true, false);
    const mat = new THREE.MeshBasicMaterial({ map: this.tex }); mat.color.setScalar(1.35);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.5625), mat);
  }

  /** `charge` is null when ready, or how far a reload has come. */
  show(rounds: number, full: number, charge: number | null) {
    const bars = Math.round((charge ?? rounds / full) * 10), key = `${charge === null ? rounds : '-'}/${bars}`;
    if (key === this.last) return;
    this.last = key;
    const { g } = this, low = charge === null && rounds <= full * 0.25, ink = low ? '#ff5a4a' : this.color;
    g.fillStyle = '#04060a'; g.fillRect(0, 0, 128, 72); g.strokeStyle = ink; g.globalAlpha = 0.45; g.lineWidth = 2; g.strokeRect(3, 3, 122, 66); g.globalAlpha = 1;
    g.fillStyle = ink; g.font = `700 46px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(charge === null ? String(rounds).padStart(2, '0') : '--', 64, 30);
    for (let i = 0; i < 10; i++) { g.globalAlpha = i < bars ? 1 : 0.16; g.fillRect(11 + i * 10.8, 55, 8, 8); }
    g.globalAlpha = 1; this.tex.needsUpdate = true;
  }
}

/** The barrel points to -z and the origin is the top of the grip. The player mostly sees the left side, the top and the back. */
export function weaponModel(id: WeaponId, m: Materials, hands: boolean): WeaponModel {
  const body = new Sculpt(), mag = new Sculpt(), slide = new Sculpt(), off = new Sculpt(), beam = WEAPONS[id].tracer;
  const dark = 0x687386, steel = 0xaab3c2, black = 0x14161b, brass = 0xc79a4a;
  const { satin, metal, chrome, rubber, armour, glass, glow, wood, paint } = SURF;
  const tilt = 0.18; // Grips lean back
  let muzzle = new THREE.Vector3(), sight = 0.07;
  /** Where the round counter sits: x, y, z, how far it leans back and turns, and its width. */
  let screen: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0.03];

  // Your own hands: the same gloves and sleeves as everyone else's, only finer.
  const glove = (s: Sculpt, x: number, y: number, z: number, rx: number, ry: number, side = 1) => fist(s, [x, y, z], side, 0x2b2f38, 0x646c7b, { rx, ry });
  /** Left hand from below, fingers up the far side. */
  const cradle = (s: Sculpt, x: number, y: number, z: number) => {
    s.base = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)).setPosition(x, y, z);
    fist(s, [0, 0, 0], -1, 0x2b2f38, 0x646c7b, { size: 1.15 }); s.base = null;
  };
  const arm = (s: Sculpt, x: number, y: number, z: number, rx: number, ry: number) => {
    s.base = place({ x, y, z, rx, ry });
    s.limb(SURF.cloth, 0x2c394b, [0, 0, 0.035], [0, 0, 0.62], [[0, 0.041, 0.039], [0.05, 0.048, 0.046], [0.09, 0.045, 0.044], [0.4, 0.055, 0.053], [1, 0.072, 0.07]], { seg: 24, folds: 0.045, smooth: 6 });
    s.limb(SURF.leather, 0x14161a, [0, 0, 0.03], [0, 0, 0.075], [[0, 0.046, 0.044], [0.4, 0.05, 0.048], [1, 0.05, 0.048]], { seg: 24 });
    s.limb(glow, hdr('#ffd23f', 0.8), [0, 0, 0.078], [0, 0, 0.083], [[0, 0.0505, 0.0485], [1, 0.0505, 0.0485]], { seg: 24, smooth: 1 });
    // Forearm guard with a wrist terminal: the courier's own gear
    s.box(armour, 0x1c2230, 0, 0.049, 0.17, 0.062, 0.016, 0.15, { r: 0.007 }); s.box(armour, 0x3f6f9c, 0, 0.0545, 0.205, 0.046, 0.012, 0.068, { r: 0.005 }); s.box(rubber, 0x05070a, 0, 0.0585, 0.131, 0.044, 0.006, 0.052, { r: 0.002 });
    s.box(glow, hdr('#ffb52e', 0.75), 0, 0.062, 0.131, 0.036, 0.001, 0.04, { r: 0.0003 }); for (let i = 0; i < 4; i++) s.box(rubber, 0x05070a, i % 2 ? 0.004 : -0.002, 0.0627, 0.118 + i * 0.0085, 0.026 - i * 0.003, 0.0006, 0.0028, { r: 0.0002 });
    for (const q of [0.108, 0.235]) s.limb(rubber, 0x0b0d11, [0, 0, q - 0.007], [0, 0, q + 0.007], [[0, 0.0505, 0.0495], [1, 0.0515, 0.0505]], { seg: 24, smooth: 1 });
    s.base = null;
  };
  const both = (f: (e: number) => void) => { f(-1); f(1); };
  /** Trigger and its guard. `z` is the back of the guard, `y` its top. */
  const trigger = (z: number, y: number, l = 0.07, h = 0.046) => {
    body.add(profile([[z, y], [z - 0.004, y - h * 0.8], [z - 0.014, y - h], [z - l + 0.012, y - h], [z - l, y - h * 0.7], [z - l, y]], 0.012, { hole: [[z - 0.007, y - 0.004], [z - 0.011, y - h * 0.74], [z - 0.018, y - h + 0.007], [z - l + 0.015, y - h + 0.007], [z - l + 0.007, y - h * 0.66], [z - l + 0.007, y - 0.004]], round: 0.006 }), satin, dark);
    body.limb(metal, steel, [0, y, z - l * 0.42], [0, y - h * 0.72, z - l * 0.5], [[0, 0.004, 0.006], [0.5, 0.004, 0.004, 0, 0.004], [1, 0.0035, 0.0035]], { seg: 8 });
  };
  /** Grip with rough side panels and finger ridges. */
  const grip = (z: number, y: number, h: number, w: number) => {
    const p: [number, number][] = [[z - 0.022, y], [z, y - h], [z + 0.05, y - h], [z + 0.046, y - h * 0.72], [z + 0.033, y - h * 0.36], [z + 0.036, y + 0.004]];
    body.add(profile(p, w, { bevel: 0.008, round: 0.007 }), satin, 0x343a46);
    both((e) => {
      body.add(profile([[z - 0.012, y - h * 0.2], [z + 0.004, y - h * 0.9], [z + 0.04, y - h * 0.9], [z + 0.036, y - h * 0.7], [z + 0.026, y - h * 0.2]], 0.004, { bevel: 0.0015 }), rubber, black, { x: e * (w / 2) });
      for (let i = 0; i < 6; i++) body.box(rubber, 0x2a2d34, e * (w / 2 + 0.002), y - h * (0.28 + i * 0.105), z + 0.012 + i * 0.0025, 0.0022, 0.004, 0.026, { rx: -0.35, r: 0.001 });
    });
  };
  const pin = (x: number, y: number, z: number, r = 0.0035) => { body.rod(metal, steel, x, y, z, r, 0.002, { axis: 'x', seg: 10 }); body.box(rubber, black, x + Math.sign(x) * 0.001, y, z, 0.0008, r * 1.3, r * 0.4, { rx: 0.6, r: 0.0002 }); };

  if (id === 'pistol') {
    // Slide
    slide.add(profile([[0.03, 0.026], [0.03, 0.054], [0.023, 0.0615], [-0.186, 0.0615], [-0.2, 0.05], [-0.2, 0.026]], 0.034, { bevel: 0.0055, round: 0.003 }), metal, steel);
    slide.box(metal, 0x555d6a, 0, 0.0612, -0.075, 0.014, 0.0016, 0.2, { r: 0.0006 }); // Flat top rib
    both((e) => {
      for (let i = 0; i < 7; i++) slide.box(rubber, black, e * 0.0169, 0.043, 0.02 - i * 0.0068, 0.0014, 0.027, 0.0026, { rx: 0.22, r: 0.0005 });
      for (let i = 0; i < 4; i++) slide.box(rubber, black, e * 0.0169, 0.043, -0.155 - i * 0.0068, 0.0014, 0.027, 0.0026, { rx: 0.22, r: 0.0005 });
      slide.box(glow, hdr('#ffd23f', 1.2), e * 0.0171, 0.0335, -0.092, 0.001, 0.0026, 0.085, { r: 0.0004 });
      slide.box(satin, black, e * 0.0098, 0.0655, 0.017, 0.0092, 0.012, 0.011, { r: 0.0015 }); slide.box(glow, hdr('#4dffb0', 2), e * 0.0098, 0.068, 0.0228, 0.004, 0.004, 0.001, { r: 0.0004 });
    });
    slide.box(satin, black, 0, 0.0655, -0.184, 0.005, 0.011, 0.012, { r: 0.001 }); slide.box(glow, hdr('#ff4a3d', 3), 0, 0.068, -0.1776, 0.004, 0.004, 0.001, { r: 0.0004 });
    slide.box(chrome, 0xaab2bd, 0.0085, 0.0545, -0.07, 0.018, 0.0155, 0.046, { r: 0.002 }); slide.box(rubber, black, 0.0168, 0.044, -0.07, 0.0016, 0.006, 0.048, { r: 0.0006 }); // Ejection port
    slide.box(satin, black, 0, 0.042, 0.0302, 0.017, 0.02, 0.0016, { r: 0.0007 }); slide.rod(chrome, steel, 0, 0.045, 0.031, 0.0034, 0.002, { axis: 'z', seg: 12 });
    body.rod(metal, 0x4a515d, 0, 0.042, -0.14, 0.0108, 0.137, { axis: 'z', seg: 18 }); body.rod(rubber, 0x040506, 0, 0.042, -0.2088, 0.0066, 0.001, { axis: 'z', seg: 14 });
    // Windows in the slide show the charged coil around the barrel; a ported block keeps the muzzle down
    both((e) => {
      for (let i = 0; i < 3; i++) { slide.box(rubber, 0x030405, e * 0.0172, 0.0485, -0.112 - i * 0.0125, 0.0012, 0.0085, 0.009, { rx: 0.22, r: 0.0006 }); slide.box(glow, hdr(beam, 1.5), e * 0.0179, 0.0485, -0.112 - i * 0.0125, 0.0006, 0.0055, 0.0052, { rx: 0.22, r: 0.0002 }); }
      body.box(satin, 0x1b1f27, e * 0.0163, 0.0205, -0.13, 0.0026, 0.0038, 0.1, { r: 0.001 });
    });
    body.add(profile([[-0.2045, 0.006], [-0.2045, 0.056], [-0.211, 0.0605], [-0.234, 0.0605], [-0.24, 0.053], [-0.24, 0.012], [-0.233, 0.004]], 0.033, { bevel: 0.005, round: 0.004 }), satin, 0x252a33);
    for (let i = 0; i < 2; i++) { body.box(rubber, 0x030405, 0, 0.0602, -0.216 - i * 0.0125, 0.02, 0.0024, 0.0062, { r: 0.0008 }); both((e) => body.box(rubber, 0x030405, e * 0.0164, 0.044, -0.216 - i * 0.0125, 0.002, 0.017, 0.0062, { r: 0.0008 })); }
    body.rod(rubber, 0x040506, 0, 0.042, -0.2404, 0.0078, 0.001, { axis: 'z', seg: 18 }); body.add(new THREE.TorusGeometry(0.0086, 0.0012, 6, 20), glow, hdr(beam, 1.1), { y: 0.042, z: -0.2404 });
    // Frame, lamp under the barrel
    body.add(profile([[0.04, 0.0265], [-0.186, 0.0265], [-0.186, 0.009], [-0.178, 0.001], [-0.085, -0.002], [-0.07, -0.01], [0.034, -0.01], [0.04, 0.004], [0.056, 0.014], [0.054, 0.02]], 0.031, { bevel: 0.004, round: 0.005 }), satin, dark);
    for (let i = 0; i < 3; i++) body.box(rubber, black, 0, 0.0015, -0.112 - i * 0.02, 0.0325, 0.005, 0.007, { r: 0.001 });
    body.add(profile([[-0.095, -0.002], [-0.182, -0.002], [-0.186, -0.009], [-0.186, -0.024], [-0.18, -0.029], [-0.112, -0.029], [-0.095, -0.016]], 0.025, { bevel: 0.005 }), armour, 0x2a2f38);
    body.rod(metal, steel, 0, -0.0155, -0.186, 0.0105, 0.008, { axis: 'z', seg: 16 }); body.rod(glow, hdr('#dff2ff', 1.2), 0, -0.0155, -0.1905, 0.0078, 0.001, { axis: 'z', seg: 14 });
    body.box(satin, steel, -0.0162, 0.0165, -0.03, 0.003, 0.006, 0.034, { r: 0.0012 }); body.box(satin, steel, -0.0168, 0.009, 0.014, 0.004, 0.007, 0.018, { rx: 0.3, r: 0.0014 }); body.rod(satin, steel, -0.0162, -0.02, -0.009, 0.0045, 0.004, { axis: 'x' });
    pin(-0.0158, 0.004, -0.058); pin(0.0158, 0.004, -0.058); pin(-0.0158, -0.001, 0.022); pin(0.0158, 0.012, -0.002);
    trigger(-0.012, -0.008); grip(0, -0.006, 0.118, 0.032);
    mag.add(profile([[-0.012, 0.0], [0.009, -0.122], [0.042, -0.122], [0.026, 0.0]], 0.022, { bevel: 0.003 }), metal, steel); mag.add(profile([[0.0, -0.121], [-0.001, -0.133], [0.052, -0.135], [0.051, -0.121]], 0.031, { bevel: 0.004 }), rubber, 0x22262d);
    mag.rod(glow, hdr(beam, 1.8), 0, 0.003, 0.002, 0.0048, 0.024, { axis: 'z' }); both((e) => { mag.box(rubber, 0x040506, e * 0.0108, -0.06, 0.017, 0.0012, 0.082, 0.007, { rx: -tilt, r: 0.0005 }); for (let i = 0; i < 6; i++) mag.box(glow, hdr(beam, 1.4), e * 0.0116, -0.03 - i * 0.0125, 0.0115 + i * 0.0023, 0.0006, 0.007, 0.0045, { rx: -tilt, r: 0.0002 }); });
    muzzle = new THREE.Vector3(0, 0.042, -0.245); sight = 0.069; screen = [-0.0295, 0.0385, 0.03, -0.25, -0.12, 0.026];
    body.box(satin, 0x14171d, -0.0285, 0.037, 0.0245, 0.031, 0.02, 0.009, { rx: -0.25, ry: -0.12, r: 0.003 }); body.box(satin, 0x14171d, -0.018, 0.021, 0.022, 0.008, 0.016, 0.012, { r: 0.002 });
    if (hands) { glove(body, 0.005, -0.056, 0.018, -tilt, 0); arm(body, 0.01, -0.075, 0.05, 0.28, 0.16); glove(off, 0, 0, 0, -0.05, 0.5, -1); arm(off, -0.018, -0.022, 0.032, 0.36, -0.55); }
  } else if (id === 'smg') {
    // Receiver in two halves, coloured shroud over the barrel
    body.add(profile([[0.056, 0.002], [0.056, 0.036], [0.042, 0.053], [-0.2, 0.053], [-0.2, 0.0], [0.03, -0.004]], 0.044, { bevel: 0.007, round: 0.005 }), satin, dark);
    body.add(profile([[0.05, 0.004], [-0.156, 0.004], [-0.162, -0.036], [-0.092, -0.042], [-0.084, -0.022], [0.03, -0.02], [0.05, -0.008]], 0.037, { bevel: 0.005 }), satin, 0x3b424f);
    body.add(profile([[-0.176, 0.053], [-0.296, 0.049], [-0.32, 0.036], [-0.324, 0.006], [-0.306, -0.02], [-0.17, -0.024], [-0.186, 0.01]], 0.051, { bevel: 0.009, round: 0.006 }), paint, 0x43698f);
    both((e) => {
      for (let i = 0; i < 4; i++) { body.box(rubber, 0x050608, e * 0.0252, 0.021, -0.211 - i * 0.026, 0.0016, 0.021, 0.013, { rx: 0.35, r: 0.0007 }); body.box(glow, hdr(beam, 1.7), e * 0.0262, 0.021, -0.211 - i * 0.026, 0.0008, 0.013, 0.0045, { rx: 0.35, r: 0.0003 }); }
      body.box(satin, 0x4a525f, e * 0.0218, 0.024, -0.115, 0.002, 0.003, 0.13, { r: 0.0008 }); pin(e * 0.0186, -0.01, 0.034); pin(e * 0.0186, -0.01, -0.076); pin(e * 0.0222, 0.01, 0.04, 0.0045);
      body.box(satin, steel, e * 0.0195, -0.009, 0.006, 0.004, 0.006, 0.022, { rx: 0.4, r: 0.0014 }); // Safety
    });
    body.box(armour, 0xd9b23a, -0.0221, 0.035, -0.03, 0.0012, 0.009, 0.04, { r: 0.0005 }); body.box(rubber, black, -0.0229, 0.035, -0.03, 0.0006, 0.0035, 0.032, { r: 0.0002 }); // Name plate
    body.box(satin, black, 0, 0.0545, -0.085, 0.021, 0.006, 0.215, { r: 0.0015 }); for (let i = 0; i < 15; i++) body.box(satin, 0x23272e, 0, 0.0585, 0.014 - i * 0.0142, 0.023, 0.0045, 0.0075, { r: 0.0012 });
    body.box(rubber, 0x050608, 0.0218, 0.03, -0.09, 0.002, 0.018, 0.058, { r: 0.0008 }); slide.box(chrome, 0xa6aeba, 0.0228, 0.03, -0.09, 0.0016, 0.013, 0.05, { r: 0.0006 }); // Port and bolt
    slide.rod(satin, steel, -0.031, 0.043, -0.15, 0.005, 0.02, { axis: 'x' }); slide.ball(rubber, black, -0.043, 0.043, -0.15, 0.0075, 0.0068, 0.0075, 10);
    // Barrel and suppressor
    body.rod(metal, 0x4a515d, 0, 0.025, -0.33, 0.011, 0.03, { axis: 'z', seg: 16 }); body.rod(satin, 0x272b33, 0, 0.025, -0.388, 0.0185, 0.096, { axis: 'z', seg: 20 });
    for (let i = 0; i < 4; i++) body.rod(satin, 0x474e5a, 0, 0.025, -0.353 - i * 0.0235, 0.0195, 0.005, { axis: 'z', seg: 20 }); body.rod(rubber, 0x040506, 0, 0.025, -0.4365, 0.0085, 0.001, { axis: 'z', seg: 14 });
    // Red dot sight
    body.add(profile([[-0.064, 0.058], [-0.064, 0.0635], [-0.118, 0.0635], [-0.118, 0.058]], 0.032, { round: 0.002 }), satin, black);
    body.add(profile([[-0.0235, 0.0605], [0.0235, 0.0605], [0.0245, 0.1], [0.017, 0.1085], [-0.017, 0.1085], [-0.0245, 0.1]], 0.034, { front: true, round: 0.005, bevel: 0.002, hole: [[-0.019, 0.0655], [0.019, 0.0655], [0.0205, 0.098], [0.0145, 0.1045], [-0.0145, 0.1045], [-0.0205, 0.098]] }), satin, 0x22262d, { z: -0.09 });
    body.rod(satin, steel, 0.0255, 0.078, -0.09, 0.0065, 0.005, { axis: 'x', seg: 14 }); body.rod(satin, steel, -0.0245, 0.066, -0.078, 0.004, 0.004, { axis: 'x' });
    body.box(glow, hdr('#ff2a2a', 9), 0, 0.084, -0.092, 0.0034, 0.0034, 0.001, { r: 0.0004 });
    // Folding stock, foregrip
    both((e) => body.rod(metal, 0x4c5461, e * 0.0135, 0.02, 0.13, 0.0052, 0.17, { axis: 'z', seg: 10 }));
    body.box(satin, dark, 0, 0.018, 0.064, 0.042, 0.032, 0.02, { r: 0.005 }); body.add(profile([[0.2, 0.027], [0.2, -0.018], [0.212, -0.07], [0.224, -0.07], [0.224, 0.027]], 0.034, { bevel: 0.007 }), satin, dark); body.add(profile([[0.221, 0.029], [0.221, -0.074], [0.234, -0.071], [0.234, 0.024]], 0.036, { bevel: 0.006 }), rubber, black);
    body.add(profile([[-0.222, -0.02], [-0.227, -0.1], [-0.232, -0.108], [-0.254, -0.108], [-0.259, -0.1], [-0.266, -0.02]], 0.03, { bevel: 0.009, round: 0.008 }), rubber, 0x23262d);
    trigger(-0.012, -0.018, 0.068); grip(0, -0.016, 0.12, 0.034);
    // Curved magazine with a window
    mag.add(profile([[-0.1, 0.0], [-0.103, -0.06], [-0.113, -0.115], [-0.128, -0.168], [-0.173, -0.156], [-0.158, -0.105], [-0.149, -0.055], [-0.147, 0.0]], 0.026, { bevel: 0.004 }), satin, 0x4b5360); mag.add(profile([[-0.124, -0.162], [-0.128, -0.176], [-0.18, -0.163], [-0.176, -0.149]], 0.031, { bevel: 0.004 }), rubber, black);
    both((e) => { for (let i = 0; i < 6; i++) { const y = -0.052 - i * 0.017, z = -0.126 - (i * i) * 0.0008 - i * 0.001; mag.box(glass, 0x0c0e12, e * 0.0128, y, z, 0.0012, 0.0125, 0.026, { rx: i * -0.05, r: 0.0005 }); mag.box(glow, hdr(beam, 1.5), e * 0.0136, y, z, 0.0006, 0.0052, 0.019, { rx: i * -0.05, r: 0.0002 }); } });
    mag.rod(glow, hdr(beam, 1.8), 0, 0.003, -0.128, 0.0048, 0.026, { axis: 'z' });
    muzzle = new THREE.Vector3(0, 0.025, -0.44); sight = 0.084; screen = [-0.036, 0.05, 0.055, -0.3, -0.12, 0.032];
    body.box(satin, 0x14171d, -0.035, 0.0485, 0.0495, 0.037, 0.0235, 0.009, { rx: -0.3, ry: -0.12, r: 0.003 }); body.box(satin, 0x14171d, -0.024, 0.035, 0.044, 0.01, 0.018, 0.014, { r: 0.002 });
    // Cooling jacket, side rails and a charge line that runs the length of the receiver
    both((e) => {
      body.box(glow, hdr(beam, 1.2), e * 0.0226, 0.0455, -0.1, 0.0008, 0.0022, 0.16, { r: 0.0003 }); body.box(satin, 0x1b1f27, e * 0.027, 0.0005, -0.25, 0.005, 0.012, 0.09, { r: 0.0015 }); for (let i = 0; i < 6; i++) body.box(satin, 0x0c0e12, e * 0.0298, 0.0005, -0.213 - i * 0.0145, 0.0022, 0.0125, 0.0055, { r: 0.0008 });
      body.box(rubber, 0x0a0c10, e * 0.0225, -0.0005, 0.034, 0.002, 0.012, 0.024, { r: 0.0008 }); body.add(new THREE.TorusGeometry(0.0075, 0.0016, 6, 14), metal, steel, { x: e * 0.024, y: 0.026, z: 0.05 });
    });
    for (let i = 0; i < 3; i++) body.add(new THREE.TorusGeometry(0.0125, 0.0014, 6, 20), glow, hdr(beam, 0.9), { y: 0.025, z: -0.325 - i * 0.0065 });
    body.add(new THREE.TorusGeometry(0.0105, 0.0016, 6, 20), glow, hdr(beam, 1.1), { y: 0.025, z: -0.4362 });
    if (hands) { glove(body, 0.005, -0.068, 0.018, -tilt, 0); arm(body, 0.01, -0.09, 0.05, 0.3, 0.18); glove(off, 0, 0, 0, 0, 0.25, -1); arm(off, -0.02, -0.028, 0.036, 0.3, -0.5); }
  } else {
    // Receiver
    body.add(profile([[0.056, 0.026], [0.03, 0.044], [-0.195, 0.048], [-0.214, 0.038], [-0.214, -0.022], [-0.2, -0.03], [-0.02, -0.03], [0.05, -0.022]], 0.045, { bevel: 0.007, round: 0.007 }), metal, 0x6d7685);
    both((e) => { body.box(satin, 0x3b424f, e * 0.0225, 0.004, -0.09, 0.0016, 0.034, 0.15, { r: 0.0006 }); for (const [y, z] of [[0.034, 0.02], [-0.02, 0.026], [0.036, -0.195], [-0.018, -0.195]]) pin(e * 0.0226, y, z, 0.0042); });
    body.box(rubber, 0x050608, 0.0232, 0.016, -0.09, 0.0016, 0.022, 0.07, { r: 0.0006 }); body.box(chrome, 0xa6aeba, 0.0236, 0.017, -0.09, 0.0014, 0.016, 0.06, { r: 0.0005 });
    // Spare shells on the near side
    body.box(rubber, black, -0.0265, 0.0, -0.09, 0.008, 0.024, 0.124, { r: 0.002 });
    for (let i = 0; i < 5; i++) { const z = -0.041 - i * 0.0245; body.rod(glass, 0x0d1a17, -0.034, 0.006, z, 0.0095, 0.044, { seg: 14 }); for (const q of [-0.008, 0.004, 0.016]) body.rod(glow, hdr(beam, 1.2), -0.034, 0.006 + q, z, 0.0098, 0.0035, { seg: 14 }); body.rod(chrome, brass, -0.034, -0.0225, z, 0.01, 0.014, { seg: 14 }); body.rod(chrome, brass, -0.034, -0.0298, z, 0.0112, 0.002, { seg: 14 }); body.rod(satin, 0x3b424f, -0.034, 0.0285, z, 0.0095, 0.002, { top: 0.007, seg: 14 }); }
    body.box(rubber, 0x22252c, -0.0385, -0.001, -0.09, 0.0125, 0.008, 0.126, { r: 0.002 });
    // Barrel, tube, clamp, sighting rib
    body.rod(metal, steel, 0, 0.03, -0.43, 0.0155, 0.45, { axis: 'z', seg: 22 }); body.rod(metal, 0x4a515d, 0, 0.03, -0.643, 0.0185, 0.06, { axis: 'z', seg: 22 }); body.rod(rubber, 0x040506, 0, 0.03, -0.6735, 0.0125, 0.001, { axis: 'z', seg: 18 });
    both((e) => { for (let i = 0; i < 3; i++) body.box(rubber, 0x050608, e * 0.0178, 0.034, -0.626 - i * 0.016, 0.003, 0.012, 0.007, { r: 0.001 }); });
    body.rod(metal, 0x4a515d, 0, -0.006, -0.39, 0.0145, 0.38, { axis: 'z', seg: 20 }); body.rod(satin, 0x3b424f, 0, -0.006, -0.585, 0.0165, 0.026, { axis: 'z', seg: 20 }); for (let i = 0; i < 3; i++) body.rod(rubber, black, 0, -0.006, -0.578 - i * 0.007, 0.0169, 0.002, { axis: 'z', seg: 20 });
    body.add(profile([[-0.014, 0.05], [-0.0215, 0.034], [-0.0205, -0.012], [-0.011, -0.025], [0.011, -0.025], [0.0205, -0.012], [0.0215, 0.034], [0.014, 0.05]], 0.016, { front: true, round: 0.008, bevel: 0.002 }), satin, 0x3b424f, { z: -0.535 });
    body.box(satin, black, 0, 0.0505, -0.4, 0.0085, 0.003, 0.51, { r: 0.001 }); for (let i = 0; i < 12; i++) body.box(satin, black, 0, 0.047, -0.24 - i * 0.035, 0.0055, 0.007, 0.008, { r: 0.001 });
    body.ball(glow, hdr('#ffb52e', 3), 0, 0.0545, -0.645, 0.003, 0.003, 0.003, 8); both((e) => body.box(satin, black, e * 0.0075, 0.052, 0.012, 0.005, 0.009, 0.012, { r: 0.0012 }));
    // Stock and grip from one piece of wood
    const w = 0x8a5030;
    body.add(profile([[0.046, 0.026], [0.014, -0.02], [0.04, -0.128], [0.052, -0.134], [0.088, -0.128], [0.078, -0.066], [0.105, -0.052], [0.285, -0.108], [0.285, -0.01], [0.13, 0.006], [0.075, 0.03]], 0.04, { bevel: 0.011, round: 0.012 }), wood, w);
    both((e) => { for (let i = 0; i < 6; i++) body.box(rubber, 0x3a2115, e * 0.0197, -0.05 - i * 0.012, 0.047 + i * 0.0027, 0.0012, 0.0035, 0.026, { rx: -0.3, r: 0.0004 }); });
    body.box(satin, 0x3b424f, 0, -0.059, 0.277, 0.0412, 0.094, 0.004, { r: 0.0015 }); body.add(profile([[0.284, -0.008], [0.284, -0.111], [0.303, -0.107], [0.303, -0.014]], 0.042, { bevel: 0.007 }), rubber, black);
    trigger(0.002, -0.027, 0.066);
    // Pump
    slide.add(profile([[-0.286, 0.006], [-0.286, -0.026], [-0.3, -0.035], [-0.425, -0.035], [-0.438, -0.026], [-0.438, 0.006]], 0.05, { bevel: 0.011, round: 0.006 }), wood, w);
    for (let i = 0; i < 8; i++) slide.add(profile([[-0.0245, 0.0], [-0.0255, -0.018], [-0.0155, -0.0358], [0.0155, -0.0358], [0.0255, -0.018], [0.0245, 0.0]], 0.0045, { front: true, round: 0.006, bevel: 0.001 }), rubber, 0x3a2115, { z: -0.307 - i * 0.0155 });
    both((e) => slide.box(metal, steel, e * 0.0165, 0.004, -0.25, 0.003, 0.009, 0.1, { r: 0.001 }));
    muzzle = new THREE.Vector3(0, 0.03, -0.68); sight = 0.066; screen = [-0.0375, 0.05, 0.03, -0.3, -0.12, 0.032];
    body.box(satin, 0x14171d, -0.0365, 0.0485, 0.0245, 0.037, 0.0235, 0.009, { rx: -0.3, ry: -0.12, r: 0.003 }); body.box(satin, 0x14171d, -0.025, 0.035, 0.018, 0.012, 0.02, 0.014, { r: 0.002 });
    // Heat shield over the barrel, with the charge showing through its slots
    both((e) => {
      body.add(profile([[-0.235, 0.046], [-0.235, 0.024], [-0.25, 0.018], [-0.49, 0.018], [-0.505, 0.026], [-0.505, 0.046]], 0.0035, { bevel: 0.001, round: 0.004 }), satin, 0x3b424f, { x: e * 0.0185 });
      for (let i = 0; i < 7; i++) { body.box(rubber, 0x030405, e * 0.0204, 0.032, -0.268 - i * 0.034, 0.0012, 0.0085, 0.022, { r: 0.0008 }); body.box(glow, hdr(beam, 1.1), e * 0.0211, 0.032, -0.268 - i * 0.034, 0.0005, 0.0026, 0.016, { r: 0.0002 }); }
      body.box(metal, steel, e * 0.0206, -0.04, 0.2, 0.002, 0.03, 0.07, { rx: 0.2, r: 0.0008 }); body.box(rubber, 0x3a2115, e * 0.0212, -0.04, 0.2, 0.0012, 0.018, 0.052, { rx: 0.2, r: 0.0005 }); // Inlay in the stock
    });
    body.add(new THREE.TorusGeometry(0.0155, 0.0018, 6, 22), glow, hdr(beam, 1), { y: 0.03, z: -0.6735 });
    // Two cells, seen only while the left hand loads them
    for (const [x, y] of [[-0.011, -0.004], [0.009, 0.004]]) { mag.rod(glass, 0x0d1a17, x, y - 0.03, -0.075, 0.0095, 0.05, { axis: 'z', seg: 14 }); for (const q of [-0.012, 0, 0.012]) mag.rod(glow, hdr(beam, 0.9), x, y - 0.03, -0.079 + q, 0.0099, 0.004, { axis: 'z', seg: 14 }); mag.rod(chrome, brass, x, y - 0.03, -0.05, 0.0104, 0.012, { axis: 'z', seg: 14 }); }
    if (hands) { glove(body, 0.005, -0.072, 0.048, -tilt, 0); arm(body, 0.01, -0.09, 0.085, 0.3, 0.18); cradle(off, 0, 0, 0); arm(off, -0.045, -0.025, 0.035, 0.3, -0.6); }
  }
  const root = new THREE.Group(), hand = new THREE.Group(), slideGroup = slide.build(m.model), magGroup = id === 'shotgun' && !hands ? new THREE.Group() : mag.build(m.model);
  root.add(body.build(m.model), magGroup, slideGroup);
  let counter: Counter | null = null;
  if (hands) {
    hand.add(off.build(m.model)); hand.position.set(...RELOADS[id].rest); root.add(hand);
    counter = new Counter(beam, screen[5]); counter.mesh.position.set(screen[0], screen[1], screen[2]); counter.mesh.rotation.set(screen[3], screen[4], 0, 'YXZ'); root.add(counter.mesh);
  }
  root.traverse((o) => { o.frustumCulled = false; });
  return { root, mag: magGroup, slide: slideGroup, hand, muzzle, sight, counter };
}
