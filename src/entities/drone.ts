import * as THREE from 'three';
import { hdr, type Materials } from '../world/materials';
import { SURF, Sculpt, bevelBox, profile, tube, type Ring, type V3 } from '../world/sculpt';

/**
 * Orison's gun drone, looking along -z, origin in the middle of the body.
 * Two meshes: everything solid, and the four rotors, which `spinRotors` turns.
 */
const RX = 0.37, RZ = 0.3, RY = 0.02;
const ROTORS: [x: number, z: number][] = [[-RX, -RZ], [RX, -RZ], [-RX, RZ], [RX, RZ]];
const WHITE = 0xb4bac5, GREY = 0x8f97a6, DARK = 0x23272f, BLACK = 0x0c0d10, BLUE = 0x1f55c8, RED = '#ff0d18';

/** A tube that runs along z. Rings are [z, half width, half height, x, drop]. */
const hull = (rings: Ring[], o: Parameters<typeof tube>[1] = {}) => tube(rings, { seg: 24, square: 2.5, ...o }).rotateX(Math.PI / 2);
/** Points run up the outside, then down the inside. */
const lathe = (pts: [number, number][], seg: number) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

function body(): Sculpt {
  const s = new Sculpt();
  const shell = (k: number, from = -1, to = 1): Ring[] => ([[-0.235, 0.082, 0.052], [-0.2, 0.116, 0.074], [-0.1, 0.146, 0.094], [0.02, 0.15, 0.097], [0.13, 0.126, 0.083], [0.22, 0.086, 0.058], [0.262, 0.05, 0.034]] as Ring[])
    .filter(([z]) => z >= from && z <= to).map(([z, w, h]) => [z, w * k, h * k, 0, -0.03]);
  // White shell over a dark belly, with a gap between them
  s.add(hull(shell(1)), SURF.paint, WHITE, {}, 50);
  s.add(hull([[-0.215, 0.07, 0.035], [-0.16, 0.115, 0.06], [-0.04, 0.142, 0.072], [0.1, 0.13, 0.068], [0.2, 0.085, 0.045], [0.235, 0.05, 0.025]].map(([z, w, h]) => [z, w, h, 0, 0.055] as Ring)), SURF.polymer, DARK, {}, 50);
  s.add(hull([[-0.21, 0.108, 0.012], [-0.1, 0.153, 0.013], [0.02, 0.158, 0.013], [0.13, 0.133, 0.012], [0.225, 0.088, 0.01]].map(([z, w, h]) => [z, w, h, 0, 0.014] as Ring), { square: 3 }), SURF.rubber, BLACK, {}, 50);
  s.add(hull([[0.088, 0.139, 0.0915, 0, -0.03], [0.116, 0.1325, 0.0875, 0, -0.03]], { smooth: 1 }), SURF.paint, BLUE, {}, 50); // Company colour
  for (const [a, b, w] of [[-0.122, 0.1445, 0.093], [0.03, 0.1505, 0.0975]]) s.add(hull([[a, b, w, 0, -0.03], [a + 0.004, b + 0.0004, w + 0.0003, 0, -0.03]], { smooth: 1 }), SURF.rubber, BLACK, {}, 50); // Seams

  // Spine with cooling slots, and a sensor hump
  s.add(profile([[-0.13, 0.112], [-0.09, 0.14], [0.08, 0.142], [0.2, 0.1], [0.2, 0.07], [-0.13, 0.09]], 0.07, { bevel: 0.009, round: 0.012 }), SURF.armour, GREY);
  for (let i = 0; i < 5; i++) s.box(SURF.rubber, BLACK, 0, 0.142, -0.05 + i * 0.026, 0.046, 0.006, 0.012, { r: 0.002 });
  for (const e of [-1, 1]) for (const z of [-0.075, 0.0]) s.rod(SURF.alu, 0x5b616c, e * 0.075, 0.115, z, 0.0055, 0.008, { seg: 8 });
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s.box(SURF.rubber, BLACK, e * 0.147, 0.03, -0.03 + i * 0.022, 0.012, 0.034, 0.009, { rx: 0.35, r: 0.002 });

  // Bolted plates over the shoulders, a hatch on each side of the spine, and a chin
  for (const e of [-1, 1]) {
    for (const [z, w] of [[-0.075, 0.132], [0.085, 0.128]]) {
      s.box(SURF.armour, GREY, e * w, 0.052, z, 0.05, 0.05, 0.088, { rz: e * -0.62, r: 0.012 });
      for (const k of [-1, 1]) s.rod(SURF.steel, 0x4a505b, e * (w + 0.0145), 0.0715, z + k * 0.03, 0.005, 0.012, { seg: 6 });
    }
    s.box(SURF.satin, 0xaab1bd, e * 0.066, 0.1165, 0.052, 0.05, 0.008, 0.06, { rz: e * -0.3, r: 0.003 }); s.box(SURF.rubber, BLACK, e * 0.072, 0.1185, 0.069, 0.02, 0.006, 0.006, { rz: e * -0.3, r: 0.001 });
  }
  s.box(SURF.armour, GREY, 0, -0.082, -0.195, 0.09, 0.03, 0.075, { rx: 0.35, r: 0.011 });

  // Eye: lens in a deep collar, under two slanted brows
  s.rod(SURF.polymer, DARK, 0, 0.0, -0.225, 0.074, 0.07, { axis: 'z', top: 0.08, seg: 24 });
  s.add(new THREE.TorusGeometry(0.071, 0.009, 8, 28), SURF.alu, 0x6b717d, { z: -0.259 });
  s.add(new THREE.TorusGeometry(0.056, 0.0045, 6, 28), SURF.glow, hdr(RED, 1.6), { z: -0.262 });
  s.ball(SURF.glass, 0x090a0d, 0, 0, -0.247, 0.052, 0.052, 0.05, 18);
  s.ball(SURF.glow, hdr(RED, 0.9), 0, 0, -0.28, 0.029, 0.029, 0.02, 16); s.ball(SURF.glow, hdr('#ff2a26', 6), 0, 0, -0.289, 0.017, 0.017, 0.015, 12);
  for (const e of [-1, 1]) {
    s.box(SURF.paint, WHITE, e * 0.047, 0.068, -0.243, 0.098, 0.03, 0.085, { rz: e * 0.32, r: 0.01 });
    s.box(SURF.armour, GREY, e * 0.092, -0.025, -0.215, 0.028, 0.07, 0.07, { ry: e * -0.35, r: 0.01 });
    s.rod(SURF.glass, 0x101a2a, e * 0.092, -0.012, -0.253, 0.009, 0.01, { axis: 'z', seg: 10 });
  }

  // Gun on a swivel, with a drum on one side. The tip sits at Enemy.muzzle().
  s.rod(SURF.steel, 0x4a505b, 0, -0.128, -0.05, 0.036, 0.035, { seg: 16 });
  s.box(SURF.steel, 0x32373f, 0, -0.17, -0.07, 0.05, 0.058, 0.2, { r: 0.012 }); s.box(SURF.polymer, DARK, 0, -0.17, -0.19, 0.038, 0.042, 0.07, { r: 0.01 });
  s.rod(SURF.steel, 0x4a505b, 0, -0.17, -0.27, 0.011, 0.12, { axis: 'z', seg: 10 }); s.rod(SURF.steel, 0x1a1d22, 0, -0.17, -0.325, 0.018, 0.05, { axis: 'z', seg: 12 }); s.rod(SURF.rubber, 0x020203, 0, -0.17, -0.3505, 0.009, 0.002, { axis: 'z', seg: 10 });
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s.box(SURF.rubber, BLACK, e * 0.019, -0.168, -0.172 - i * 0.017, 0.004, 0.02, 0.009, { r: 0.001 });
  s.rod(SURF.steel, 0x2c3038, 0.047, -0.175, -0.05, 0.046, 0.046, { axis: 'x', seg: 18 }); s.rod(SURF.paint, 0xb3282c, 0.0705, -0.175, -0.05, 0.03, 0.004, { axis: 'x', seg: 16 }); s.rod(SURF.alu, 0x6b717d, 0.073, -0.175, -0.05, 0.01, 0.005, { axis: 'x', seg: 8 });
  s.limb(SURF.rubber, BLACK, [-0.02, -0.16, 0.02], [-0.045, -0.09, 0.1], [[0, 0.007, 0.007], [0.5, 0.008, 0.008, 0, 0.012], [1, 0.007, 0.007]], { seg: 7 });

  // Skids
  for (const e of [-1, 1]) {
    s.limb(SURF.alu, GREY, [e * 0.125, -0.212, -0.13], [e * 0.125, -0.212, 0.15], [[0, 0.008, 0.008], [1, 0.008, 0.008]], { seg: 8, smooth: 1 });
    for (const z of [-0.07, 0.09]) s.limb(SURF.polymer, DARK, [e * 0.085, -0.09, z], [e * 0.125, -0.212, z], [[0, 0.012, 0.012], [1, 0.007, 0.007]], { seg: 8, smooth: 1 });
  }
  // Tail: exhaust, lamp, two aerials
  s.rod(SURF.rubber, BLACK, 0, 0.028, 0.262, 0.03, 0.02, { axis: 'z', seg: 14 }); s.rod(SURF.glow, hdr('#ffffff', 1.4), 0, 0.028, 0.2725, 0.012, 0.003, { axis: 'z', seg: 10 });
  for (const e of [-1, 1]) s.limb(SURF.rubber, BLACK, [e * 0.035, 0.08, 0.19], [e * 0.075, 0.23, 0.29], [[0, 0.006, 0.006], [0.12, 0.0035, 0.0035], [1, 0.002, 0.002]], { seg: 6, smooth: 1 });

  // Arms and rotor guards
  const guard = lathe([[0.151, -0.03], [0.163, -0.036], [0.172, -0.026], [0.176, 0], [0.173, 0.024], [0.163, 0.034], [0.153, 0.03], [0.149, 0], [0.151, -0.03]], 36);
  for (const [x, z] of ROTORS) {
    const ex = Math.sign(x), ez = Math.sign(z), root: V3 = [ex * 0.1, 0, ez * 0.09], hub: V3 = [x, RY - 0.032, z], out = Math.atan2(ez * RZ, ex * RX);
    s.limb(SURF.polymer, DARK, root, hub, [[0, 0.03, 0.03], [0.4, 0.02, 0.02], [1, 0.011, 0.011]], { seg: 10 });
    s.limb(SURF.paint, WHITE, root, hub, [[0.08, 0.034, 0.034], [0.14, 0.037, 0.037], [0.4, 0.027, 0.027], [0.44, 0.022, 0.022]], { seg: 12, square: 3, smooth: 1 });
    s.add(guard, SURF.paint, WHITE, { x, y: RY, z });
    for (let i = 0; i < 4; i++) { // Clamps where the guard is joined
      const a = out + Math.PI / 4 + (i * Math.PI) / 2, at = (k: number, y: number) => ({ x: x + Math.cos(a) * k, y: RY + y, z: z + Math.sin(a) * k, ry: -a });
      s.add(bevelBox(0.036, 0.077, 0.026, 0.007), SURF.satin, 0x3a404b, at(0.1625, -0.001)); s.add(bevelBox(0.012, 0.004, 0.012, 0.0015), SURF.steel, GREY, at(0.1625, 0.0385));
    }
    s.box(SURF.steel, 0x32373f, ex * 0.128, -0.004, ez * 0.112, 0.05, 0.062, 0.05, { ry: -out, r: 0.014 });
    s.rod(SURF.steel, 0x4a505b, x, RY - 0.025, z, 0.026, 0.032, { seg: 14 });
    for (const a of [out - 1.25, out + 1.25, out]) s.limb(SURF.polymer, DARK, hub, [x + Math.cos(a) * 0.155, RY - 0.026, z + Math.sin(a) * 0.155], [[0, 0.007, 0.007], [1, 0.005, 0.005]], { seg: 6, smooth: 1 });
    // Lamp along the outer edge: red in front, white behind, so you can tell which way it faces
    s.add(new THREE.TorusGeometry(0.1755, 0.0055, 6, 14, 1).rotateX(Math.PI / 2), SURF.glow, hdr(z < 0 ? RED : '#ffffff', z < 0 ? 1.7 : 1), new THREE.Matrix4().makeRotationY(0.5 - out).setPosition(x, RY, z));
    s.add(new THREE.TorusGeometry(0.1745, 0.007, 6, 12, 0.7).rotateX(Math.PI / 2), SURF.paint, BLUE, new THREE.Matrix4().makeRotationY(0.35 - out + Math.PI * 0.5).setPosition(x, RY + 0.012, z));
  }
  return s;
}

