import * as THREE from 'three';
import { DETAIL } from './detail';
import { modelMaterial, type Climate } from './sculpt';
import { woundedMaterial } from '../entities/wounds';
import { pick, seeded } from './random';
import { roomy } from './facadeMaterial';
import { BAY, FACADE_TILE, FLOOR, SHOP_TILE, facade, grit, shopfronts, slabs, softDot, type FacadeStyle } from './textures';

/** A colour brighter than white, so bloom picks it up. */
export const hdr = (c: THREE.ColorRepresentation, k: number) => new THREE.Color(c).multiplyScalar(k);

/**
 * The shared palette. Every solid thing in the game uses one of these and tints it per shape,
 * which is what lets the Batcher merge a whole map.
 */
export function makeMaterials(climate?: Climate) {
  /** `dull` things are too dark or too small to be missed in the puddles of a phone. */
  const dull = <T extends THREE.Material>(m: T): T => { m.userData.dull = true; return m; };
  const std = (o: THREE.MeshStandardMaterialParameters, tile?: [number, number]) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
    if (tile) m.userData.tile = tile;
    return m;
  };
  const grain = grit(3, 205, 60);
  const dot = softDot();
  const facadeMat = (style: FacadeStyle, seed: number) => {
    const { map, detail } = facade(style, seed), homes = style === 'homes';
    return roomy(std({ map, roughness: style === 'fins' ? 0.42 : 0.62, metalness: style === 'homes' ? 0 : 0.25 }, FACADE_TILE), { detail, cells: [8, 16], size: [BAY, FLOOR], lit: homes ? 0.42 : 0.24, homes });
  };
  const cast = slabs('concrete', 61), sheet = slabs('sheet', 62);
  const shops = shopfronts(11);
  return {
    /** For everything made with Sculpt: cars, people, barriers, crates. */
    model: modelMaterial(climate),
    /** The same for everybody who can be shot: it also shows the marks on them. */
    foe: woundedMaterial(climate),
    matte: dull(std({ map: grain, roughness: 0.92, metalness: 0 }, [3, 3])),
    metal: dull(std({ map: grain, roughness: 0.45, metalness: 0.45 }, [3, 3])),
    /** Dull on purpose: a shiny gun under a lamp would hide the sights. */
    gun: dull(std({ map: grain, roughness: 0.78, metalness: 0.2, envMapIntensity: 0.5 }, [3, 3])),
    paint: dull(std({ roughness: 0.24, metalness: 0.55, envMapIntensity: 1.7 })),
    rubber: dull(std({ roughness: 0.95, metalness: 0 })),
    chrome: dull(std({ roughness: 0.18, metalness: 1, envMapIntensity: 1.8 })),
    darkGlass: dull(std({ roughness: 0.06, metalness: 0.9, color: 0x1a2230, envMapIntensity: 1.6 })),
    /** Unlit; its brightness comes from the tint, see `hdr`. */
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    /** Soft additive pool of light painted on a surface. */
    halo: new THREE.MeshBasicMaterial({
      map: dot, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }),
    facades: [facadeMat('grid', 21), facadeMat('ribbon', 32), facadeMat('fins', 43), facadeMat('homes', 54)],
    shops: roomy(std({ map: shops.map, emissiveMap: shops.glow, emissive: 0xffffff, emissiveIntensity: 1.35, roughness: 0.5, metalness: 0.15 }, SHOP_TILE), { detail: shops.detail, cells: [10, 2], size: [4, 4.2], lit: 1, shop: true }),
    /** Big poured shapes: the highway, pillars, parapets. */
    concrete: std({ map: cast.map, bumpMap: cast.bump, bumpScale: 2.2, roughness: 0.9, metalness: 0 }, [6, 6]),
    /** Walls and floors of riveted sheet. */
    sheet: std({ map: sheet.map, bumpMap: sheet.bump, bumpScale: 1.4, roughness: 0.42, metalness: 0.5 }, [2.95, 2.95]),
    dot,
  };
}
export type Materials = ReturnType<typeof makeMaterials>;

