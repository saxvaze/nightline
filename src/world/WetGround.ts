import * as THREE from 'three';
import { noiseTexture } from './textures';

/** What people walk on. Each draws its own joints, wear and dirt, and says where water collects. Shapes are worked out per pixel, so they stay sharp underfoot. */
export type GroundKind = 'street' | 'pavement' | 'felt' | 'plate' | 'poured' | 'garden' | 'barrier' | 'plain';

/** Every kind sets: `tone` (multiplies the colour), `ht` (height in metres), `rut` (more or less water), `gloss` (roughness), `dye` (paint of its own, with its strength in w). `p` is metres on the map. */
const GROUND: Record<GroundKind, string> = {
  plain: '',
  street: /* glsl */`
    bool alley = p.x < -12.5 && p.y > 30.0, plaza = p.y < -66.2 && p.y > -122.0, road = !alley && !plaza && abs(p.x) < 8.0; float k = near2;
    if (alley) { // Setts, falling to a channel in the middle
      float row = floor(p.y / 0.125), jx = fract(p.x / 0.235 + mod(row, 2.0) * 0.5), jy = fract(p.y / 0.125), q = gh(vec2(floor(p.x / 0.235 + mod(row, 2.0) * 0.5), row)), mid = abs(p.y - 38.5);
      float gap = smoothstep(0.0, 0.07, min(jx, 1.0 - jx)) * smoothstep(0.0, 0.13, min(jy, 1.0 - jy)); tone = vec3(0.92, 0.95, 1.0) * (0.72 + 0.55 * q) * mix(0.8, mix(0.32, 1.0, gap), k); ht = gap * (0.012 + 0.005 * q) - 0.02 * smoothstep(0.35, 0.1, mid); rut = 0.13 * (1.0 - smoothstep(0.1, 0.5, mid)) - 0.03 * gap; gloss = -0.12 * gap;
      if (mid < 0.16) { float bar = step(0.42, fract(p.x / 0.045)); tone = vec3(0.26, 0.27, 0.30) * mix(0.7, mix(0.12, 1.2, bar), k); ht = bar * 0.012 - 0.03; gloss = -0.3; }
    } else if (plaza) { // Granite in rings round the kiosk, darker bands every few metres
      vec2 c = p - vec2(0.0, -92.0); float r = length(c), ring = floor(r / 0.9), n = max(6.0, floor(ring * 0.9 * 6.2832 / 1.35)), a = atan(c.y, c.x) / 6.2832 * n + ring * 0.37, u = fract(a), v = fract(r / 0.9), q = gh(vec2(floor(a) - n * floor(floor(a) / n), ring)), band = step(mod(ring, 5.0), 0.5), seam = max(1.0 - smoothstep(0.0, 0.010, min(v, 1.0 - v)), 1.0 - smoothstep(0.0, 0.007, min(u, 1.0 - u)));
      tone = mix(vec3(1.18, 1.16, 1.20), vec3(0.50, 0.52, 0.60), band) * (0.80 + 0.34 * q) * (1.0 - 0.6 * seam * k); ht = -0.010 * seam; gloss = -0.22 - 0.14 * band; rut = 0.03 * (q - 0.5) + 0.02 * band;
    } else {
      float broad = texture2D(uNoise, p * 0.043 + 0.2).r, grit2 = texture2D(uNoise, p * 3.1).g; tone = vec3(0.78 + 0.44 * broad) * (0.78 + 0.44 * grit2); ht = grit2 * 0.0045 * k;
      if (road) {
        // Tyres polish two tracks in each lane and press them a little deeper
        float lane = abs(abs(p.x + 0.10 * sin(p.y * 0.07)) - 2.0), track = exp(-pow((lane - 0.80) / 0.27, 2.0)) * (0.55 + 0.6 * texture2D(uNoise, vec2(p.x * 0.3, p.y * 0.021)).r); tone *= 1.0 - 0.26 * track; rut += 0.075 * track; gloss -= 0.16 * track;
        tone *= 1.0 - 0.30 * exp(-lane * lane * 5.0) * texture2D(uNoise, vec2(p.x * 0.4, p.y * 0.03) + 0.4).r; // Oil dripped between them
        // Trenches somebody dug and filled again
        vec2 cell = vec2(floor(p.x / 4.0 + 0.5), floor(p.y / 9.0)), f = vec2(p.x - cell.x * 4.0, p.y - (cell.y + 0.5) * 9.0); float s = gh(cell + 3.0), s2 = fract(s * 37.0);
        if (s > 0.62) { vec2 half2 = s2 < 0.5 ? vec2(0.62, 3.1) : vec2(1.7, 0.7 + s2), e = abs(f - vec2(s2 - 0.7, 0.6 - s)) - half2; float d = max(e.x, e.y); if (d < 0.0) { tone = tone * vec3(0.62, 0.63, 0.66) + 0.05; ht += 0.004; rut -= 0.045; } float tar = 1.0 - smoothstep(0.012, 0.045, abs(d + 0.012 * sin(p.y * 9.0 + p.x * 7.0))); tone *= 1.0 - 0.72 * tar; gloss -= 0.4 * tar; ht += 0.003 * tar; }
        // Gutter: a strip of smooth concrete where the rain runs along the kerb
        float g2 = smoothstep(7.42, 7.46, abs(p.x)); if (g2 > 0.0) { float run = texture2D(uNoise, vec2(p.x * 2.6, p.y * 0.30 + uTime * 0.55)).g * 0.6 + texture2D(uNoise, vec2(p.x * 1.3 + 0.5, p.y * 0.17 + uTime * 0.42)).r * 0.4; tone = mix(tone, vec3(1.35, 1.36, 1.40) * (0.75 + 0.3 * broad) * (1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.02, abs(fract(p.y / 3.0) - 0.5) * 3.0))), g2); ht = mix(ht, run * 0.014 * (0.3 + 0.7 * k), g2); rut += 0.30 * g2; }
      }
      // Cracks: edges between uneven cells, only where the ground has moved
      if (k > 0.0) { vec2 w = p * 0.55 + (texture2D(uNoise, p * 0.12).rg - 0.5) * 1.6, ci = floor(w), cf = fract(w); float a = 9.0, b = 9.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(float(i), float(j)), h = ci + o; float d = length(o + vec2(gh(h), gh(h + 19.0)) - cf); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
        float crack = (1.0 - smoothstep(0.004, 0.022, b - a)) * smoothstep(0.50, 0.60, texture2D(uNoise, p * 0.055 + 0.6).r) * k; tone *= 1.0 - 0.75 * crack; ht -= 0.010 * crack; rut += 0.05 * crack; }
    }`,
  pavement: /* glsl */`
    // Paving stones, two sizes, with a yellow strip of ribbed tiles for blind people to follow
    vec2 size = vec2(0.60, 0.40), c = p / size; c.x += mod(floor(c.y), 2.0) * 0.5; vec2 id = floor(c), f = fract(c), e = min(f, 1.0 - f) * size; float q = gh(id), seam = 1.0 - smoothstep(0.003, 0.010, min(e.x, e.y)), k = near2, dirt = texture2D(uNoise, p * 0.12).r;
    tone = mix(vec3(1.02, 0.98, 0.94), vec3(0.88, 0.93, 1.02), step(0.6, q)) * (0.74 + 0.42 * fract(q * 7.0)) * (0.72 + 0.5 * dirt) * (1.0 - 0.62 * seam * mix(0.35, 1.0, k)); ht = -0.007 * seam + (q - 0.5) * 0.002 + texture2D(uNoise, p * 2.3).g * 0.002 * k; rut = 0.05 * (fract(q * 13.0) - 0.6) - 0.02; gloss = -0.10 * q;
    if (q > 0.93) { float line = abs(f.x - f.y + 0.12 * sin(f.x * 9.0)); tone *= 1.0 - 0.6 * k * (1.0 - smoothstep(0.01, 0.035, line)); }
    vec2 gum = p * 2.6; float g1 = gh(floor(gum) + 5.0); if (g1 > 0.80) tone *= 1.0 - 0.42 * (1.0 - smoothstep(0.05, 0.085, length(fract(gum) - 0.5 - (vec2(g1, fract(g1 * 31.0)) - 0.5) * 0.5)));
    float strip = abs(abs(p.x) - 10.35); bool gap = p.x > 0.0 && p.y > 14.6 && p.y < 25.4;
    if (strip < 0.15 && !gap && abs(p.x) < 12.0) { vec2 t = vec2(abs(p.x) - 10.20, mod(p.y, 0.30)); float cross2 = step(mod(p.y, 45.0), 0.9), bar = cross2 > 0.5 ? 1.0 - smoothstep(0.010, 0.016, length(fract(t / 0.06) * 0.06 - 0.03)) : smoothstep(0.014, 0.020, abs(fract(t.x / 0.075) * 0.075 - 0.0375)) < 0.5 && abs(t.y - 0.15) < 0.135 ? 1.0 : 0.0, wear = texture2D(uNoise, p * 0.5).r; dye = vec4(vec3(0.36, 0.215, 0.028) * (0.62 + 0.5 * wear) * (0.75 + 0.35 * bar) * (1.0 - 0.6 * step(t.y, 0.006)), smoothstep(0.22, 0.40, wear) * 0.92); ht = bar * 0.005; }`,
  felt: /* glsl */`
    // Bitumen rolled out in strips a metre wide, lapped and torched, patched where it leaked
    float k = near2, wob = 0.03 * sin(p.y * 0.6) + 0.02 * sin(p.y * 1.7 + 1.0), strip = floor((p.x + wob) / 1.05), u = fract((p.x + wob) / 1.05) * 1.05, end = fract(p.y / 9.0 + gh(vec2(strip, 1.0))) * 9.0, q = gh(vec2(strip, floor(p.y / 9.0 + gh(vec2(strip, 1.0))))), lap = min(u, end), grit2 = texture2D(uNoise, p * 4.3).g, broad = texture2D(uNoise, p * 0.05 + 0.4).r;
    tone = vec3(0.92, 0.97, 1.04) * (0.70 + 0.36 * q) * (0.66 + 0.5 * grit2) * (0.80 + 0.45 * broad); ht = grit2 * 0.003 * k + 0.004 * smoothstep(0.0, 0.012, lap); float tar = smoothstep(0.075, 0.03, lap + 0.02 * sin(p.y * 13.0 + strip)); tone *= 1.0 - 0.45 * tar; gloss = -0.36 * tar; rut = -0.03 * step(lap, 0.08);
    vec2 cell = floor(p / 4.7), f = fract(p / 4.7) * 4.7 - 2.35; float s = gh(cell + 8.0); if (s > 0.60) { vec2 e = abs(f - (vec2(s, fract(s * 9.0)) - 0.7) * 2.2) - vec2(0.42 + 0.5 * fract(s * 23.0), 0.36); float d = max(e.x, e.y); if (d < 0.0) { tone *= 0.68; ht += 0.006; } tone *= 1.0 - 0.6 * smoothstep(0.05, 0.0, abs(d)); gloss -= 0.35 * smoothstep(0.05, 0.0, abs(d)); }
    float stones = texture2D(uNoise, p * 0.021 + 0.13).r; if (stones > 0.60) { vec2 g = p * 26.0; float h = gh(floor(g)), r = length(fract(g) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.4); float on = smoothstep(0.60, 0.68, stones) * step(fract(h * 5.0), 0.82) * (1.0 - smoothstep(0.30, 0.42, r)); tone = mix(tone, vec3(1.5, 1.52, 1.6) * (0.6 + 0.7 * h), on * mix(0.45, 1.0, k)); ht += on * 0.012 * (1.0 - r * r * 4.0) * k; rut -= 0.06 * smoothstep(0.60, 0.68, stones); }`,
  plate: /* glsl */`
    // Chequer plate: raised lozenges in turn, seams with bolts, rust where the paint is gone
    float k = near2; vec2 c = p / 0.075; vec2 id = floor(c), f = fract(c) - 0.5; if (mod(id.x + id.y, 2.0) > 0.5) f = vec2(-f.x, f.y); vec2 r = vec2(f.x + f.y, f.y - f.x) * 0.7071; float stud = 1.0 - smoothstep(0.75, 1.0, length(r / vec2(0.44, 0.115))); vec2 s = abs(fract(p / vec2(2.0, 1.6)) - 0.5) * vec2(2.0, 1.6); float seam = smoothstep(0.006, 0.0, min(1.0 - s.x, 0.8 - s.y)), rust = texture2D(uNoise, p * 0.31).r * 0.7 + texture2D(uNoise, p * 1.7).g * 0.3;
    tone = vec3(0.95, 1.0, 1.05) * (0.82 + 0.3 * texture2D(uNoise, p * 0.09).r) * (1.0 + 0.35 * stud * k); ht = 0.0035 * stud * k - 0.006 * seam; gloss = -0.28 - 0.2 * stud * k; float worn = smoothstep(0.52, 0.60, rust); tone = mix(tone, vec3(1.05, 0.56, 0.32), worn * 0.7); gloss += 0.35 * worn; tone *= 1.0 - 0.7 * seam;
    vec2 bolt = vec2(1.0 - s.x, 0.8 - s.y) - 0.07; float b = length(bolt); if (b < 0.022) { tone *= 1.3; ht += 0.004; }`,
  barrier: /* glsl */`
    // The storm barrier: old slabs that the sea has washed for forty years, drains across, weed towards the west. In the hall a painted floor
    float k = near2, broad = texture2D(uNoise, p * 0.045 + 0.1).r, mid2 = texture2D(uNoise, p * 0.21).r, fine2 = texture2D(uNoise, p * 1.7).g; bool hall = p.y < -92.8 && p.y > -127.2;
    vec2 slab2 = vec2(4.5, 5.8), c = p / slab2 + 0.5, id = floor(c), e = (0.5 - abs(fract(c) - 0.5)) * slab2; float q = gh(id + 7.0), joint = 1.0 - smoothstep(0.012, 0.028, min(e.x, e.y));
    if (hall) {
      float worn = smoothstep(0.50, 0.66, mid2 * 0.7 + texture2D(uNoise, p * 0.62 + 0.3).r * 0.42 + 0.10 * exp(-abs(p.x) * 0.6)); tone = mix(vec3(0.56, 0.78, 0.66), vec3(1.02, 0.98, 0.90), worn) * (0.70 + 0.5 * broad) * (0.86 + 0.24 * fine2) * (1.0 - 0.45 * joint); gloss = mix(-0.34, 0.02, worn); ht = -0.0015 * worn - 0.004 * joint;
      float way = abs(abs(p.x) - 3.0), line = (1.0 - smoothstep(0.045, 0.055, way)) * step(0.36, texture2D(uNoise, p * 1.3).r) * step(abs(p.y + 110.0), 16.0); dye = vec4(0.42, 0.25, 0.03, 0.85 * line);
      float oil = smoothstep(0.62, 0.72, texture2D(uNoise, p * 0.13 + 0.45).r); tone *= 1.0 - 0.55 * oil; gloss -= 0.3 * oil;
    } else {
      tone = mix(vec3(1.02, 1.03, 1.0), vec3(0.84, 0.92, 0.93), q) * (0.58 + 0.42 * broad + 0.22 * mid2) * (0.80 + 0.34 * fine2) * (1.0 - 0.72 * joint * mix(0.5, 1.0, k)); ht = fine2 * 0.004 * k - 0.012 * joint + (q - 0.5) * 0.004; rut = 0.05 * (mid2 - 0.5) + 0.03 * joint; gloss = 0.10 * (fine2 - 0.5);
      // Stones show where the skin of the concrete is gone
      float bare = smoothstep(0.56, 0.64, texture2D(uNoise, p * 0.17 + 0.63).r); vec2 g = p * 21.0; float h = gh(floor(g)), st = 1.0 - smoothstep(0.28, 0.44, length(fract(g) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.4)); tone *= mix(1.0, mix(0.72, 1.25 + 0.4 * h, st), bare * k); ht += bare * k * 0.006 * st;
      float weed = smoothstep(0.50, 0.66, mid2 * 0.55 + texture2D(uNoise, p * 0.9 + 0.5).r * 0.34 + 0.20 * smoothstep(2.0, -9.0, p.x) + 0.10 * joint); tone = mix(tone, vec3(0.30, 0.52, 0.36) * (0.6 + 0.7 * fine2), 0.72 * weed); gloss -= 0.18 * weed; ht += 0.004 * weed * fine2 * k;
      float salt = smoothstep(0.60, 0.70, texture2D(uNoise, vec2(p.x * 0.10, p.y * 0.34) + 0.2).r); tone = mix(tone, vec3(1.42, 1.46, 1.44), 0.35 * salt * (1.0 - weed));
      // Drains from side to side, a grate over each
      float dz = abs(mod(p.y + 4.0, 23.2) - 11.6); if (dz < 0.24) { float bar = smoothstep(0.30, 0.42, abs(fract(p.x / 0.075) - 0.5) * 2.0), rim = step(0.19, dz), rust = texture2D(uNoise, p * 0.8).r; tone = mix(vec3(0.95, 0.72, 0.56) * (0.55 + 0.6 * rust), vec3(0.08), (1.0 - rim) * bar * mix(0.7, 1.0, k)); ht = -0.05 * (1.0 - rim) * bar; gloss = -0.2; rut = -0.1; }
      // What is left of the lines for the maintenance trucks
      float road = step(p.y, -34.0) * step(-92.0, p.y) + step(p.y, -262.0), line = (1.0 - smoothstep(0.055, 0.065, abs(abs(p.x) - 7.2))) * road + (1.0 - smoothstep(0.055, 0.065, abs(p.x))) * road * step(fract(p.y / 6.0), 0.5); dye = vec4(0.40, 0.42, 0.40, 0.62 * clamp(line, 0.0, 1.0) * smoothstep(0.40, 0.56, texture2D(uNoise, p * 0.8 + 0.2).r));
    }`,
  garden: /* glsl */`
    // Slate on pedestals with moss in the joints, and a walk of planks down the middle
    float k = near2, damp = texture2D(uNoise, p * 0.07 + 0.3).r, grit2 = texture2D(uNoise, p * 3.3).g, side = abs(p.x) - 1.62;
    if (side < 0.0) { // Planks run across, with two screws at each end and a gap the rain falls through
      float v = p.y / 0.145, id = floor(v), f = fract(v), q = gh(vec2(id, 4.0)), gap = smoothstep(0.0, 0.05, min(f, 1.0 - f)), grain = texture2D(uNoise, vec2(p.x * 0.55 + q * 7.0, p.y * 6.0)).g * 0.6 + texture2D(uNoise, vec2(p.x * 1.7 + q * 3.0, p.y * 17.0)).g * 0.4;
      tone = mix(vec3(1.22, 0.86, 0.62), vec3(0.94, 0.78, 0.70), q) * (0.55 + 0.75 * grain) * mix(0.75, mix(0.10, 1.0, gap), k); ht = 0.012 * gap + 0.0025 * grain * k; rut = -0.07 - 0.10 * (1.0 - gap); gloss = -0.12 - 0.12 * q;
      vec2 s = vec2(abs(abs(p.x) - 1.5), abs(abs(f - 0.5) - 0.22) * 0.145); float screw = 1.0 - smoothstep(0.006, 0.009, length(s)); tone = mix(tone, vec3(1.5), screw * 0.6 * k); tone *= 1.0 - 0.8 * smoothstep(0.035, 0.0, -side);
    } else {
      vec2 size = vec2(1.20, 0.60), c = p / size; c.y += 0.5 * mod(floor(c.x), 2.0); vec2 id = floor(c), f = fract(c), e = min(f, 1.0 - f) * size; float q = gh(id + 31.0), seam = 1.0 - smoothstep(0.004, 0.013, min(e.x, e.y)), cleft = texture2D(uNoise, p * vec2(0.8, 1.5) + q * 5.0).r;
      tone = mix(vec3(0.80, 0.88, 1.02), vec3(1.02, 0.94, 1.06), fract(q * 5.0)) * (0.62 + 0.40 * fract(q * 11.0)) * (0.72 + 0.5 * cleft) * (0.85 + 0.3 * grit2) * (1.0 - 0.7 * seam * mix(0.4, 1.0, k)); ht = floor(cleft * 5.0) * 0.0022 * k - 0.010 * seam; rut = 0.05 * (fract(q * 17.0) - 0.55); gloss = -0.18 * fract(q * 3.0);
      float moss = smoothstep(0.052, 0.0, min(e.x, e.y) - 0.055 * (texture2D(uNoise, p * 1.1).r - 0.45) * 2.0) * smoothstep(0.42, 0.60, damp); moss = max(moss, smoothstep(0.66, 0.72, damp * 0.75 + texture2D(uNoise, p * 0.9 + 0.5).r * 0.35)); tone = mix(tone, vec3(0.42, 0.86, 0.46) * (0.5 + 0.8 * grit2), moss * 0.9); ht += 0.007 * moss * (0.5 + grit2) * k; gloss += 0.35 * moss; rut -= 0.10 * moss;
      tone *= 1.0 - 0.55 * smoothstep(0.05, 0.0, side);
    }`,
  poured: /* glsl */`
    // A fresh slab: trowel swirls, sawn joints, footprints of props, and what the builders wrote on it
    float k = near2, broad = texture2D(uNoise, p * 0.04).r, fine2 = texture2D(uNoise, p * 0.9).r, swirl = texture2D(uNoise, p * 0.24 + 0.1 * vec2(sin(p.y * 1.3), cos(p.x * 1.1))).r; tone = vec3(1.03, 1.0, 0.96) * (0.62 + 0.42 * broad + 0.20 * fine2 + 0.14 * swirl); ht = texture2D(uNoise, p * 2.7).g * 0.0018 * k; gloss = -0.30 * smoothstep(0.4, 0.7, swirl);
    vec2 j = abs(fract((p + vec2(0.0, 1.0)) / 4.0 + 0.5) - 0.5) * 4.0; float saw = 1.0 - smoothstep(0.003, 0.009, min(j.x, j.y)); tone *= 1.0 - 0.7 * saw * mix(0.4, 1.0, k); ht -= 0.008 * saw; rut = 0.02 * swirl;
    float splat = texture2D(uNoise, p * 1.3 + 0.7).g * 0.6 + texture2D(uNoise, p * 0.19 + 0.33).r * 0.55; tone = mix(tone, vec3(1.45, 1.44, 1.40), smoothstep(0.71, 0.76, splat) * 0.55); // Spilt plaster
    // Setting-out lines, snapped with chalk, and red marks where holes will go
    float line = min(abs(p.x - 2.62), min(abs(p.x + 2.58), abs(mod(p.y, 8.0) - 6.63))); float chalk = (1.0 - smoothstep(0.004, 0.013, line)) * step(0.35, texture2D(uNoise, p * 1.9).g); dye = vec4(0.12, 0.26, 0.52, 0.8 * chalk);
    vec2 m = mod(p + vec2(1.4, 2.2), vec2(4.0, 8.0)) - vec2(2.0, 4.0); float x2 = min(abs(m.x - m.y), abs(m.x + m.y)); if (max(abs(m.x), abs(m.y)) < 0.13) dye = vec4(0.62, 0.05, 0.03, 0.8 * (1.0 - smoothstep(0.010, 0.022, x2)));`,
};