function rotor(): THREE.BufferGeometry {
  const s = new Sculpt();
  for (let i = 0; i < 3; i++) {
    s.base = new THREE.Matrix4().makeRotationY((i * Math.PI * 2) / 3);
    s.box(SURF.satin, 0x343a45, 0.072, 0, 0, 0.112, 0.005, 0.03, { rx: 0.32, r: 0.002 }); s.box(SURF.satin, 0xd5dae3, 0.134, 0, 0, 0.018, 0.0055, 0.029, { rx: 0.32, r: 0.002 });
  }
  s.base = null;
  s.rod(SURF.alu, 0x6b717d, 0, 0.004, 0, 0.018, 0.018, { seg: 12 }); s.ball(SURF.steel, 0x8b919c, 0, 0.013, 0, 0.013, 0.009, 0.013, 10);
  return s.merge();
}

/** The same shape with every lamp out, for wrecks. */
function unlit(lit: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = lit.clone(), c = g.attributes.color, surf = g.attributes.surf;
  for (let i = 0; i < c.count; i++) if (surf.getZ(i) > 0) { c.setXYZ(i, 0.02, 0.012, 0.014); surf.setXYZW(i, 0.2, 0.3, 0, 1.5); }
  return g;
}

const wrecks = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same shape after a hit: soot on one shoulder and on one rotor guard, and the lamps of one rotor dead. The eye stays lit: whoever has one is still in the fight. */
function sooty(clean: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = clean.clone(), { position: p, color: c, surf } = g.attributes;
  for (let i = 0; i < c.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (surf.getZ(i) > 0) { if (x > 0.17 && z < -0.1) { c.setXYZ(i, 0.02, 0.012, 0.014); surf.setXYZW(i, 0.2, 0.3, 0, 1.5); } continue; }
    // Torn edges on both burns
    const torn = 0.03 * Math.sin(x * 71 + z * 43) * Math.sin(y * 83 + x * 37), burn = (a: number, b: number, d: number, r: number) => Math.max(0, Math.min(1, (r - Math.hypot(x - a, y - b, z - d) + torn) / 0.07));
    const soot = Math.max(burn(0.1, 0.06, -0.04, 0.19), burn(RX + 0.09, RY, -RZ - 0.05, 0.25)), k = 1 - 0.92 * soot; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
    surf.setY(i, surf.getY(i) * (1 - soot)); surf.setW(i, surf.getW(i) * (1 - 0.94 * soot)); // Soot does not shine, or the coat over the paint hides it. The first number names the surface: never touch it
  }
  return g;
}
const hurts = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Shows on a drone that it has been hit. */
export function limpAlong(solid: THREE.Mesh) { solid.geometry = hurts.get(solid.geometry) ?? solid.geometry; }