/** Takes a picture of the finished map from one spot, for metal, paint and glass to mirror. */
export function surroundings(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, hide: THREE.Object3D[] = []): THREE.Texture {
  // Hiding a lamp would change how many there are, and every material would be compiled twice
  const away = hide.flatMap((o) => { const l: THREE.Object3D[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh || (c as THREE.Points).isPoints) l.push(c); }); return l; });
  const was = away.map((o) => o.visible), gen = new THREE.PMREMGenerator(renderer);
  away.forEach((o) => { o.visible = false; });
  // What a phone leaves out of its puddles still belongs in this one picture
  const flat: THREE.Object3D[] = []; if (DETAIL.lite) scene.traverse((o) => { if (o.layers.mask === 2) { flat.push(o); o.layers.enable(0); } });
  const tex = whole(gen.fromScene(scene, 0.012, 0.3, 600, { size: 256, position: at }));
  away.forEach((o, i) => { o.visible = was[i]; }); flat.forEach((o) => o.layers.disable(0)); gen.dispose();
  return tex;
}
/** The picture of a render target. Disposing the picture alone would leave the target in memory. */
export const whole = (t: THREE.WebGLRenderTarget) => { t.texture.addEventListener('dispose', () => t.dispose()); return t.texture; };

/** Small fake studio of neon strips, so metal and glass always have something to reflect. */
export function neonEnvironment(renderer: THREE.WebGLRenderer, mood: 'city' | 'snow'): THREE.Texture {
  const scene = new THREE.Scene();
  const strips: [number, number, number, number, number, number, string, number][] = mood === 'city'
    ? [[-9, 4.5, -1, 0.4, 1.1, 8, '#ff2e7e', 9], [-9, 1.5, 3, 0.4, 0.7, 4, '#ffb45e', 6], [9, 5, -3, 0.4, 0.9, 7, '#2ad4ff', 9], [9, 2, 2, 0.4, 2.2, 1.4, '#8af0ff', 5], [0, 5, -10, 6, 0.8, 0.4, '#ffb45e', 7],
      [2, 9.5, 0, 0.5, 0.3, 13, '#c9d8ff', 6], [-3.5, 9.5, 0, 0.35, 0.3, 13, '#ffd9b0', 4], [-4, 3, 10, 5, 0.8, 0.4, '#8a5bff', 7]]
    : [[0, 9, 0, 14, 0.3, 14, '#8fb4e8', 1.4], [-9, 2, 0, 0.4, 2, 12, '#ffc98a', 4], [9, 2, 2, 0.4, 2, 12, '#a8cfff', 3]];
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(24, 24, 24), new THREE.MeshBasicMaterial({ color: mood === 'city' ? 0x080a14 : 0x141d2c, side: THREE.BackSide })));
  const slab = (x: number, y: number, z: number, w: number, h: number, d: number, c: THREE.Color) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); scene.add(m); };
  for (const [x, y, z, w, h, d, c, k] of strips) slab(x, y, z, w, h, d, hdr(c, k));
  if (mood === 'city') {
    // A street in miniature: towers with lit windows and signs, so reflections have lines and gaps in them
    const r = seeded(77);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + r() * 0.1, x = Math.cos(a) * 10.4, z = Math.sin(a) * 10.4, h = 2 + r() * 7;
      slab(x, h / 2 - 2.5, z, 0.9, h, 0.9, hdr(0x0d1122, 1));
      for (let k = 0; k < 7; k++) if (r() < 0.55) slab(x * 0.94, -1.6 + r() * h * 0.9, z * 0.94, 0.16 + r() * 0.5, 0.1 + r() * 0.35, 0.16 + r() * 0.5, hdr(pick(r, ['#ffcf8a', '#a8dcff', '#ff2e7e', '#2ad4ff', '#ffb45e', '#8a5bff']), 1.5 + r() * 5));
    }
    slab(0, -6, 0, 24, 0.2, 24, hdr(0x0a0c16, 1));
  }
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = whole(gen.fromScene(scene, 0.04));
  gen.dispose(); scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
  return tex;
}