/**
 * Real mirrored ground. The scene is drawn a second time from below the floor, then the
 * ground material blends that picture in: sharp in puddles, long smeared streaks on wet asphalt.
 */
export class WetMirror {
  readonly target: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane();
  private clip = new THREE.Vector4();
  private q = new THREE.Vector4();
  private uniforms = {
    uMirror: { value: null as THREE.Texture | null },
    uMirrorMatrix: { value: new THREE.Matrix4() },
    uNoise: { value: noiseTexture() },
    uTime: { value: 0 },
    uRain: { value: 1 },
    uTexel: { value: new THREE.Vector2() },
  };

  private wet = new Set<THREE.Material>();
  private own: THREE.Object3D[] | null = null;

  constructor(private height = 0, private scale = 0.5) {
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
    this.uniforms.uMirror.value = this.target.texture;
  }

  setSize(w: number, h: number, scale = this.scale) {
    this.scale = scale;
    this.target.setSize(Math.max(4, Math.floor(w * scale)), Math.max(4, Math.floor(h * scale)));
    this.uniforms.uTexel.value.set(1 / this.target.width, 1 / this.target.height);
  }

  /** A strip where no rain falls, as minX, maxX, minZ, maxZ on the map: under the highway. */
  readonly dry = new THREE.Vector4(1, 0, 1, 0);

