import * as THREE from 'three';

/**
 * Walls with rooms behind their windows. Nothing is modelled: for every pixel of glass the shader follows
 * the line of sight into an imagined box and draws the wall, ceiling, lamp, shelf or person it would meet,
 * so rooms shift correctly as you walk past.
 * Works for walls that stand square to the world and are never rotated, which all buildings here are.
 */
export interface Rooms {
  /** Red: glass. Green: height of the surface. */
  detail: THREE.Texture;
  /** Windows across and up in one repeat of the texture, and the size of one in metres. */
  cells: [number, number]; size: [number, number];
  /** Share of rooms with the light on. */
  lit: number;
  shop?: boolean; homes?: boolean;
}

export function roomy(mat: THREE.MeshStandardMaterial, o: Rooms): THREE.MeshStandardMaterial {
  const uniforms = { uDetail: { value: o.detail }, uCells: { value: new THREE.Vector2(...o.cells) }, uSize: { value: new THREE.Vector2(...o.size) }, uLit: { value: o.lit } };
  // Freed with the material, like its other textures.
  mat.addEventListener('dispose', () => o.detail.dispose());
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz; vFace = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uDetail; uniform vec2 uCells, uSize; uniform float uLit; varying vec3 vAt, vFace;
        ${o.shop ? 'const int KIND[20] = int[20](1, 1, 0, 0, 0, 2, 3, 0, 0, 3, 3, 0, 3, 0, 0, 0, 2, 3, 1, 3);' : ''}
        float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float box2(vec2 p, vec2 lo, vec2 hi) { vec2 a = step(lo, p) * step(p, hi); return a.x * a.y; }
        vec3 tone(float h) { return h < 0.34 ? vec3(1.0, 0.68, 0.34) : h < 0.55 ? vec3(1.0, 0.82, 0.58) : h < 0.80 ? vec3(0.52, 0.78, 1.0) : h < 0.9 ? vec3(0.72, 0.9, 1.0) : h < 0.95 ? vec3(1.0, 0.28, 0.6) : vec3(0.3, 0.95, 1.0); }
        /** Light that comes out of one window. c is the place on the glass, in metres; d the line of sight, z inward. */
        vec3 room(vec2 id, vec2 c, vec3 d, vec2 size, float blur) {
          float h = h1(id), k = h1(id + 17.3), j = h1(id.yx + 5.1), floorOn = step(0.86, h1(vec2(id.y, floor(id.x / 9.0))));
          float on = step(1.0 - max(uLit, floorOn * 0.8), h);
          vec3 light = tone(k); float power = on * (0.45 + 0.75 * j);
          float deep = ${o.shop ? '4.6' : '2.6 + 2.4 * j'};
          // Never divide by a line of sight that runs level with a wall.
          d = mix(vec3(-1.0), vec3(1.0), step(0.0, d)) * max(abs(d), vec3(1e-3)); d.z = max(d.z, 0.02);
          vec3 far = vec3(size, deep), t3 = max((step(0.0, d) * far - vec3(c, 0.0)) / d, vec3(0.0)); t3.z = deep / d.z;
          float t = min(t3.x, min(t3.y, t3.z)); vec3 p = vec3(c, 0.0) + d * t; vec2 q = p.xy / size;
          vec3 paper = mix(vec3(0.62, 0.55, 0.47), vec3(0.42, 0.5, 0.58), step(0.5, h1(id + 3.7))) * (0.75 + 0.35 * j), col;
          float shade = 1.0 - 0.45 * clamp(p.z / deep, 0.0, 1.0);
          if (t == t3.y) {
            // Ceiling with a lamp, or the floor
            col = d.y > 0.0 ? vec3(0.42) + 1.5 * box2(vec2(abs(q.x - 0.5), p.z), vec2(0.0, deep * 0.25), vec2(0.2, deep * 0.7)) : vec3(0.16, 0.13, 0.11);
          } else {
            bool back = t == t3.z; float along = back ? p.x : p.z, len = back ? size.x : deep, cell; col = paper * (back ? 1.0 : 0.7) * (0.6 + 0.4 * q.y);
            ${o.shop ? `
            // What is inside follows the name on the board: shelves, a bar, machines, or a clean white room
            int kind = KIND[int(mod(id.x, 10.0)) + (mod(id.y, 2.0) > 0.5 ? 0 : 10)];
            float sy = p.y / 0.52, row = floor(sy), fy = fract(sy), n = floor(along * 6.0), g = h1(vec2(n, row) + id * 7.0);
            float tall = 0.35 + 0.5 * fract(g * 9.0);
            vec3 goods = 0.25 + 0.75 * vec3(fract(g * 13.0), fract(g * 29.0), fract(g * 47.0));
            if (kind == 0 && row < 5.0 && blur < 1.0) col = fy < 0.09 ? vec3(0.75) : fy < tall && fract(along * 6.0) > 0.12 ? goods * 0.85 : vec3(0.07, 0.065, 0.06);
            else if (kind == 1) {
              col = vec3(0.30, 0.15, 0.08) * (0.7 + 0.3 * step(0.06, fract(along * 5.0))); if (p.y < 1.05) col = vec3(0.13, 0.06, 0.035);
              if (back && p.y > 1.3 && p.y < 2.5) col = fy < 0.08 ? vec3(0.5, 0.3, 0.16) : fract(along * 9.0) > 0.35 && fy < 0.45 + 0.35 * fract(g * 5.0) ? goods * vec3(0.9, 0.6, 0.3) : vec3(0.10, 0.05, 0.03);
              float lx = abs(fract(along / 1.2) - 0.5) * 1.2; if (length(vec2(lx, p.y - 2.85)) < 0.16) col = vec3(5.0, 2.1, 0.8);
            } else if (kind == 2) {
              float m = floor(along / 0.75), fx = fract(along / 0.75), q2 = h1(vec2(m, id.x + 2.0)); vec3 neon = q2 < 0.33 ? vec3(0.2, 1.4, 2.2) : q2 < 0.66 ? vec3(2.2, 0.3, 1.2) : vec3(1.9, 1.4, 0.3);
              col = vec3(0.03, 0.025, 0.06); if (p.y < 1.95 && fx > 0.08) { col = vec3(0.09, 0.08, 0.14); if (p.y > 1.0 && p.y < 1.55 && fx > 0.18 && fx < 0.9) col = neon * (0.45 + 0.55 * step(0.5, h1(floor(vec2(fx, p.y) * 14.0) + m))); if (p.y > 1.7) col = neon * 0.8; }
            } else if (kind == 3) {
              col = vec3(0.72, 0.78, 0.8) * (0.75 + 0.25 * step(0.05, fract(along * 3.0)) * step(0.05, fract(p.y * 3.0))); if (p.y < 0.95) col = vec3(0.32, 0.35, 0.38);
              if (back && abs(along - len * 0.5) < 0.9 && p.y > 1.2 && p.y < 2.2) col = vec3(0.35, 1.15, 1.3);
            }` : `
            // Furniture along the wall, a picture or a screen above it
            cell = h1(vec2(floor(along / 0.8), id.x + id.y * 3.0));
            if (p.y < 0.35 + cell * 1.25) col = mix(vec3(0.09, 0.07, 0.06), vec3(0.2, 0.17, 0.15), fract(cell * 7.0));
            float mid = abs(along - len * (0.3 + 0.4 * k));
            if (back && mid < 0.55 && abs(p.y - 1.95) < 0.32) col = h > 0.93 ? vec3(0.4, 1.1, 1.7) : vec3(0.12, 0.13, 0.17) + 0.25 * vec3(k, j, h);`}
          }
          col *= light * power * shade;
          // Somebody standing or sitting inside, dark against the light
          float who = h1(id + 41.0);
          if (who > ${o.shop ? '0.45' : '0.84'}) {
            float z = ${o.shop ? '1.7' : '1.1'}; vec2 at = c + d.xy * (z / max(d.z, 0.05)); float x = at.x - size.x * (0.25 + 0.5 * fract(who * 31.0)), tall = 1.52 + 0.2 * fract(who * 53.0);
            float body = step(length(vec2(x, (at.y - tall) * 0.85)), 0.115) + step(abs(x), 0.21 - 0.07 * smoothstep(tall - 0.5, tall - 0.12, at.y)) * step(at.y, tall - 0.13);
            col *= 1.0 - 0.9 * min(1.0, body);
          }
          ${o.shop ? '' : `
          // Curtains from the sides, or slats
          float veil = h1(id + 9.0), cx = c.x / size.x;
          if (veil > ${o.homes ? '0.35' : '0.72'}) { float shut = ${o.homes ? '0.12 + 0.4' : '0.1 + 0.3'} * fract(veil * 23.0); if (cx < 0.12 + shut || cx > 0.88 - shut * 0.7) col = light * power * (0.20 + 0.10 * sin(c.x * 58.0)) * vec3(0.9, 0.72, 0.62); }
          else if (veil < 0.2) col *= mix(0.45, 0.12 + 0.88 * step(0.45, fract(c.y * 13.0)), 1.0 - blur);`}
          return mix(col, light * power * ${o.shop ? '0.42' : '0.3'}, blur * 0.75);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 skin = texture2D(uDetail, vMapUv).rgb; float side = step(abs(vFace.y), 0.5), glass = smoothstep(0.35, 0.65, skin.r) * side; vec3 inside = vec3(0.0);
        if (side < 0.5) diffuseColor.rgb = vec3(0.07, 0.075, 0.09);
        if (glass > 0.01) {
          vec2 cell = vMapUv * uCells, id = floor(cell), f = fract(cell), size = uSize; float blur = smoothstep(0.12, 0.5, max(fwidth(cell.x), fwidth(cell.y)));
          ${o.shop || o.homes ? '' : 'if (h1(vec2(floor(id.x * 0.5), id.y) + 2.2) > 0.45) { f.x = (f.x + mod(id.x, 2.0)) * 0.5; id.x = floor(id.x * 0.5) + 500.0; size.x *= 2.0; } // Some rooms are two windows wide'}
          vec3 look = normalize(vAt - cameraPosition), out3 = normalize(vFace), across = cross(vec3(0.0, 1.0, 0.0), out3);
          inside = room(id, f * size, vec3(dot(look, across), look.y, max(0.0, -dot(look, out3))), size, blur) * glass;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.025, 0.035), glass);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.07, glass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.55, glass);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float reach = 1.0 - smoothstep(18.0, 45.0, length(vViewPosition));
          if (reach > 0.0 && side > 0.5) {
            vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            vec2 dh = vec2(texture2D(uDetail, vMapUv + dx).g - skin.g, texture2D(uDetail, vMapUv + dy).g - skin.g) * 0.09 * reach * (1.0 - glass); vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
            normal = normalize(abs(det) * normal - grad * min(1.0, 1.1 * abs(det) / max(length(grad), 1e-9)));
          }
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += inside * ${o.shop ? '0.85' : '1.0'};`)
      // Glass mirrors the neon opposite.
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= mix(1.0, 1.7, glass);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(4.0, 0.9, glass)));');
  };
  mat.customProgramCacheKey = () => `rooms${o.shop ? 's' : ''}${o.homes ? 'h' : ''}`;
  return mat;
}