/** Puts the lamps out on a drone that has been shot down. */
export function goDark(solid: THREE.Mesh) { solid.geometry = wrecks.get(solid.geometry) ?? solid.geometry; }

export function droneModel(m: Materials): THREE.Group {
  const root = new THREE.Group(), frame = body().build(m.model), solid = frame.children[0] as THREE.Mesh;
  const hurt = sooty(solid.geometry); hurts.set(solid.geometry, hurt); wrecks.set(solid.geometry, unlit(solid.geometry)); wrecks.set(hurt, unlit(hurt));
  const rotors = new THREE.InstancedMesh(rotor(), m.model, ROTORS.length);
  spinRotors(rotors, 0);
  frame.add(rotors); root.add(frame);
  return root;
}

const turn = new THREE.Matrix4();
/** Neighbours turn in opposite directions, as on a real one. `limp`: one in front has been hit and drags behind. */
export function spinRotors(rotors: THREE.InstancedMesh, angle: number, limp = false) {
  ROTORS.forEach(([x, z], i) => rotors.setMatrixAt(i, turn.makeRotationY((x * z > 0 ? angle : -angle) * (limp && i === 1 ? 0.21 : 1)).setPosition(x, RY, z)));
  rotors.instanceMatrix.needsUpdate = true;
}