  /** `wet` is how strongly the surface mirrors: 1 for the road, less for raised kerbs. */
  patch<T extends THREE.MeshStandardMaterial>(mat: T, wet = 1, kind: GroundKind = 'plain'): T {
    this.wet.add(mat);
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms, { uWet: { value: wet }, uDry: { value: this.dry } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          uniform mat4 uMirrorMatrix; varying vec4 vMirror; varying vec3 vGround; varying vec2 vOwn;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 gw = modelMatrix * vec4(transformed, 1.0); vGround = gw.xyz; vOwn = position.xz; vMirror = uMirrorMatrix * gw; }`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uMirror, uNoise; uniform float uTime, uRain, uWet; uniform vec2 uTexel; uniform vec4 uDry;
          varying vec4 vMirror; varying vec3 vGround; varying vec2 vOwn;
          float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          vec2 dropRing(vec2 p, float t) {
            vec2 cell = floor(p), f = fract(p) - 0.5;
            float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
            float age = fract(t * (0.7 + h * 0.5) + h * 7.0);
            vec2 c = f - (vec2(h, fract(h * 17.3)) - 0.5) * 0.5;
            float d = length(c), r = age * 0.42;
            float ring = sin((d - r) * 70.0) * smoothstep(0.07, 0.0, abs(d - r)) * (1.0 - age);
            return c / max(d, 0.001) * ring;
          }`)
        // The pattern belongs to the ground itself, so it moves with a barge or a roof that slides away
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 tone = vec3(1.0); vec4 dye = vec4(0.0); float ht = 0.0, rut = 0.0, gloss = 0.0, away = length(vViewPosition), near2 = 1.0 - smoothstep(9.0, 24.0, away);
          { vec2 p = vOwn; ${GROUND[kind]} }
          diffuseColor.rgb = mix(diffuseColor.rgb * tone, dye.rgb, dye.a);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + gloss, 0.12, 1.0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (near2 > 0.0) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 grad = sign(det) * (dFdx(ht) * r1 + dFdy(ht) * r2) * near2; float gl = length(grad) / max(abs(det), 1e-12); grad *= min(1.0, 0.9 / max(gl, 1e-6)); normal = normalize(abs(det) * normal - grad); }`)
        .replace('#include <opaque_fragment>', `
          {
            vec2 g = vOwn; float shelter = step(uDry.x, g.x) * step(g.x, uDry.y) * smoothstep(0.0, 1.2, min(g.y - uDry.z, uDry.w - g.y));
            float big = texture2D(uNoise, g * 0.031).r, mid = texture2D(uNoise, g * 0.11 + 0.37).r;
            float fine = texture2D(uNoise, g * 0.7).g;
            float puddle = smoothstep(0.50, 0.60, big * 0.65 + mid * 0.42 + fine * 0.03 + rut - 0.10 * shelter);
            float dist = length(cameraPosition - vGround);
            float near = 1.0 - smoothstep(8.0, 26.0, dist);
            vec2 rip = (dropRing(g * 2.3, uTime) + dropRing(g * 3.1 + 5.2, uTime * 1.15)) * near * uRain * (1.0 - shelter);
            vec2 rough = vec2(fine - 0.5, texture2D(uNoise, g * 0.7 + 0.5).g - 0.5);
            vec2 wob = rough * mix(0.050, 0.004, puddle) + rip * mix(0.004, 0.012, puddle);
            vec2 uv = vMirror.xy / vMirror.w + wob + normalize(vec2(dFdx(ht), dFdy(ht)) + 1e-9) * min(0.012, abs(ht) * 1.2) * near2 * (1.0 - puddle * 0.6);
            float lod = mix(3.1, 0.35, puddle);
            float smear = mix(0.052, 0.004, puddle);
            vec3 refl = vec3(0.0); float sum = 0.0;
            for (int i = -3; i <= 3; i++) {
              float k = float(i) / 3.0, w = 1.0 - abs(k) * 0.7;
              refl += min(textureLod(uMirror, uv + vec2(0.0, k * smear), lod).rgb, vec3(9.0)) * w; sum += w;
            }
            refl /= sum;
            vec3 eye = normalize(cameraPosition - vGround);
            float graze = pow(1.0 - clamp(eye.y, 0.0, 1.0), 3.0);
            float k = mix(0.16 + 0.62 * graze, 0.42 + 0.55 * graze, puddle) * uWet * (1.0 - 0.45 * shelter) * (1.0 - 0.75 * dye.a);
            outgoingLight = outgoingLight * mix(1.0, 0.35, puddle * uWet) * (1.0 - 0.5 * k) + refl * k;
          }
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'wet' + kind;
    return mat;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, time: number, hide: THREE.Object3D[]) {
    this.uniforms.uTime.value = time;
    const { cam, height } = this;
    eye.updateMatrixWorld();
    const pos = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld);
    if (pos.y <= height) return;
    const rot = new THREE.Matrix4().extractRotation(eye.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(pos);
    const flip = (v: THREE.Vector3) => { v.y = 2 * height - v.y; return v; };
    // Mirror the whole basis: position, target and up are reflected across the ground plane.
    cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y = -cam.up.y;
    cam.position.copy(flip(pos.clone()));
    cam.lookAt(flip(look));
    cam.near = eye.near; cam.far = eye.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(eye.projectionMatrix);
    this.uniforms.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Slanted near plane: nothing below the ground may leak into the mirror.
    this.plane.set(new THREE.Vector3(0, 1, 0), -height).applyMatrix4(cam.matrixWorldInverse);
    const { clip, q, plane } = this, pm = cam.projectionMatrix, e = pm.elements;
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;

    // The ground cannot appear in its own mirror: it would read the picture while drawing it.
    if (!this.own) {
      this.own = [];
      scene.traverse((o) => { if (o instanceof THREE.Mesh && this.wet.has(o.material)) this.own!.push(o); });
    }
    hide = [...hide, ...this.own];
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(old);
    hide.forEach((o, i) => { o.visible = was[i]; });
  }

  dispose() { this.target.dispose(); this.uniforms.uNoise.value.dispose(); }
}
