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

/**
 * Where far towers sink into haze or cloud. `uHazeY` is the top of it and `uHazeDepth` how many metres it takes to
 * thin out above that; A and B are the colours of the streets inside it. Shared by every facade; a map sets it when it is built.
 */
export const HAZE_FLOOR = { uHazeY: { value: -1e4 }, uHazeDepth: { value: 1 }, uHazeA: { value: new THREE.Color(0) }, uHazeB: { value: new THREE.Color(0) }, uHazeFrom: { value: new THREE.Vector2(60, 200) } };

/** What stands in a shop. The order follows the name boards in textures.ts. 0 goods, 1 bar, 2 arcade, 3 white room, 4 clothes, 5 glass cases, 6 books and records, 7 flowers. */
const KINDS = 'const int KIND[20] = int[20](1, 1, 0, 5, 0, 2, 3, 4, 0, 5, 3, 6, 3, 5, 7, 6, 3, 3, 1, 3);';

const COMMON = /* glsl */`
  float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float box2(vec2 p, vec2 lo, vec2 hi) { vec2 a = step(lo, p) * step(p, hi); return a.x * a.y; }
  float soft2(vec2 p, vec2 lo, vec2 hi, float e) { vec2 a = smoothstep(lo - e, lo + e, p) * smoothstep(hi + e, hi - e, p); return a.x * a.y; }
  // Where a line of sight enters a box: distance, or 1e5. n is the axis of the face it meets.
  float slab(vec3 o, vec3 d, vec3 lo, vec3 hi, out int n) {
    vec3 a = (lo - o) / d, b = (hi - o) / d, s = min(a, b), l = max(a, b); float t0 = max(s.x, max(s.y, s.z)), t1 = min(l.x, min(l.y, l.z));
    n = t0 == s.x ? 0 : t0 == s.y ? 1 : 2; return t1 > max(t0, 0.0) ? t0 : 1e5;
  }
  float bar2(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)) - r; }
  float join(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
  // A standing person as an outline: head, neck, coat, arms and legs. p is metres from the feet, turn 0 faces you.
  float person(vec2 p, float tall, float turn) {
    p.y *= 1.72 / tall; float w = 1.0 - 0.36 * turn; vec2 q = vec2(abs(p.x), p.y);
    float d = length((p - vec2(0.03 * turn, 1.60)) * vec2(1.16, 0.90)) - 0.100; d = join(d, bar2(q, vec2(0.0, 1.40), vec2(0.0, 1.56), 0.052), 0.03);
    d = join(d, bar2(q, vec2(0.0, 1.36), vec2(0.135 * w, 1.345), 0.062), 0.10); d = join(d, max(q.x - mix(0.150, 0.205, (1.0 - smoothstep(0.62, 1.05, q.y)) + smoothstep(1.05, 1.32, q.y) * 0.4) * w, max(q.y - 1.36, 0.62 - q.y)), 0.06);
    d = join(d, bar2(vec2(q.x, p.y), vec2(0.175 * w, 1.33), vec2(0.215 * w, 1.06), 0.048), 0.05); d = join(d, bar2(vec2(q.x, p.y), vec2(0.215 * w, 1.06), vec2((0.19 - 0.22 * turn * step(0.0, p.x)) * w, 0.84 + 0.32 * turn * step(0.0, p.x)), 0.038), 0.03);
    d = min(d, bar2(q, vec2(0.075 * w, 0.72), vec2(0.085 * w, 0.03), 0.060)); return 1.0 - smoothstep(-0.004, 0.012, d);
  }`;

const SHOP = /* glsl */`
  ${KINDS}
  // Things on a shelf. p is metres along and up from the floor. Products stand in rows of the same pack, as in a real shop.
  vec3 goods(vec2 p, vec2 seed, float pitch, float far) {
    float row = floor(p.y / pitch), y = p.y - row * pitch, sect = floor(p.x / 0.56), fs = fract(p.x / 0.56), s = h1(vec2(sect, row) + seed), s2 = fract(s * 57.3), s3 = fract(s * 191.7);
    float n = 3.0 + floor(s2 * 5.0), fx = fract(fs * n), pack = floor(fs * n), q = h1(vec2(sect * 9.0 + pack, row) + seed + 3.0);
    float tall = min(pitch - 0.10, (s3 < 0.5 ? 0.17 : 0.25) + 0.05 * s2), there = step(q, 0.93), shape = floor(s3 * 3.0);
    vec3 hue = 0.5 + 0.5 * cos(6.2832 * (s * 3.0 + vec3(0.0, 0.36, 0.68))); vec3 c = mix(vec3(dot(hue, vec3(0.33))), hue, 0.55) * (0.32 + 0.45 * s2);
    float u = fx * 2.0 - 1.0, top = tall, body = smoothstep(0.0, 0.10, fx) * (1.0 - smoothstep(0.90, 1.0, fx));
    if (shape == 1.0) { float neck = smoothstep(tall * 0.62, tall * 0.76, y); body = step(abs(u), mix(0.82, 0.30, neck)); c *= 0.45 + 0.75 * sqrt(max(0.0, 1.0 - u * u)); c += 0.30 * (1.0 - smoothstep(0.0, 0.16, abs(u + 0.42))) * step(y, tall * 0.62); }
    else if (shape == 2.0) { top = tall * (0.86 + 0.1 * sin(fx * 3.14)); c *= 0.75 + 0.35 * sin(fx * 3.14 + q); }
    else c *= 0.82 + 0.24 * fx;
    // A label with a line or two of print
    float label = box2(vec2(fx, (y - 0.03) / tall), vec2(0.14, 0.24), vec2(0.86, 0.60)); vec3 paper = s2 > 0.5 ? vec3(0.78, 0.76, 0.70) : hue.zxy * 0.6;
    c = mix(c, paper, label * 0.85); c *= 1.0 - 0.6 * label * step(0.5, fract(y * 62.0)) * box2(vec2(fx, 0.5), vec2(0.24, 0.0), vec2(0.40 + 0.36 * q, 1.0));
    vec3 col = vec3(0.045, 0.042, 0.045); if (y > 0.03 && y < 0.03 + top) col = mix(mix(col, c, body * there), c * 0.62, far * 0.8);
    // The shelf above throws its shade; light catches the front edge and the price tags
    col *= 0.30 + 0.70 * (1.0 - smoothstep(pitch - 0.20, pitch, y)) * (0.72 + 0.28 * smoothstep(0.0, 0.08, y));
    if (y < 0.03) { float tag = step(0.22, fract(p.x / 0.14)); col = mix(vec3(0.30, 0.31, 0.33), s > 0.8 ? vec3(0.85, 0.70, 0.12) : s < 0.1 ? vec3(0.75, 0.10, 0.08) : vec3(0.80, 0.80, 0.76), tag * (1.0 - far)); }
    return col;
  }
  // Books and record sleeves: thin spines of every colour, some leaning.
  vec3 spines(vec2 p, vec2 seed, float far) {
    float pitch = 0.36, row = floor(p.y / pitch), y = p.y - row * pitch; p.x += 0.10 * y * step(0.75, h1(vec2(floor(p.x / 0.4), row) + seed));
    float n = floor(p.x / 0.032), q = h1(vec2(n, row) + seed), group = h1(vec2(floor(p.x / 0.31), row) + seed), fx = fract(p.x / 0.032), tall = 0.22 + 0.08 * fract(group * 7.0) - 0.03 * q;
    vec3 c = mix(vec3(0.34, 0.10, 0.07), vec3(0.08, 0.15, 0.21), step(0.4, group)); c = mix(c, vec3(0.48, 0.42, 0.30), step(0.68, q)); c = mix(c, vec3(0.09, 0.09, 0.10), step(0.85, group)); c *= 0.55 + 0.75 * fract(q * 17.0);
    c *= 0.55 + 0.6 * sin(fx * 3.14); c = mix(c, vec3(0.62, 0.52, 0.32), step(abs(y - 0.03 - tall * 0.72), 0.008) * step(0.5, q));
    vec3 col = y > 0.03 && y < 0.03 + tall ? mix(c, vec3(0.16, 0.12, 0.10), far * 0.7) : vec3(0.028, 0.02, 0.016); col *= 1.0 - 0.7 * smoothstep(pitch - 0.16, pitch, y); if (y < 0.03 || fract(p.x / 0.93) < 0.03) col = vec3(0.24, 0.14, 0.075); return col;
  }
  // One small precious thing on its cushion: a watch, a camera, a string of pearls, a ring box, or keys on a hook. p is metres from its middle.
  vec3 precious(vec2 p, float q, bool keys, vec3 velvet) {
    vec3 gold = vec3(0.85, 0.58, 0.22), silver = vec3(0.66, 0.69, 0.74), m = q < 0.55 ? gold : silver, col = velvet; float l = length(p), kind = floor(fract(q * 17.0) * 4.0), glint = 0.6 + 0.9 * smoothstep(0.03, -0.03, p.x + p.y);
    if (keys) { float hang = 0.05 + 0.03 * fract(q * 9.0); p.y -= 0.05; for (int i = 0; i < 2; i++) { float x = p.x + (i == 0 ? 0.016 : -0.018), y = p.y + (i == 0 ? 0.0 : 0.008), r = length(vec2(x, y)); if ((r < 0.017 && r > 0.006) || (abs(x) < 0.0045 && y < 0.0 && y > -hang) || (x > 0.0 && x < 0.011 && fract(y * 90.0) > 0.5 && y < -hang + 0.022 && y > -hang)) col = (i == 0 ? m : mix(m, silver, 0.6)) * glint * 0.75; } return col; }
    vec2 b = abs(p) - vec2(0.052, 0.058); col = mix(col, velvet * 2.3 + 0.02, 1.0 - smoothstep(-0.003, 0.004, max(b.x, b.y)));
    if (kind == 0.0) { if (abs(p.x) < 0.014 && abs(p.y) < 0.062) col = q < 0.5 ? vec3(0.17, 0.09, 0.05) : silver * 0.55; if (l < 0.027) col = l > 0.021 ? m * glint : vec3(0.75, 0.74, 0.68) * (1.0 - 0.8 * step(min(abs(p.x - 0.003), abs(p.y + 0.002)), 0.0015)); }
    else if (kind == 1.0) { if (max(abs(p.x) - 0.044, abs(p.y + 0.008) - 0.026) < 0.0) col = p.y > 0.006 ? silver * 0.8 * glint : vec3(0.035); if (length(p + vec2(0.0, 0.010)) < 0.021) col = length(p + vec2(0.006, 0.004)) < 0.006 ? vec3(0.45, 0.55, 0.8) : vec3(0.02) + silver * 0.5 * step(0.017, length(p + vec2(0.0, 0.010))); }
    else if (kind == 2.0) { float e = abs(p.y + 0.03 - 16.0 * p.x * p.x); if (e < 0.007 && abs(p.x) < 0.040) col = m * (0.5 + 0.7 * step(0.4, fract(p.x * 160.0))) * glint; if (length(p + vec2(0.0, 0.040)) < 0.009) col = vec3(0.35, 0.65, 0.95); }
    else { vec2 g = fract(p / 0.026) - 0.5; float r = length(g); if (max(b.x, b.y) < -0.008 && r < 0.36 && r > 0.2) col = m * glint; }
    return col;
  }
  // Light that comes out of one shop. c is the place on the glass, in metres; d the line of sight, z inward.
  vec3 room(vec2 id, vec2 c, vec3 d, vec2 size, float blur) {
    float h = h1(id), k = h1(id + 17.3), j = h1(id.yx + 5.1), dist = length(vAt - cameraPosition), far = smoothstep(16.0, 42.0, dist);
    int kind = KIND[int(mod(id.x, 10.0)) + (mod(id.y, 2.0) > 0.5 ? 0 : 10)];
    vec3 light = kind == 1 ? vec3(1.0, 0.56, 0.24) : kind == 2 ? vec3(0.62, 0.42, 1.0) : kind == 4 ? vec3(1.0, 0.80, 0.58) : kind == 5 ? vec3(1.0, 0.76, 0.46) : kind == 6 ? vec3(1.0, 0.66, 0.36) : kind == 7 ? vec3(0.86, 1.0, 0.90) : kind == 3 ? mix(vec3(0.74, 0.90, 1.0), vec3(1.0, 0.90, 0.74), step(0.5, k)) : mix(vec3(0.86, 0.95, 1.0), vec3(1.0, 0.86, 0.66), step(0.6, k));
    float power = 0.85 + 0.3 * j, deep = kind == 1 || kind == 5 ? 3.6 : 5.2, high = 3.25, wide = size.x;
    // Never divide by a line of sight that runs level with a wall.
    d = mix(vec3(-1.0), vec3(1.0), step(0.0, d)) * max(abs(d), vec3(1e-3)); d.z = max(d.z, 0.02); vec3 o = vec3(c, 0.0);
    vec3 end = vec3(wide, high, deep), t3 = max((step(0.0, d) * end - o) / d, vec3(0.0)); t3.z = deep / d.z;
    float t = min(t3.x, min(t3.y, t3.z)); vec3 p = o + d * t, col; bool back = t == t3.z; float along = back ? p.x : p.z, len = back ? wide : deep;
    // Corners are dim, and light falls off towards the back
    float corner = smoothstep(0.0, 0.7, back ? min(p.x, wide - p.x) : deep - p.z) * 0.4 + 0.6, shade = corner * (1.0 - 0.35 * p.z / deep); bool cosy = kind == 1 || kind == 6;
    if (t == t3.y) {
      if (d.y > 0.0) {
        vec2 tile = abs(fract(p.xz / 0.6) - 0.5); col = vec3(0.20) * (cosy ? vec3(0.5, 0.3, 0.2) : vec3(1.0)); col *= 1.0 - 0.45 * step(0.475, max(tile.x, tile.y)) * (1.0 - far);
        if (kind != 1 && kind != 2) col += 2.6 * soft2(vec2(abs(p.x - wide * 0.5), mod(p.z, 1.8)), vec2(0.35, 0.72), vec2(1.25, 0.90), 0.02); else if (kind == 2) col = vec3(0.05, 0.03, 0.09) + vec3(0.5, 0.1, 0.9) * (1.0 - smoothstep(0.0, 0.05, abs(abs(p.x - wide * 0.5) - 1.2)));
      } else {
        vec2 g = cosy ? vec2(p.x / 0.14, p.z / 1.1) : p.xz / 0.45; float q = h1(floor(g) + id), joint = max(step(0.94, fract(g.x)), step(0.96, fract(g.y))) * (1.0 - far);
        col = (cosy ? vec3(0.13, 0.075, 0.04) : kind == 2 ? vec3(0.05, 0.04, 0.09) : mod(floor(g.x) + floor(g.y), 2.0) > 0.5 ? vec3(0.21, 0.21, 0.20) : vec3(0.15, 0.155, 0.16)) * (0.85 + 0.3 * q) * (1.0 - 0.5 * joint);
        col += vec3(0.16) * (1.0 - smoothstep(0.2, 1.0, abs(p.x - wide * 0.5))) * (kind == 1 ? 0.3 : 1.0);
      }
    } else if (kind == 0) {
      col = p.y < 2.25 ? goods(vec2(along, p.y - 0.12), id * 7.0 + (back ? 0.0 : 3.0), 0.42, far) : vec3(0.42, 0.43, 0.42);
      if (p.y < 0.12) col = vec3(0.07); if (p.y > 2.25 && p.y < 2.62) { float q = h1(vec2(floor(along / 1.3), id.x)); col = mix(vec3(0.55, 0.08, 0.07), vec3(0.05, 0.30, 0.22), step(0.5, q)) * 1.3; col = mix(col, vec3(0.95), step(abs(p.y - 2.44), 0.045) * step(0.3, fract(along * 3.7)) * step(0.15, fract(along / 1.3)) * (1.0 - far)); }
      if (back && abs(p.x - wide * 0.24) < 0.62 && p.y < 2.2) { float g = abs((p.x - wide * 0.24) / 0.62); col = goods(vec2(p.x + 3.0, p.y - 0.1), id + 9.0, 0.36, far) * vec3(1.5, 1.7, 1.9) + 0.05; if (abs(g - 0.5) > 0.47) col = vec3(0.55, 0.58, 0.6); } // Cold drinks
    } else if (kind == 1) {
      col = vec3(0.20, 0.095, 0.045) * (0.7 + 0.45 * h1(vec2(floor(along / 0.13), id.x))) * (1.0 - 0.6 * step(0.93, fract(along / 0.13)));
      if (back && p.y > 1.15 && p.y < 2.35 && abs(p.x - wide * 0.5) < 1.65) { // Bottles against a lit panel
        float y = p.y - 1.15, r2 = floor(y / 0.4), fy = y - r2 * 0.4, n = floor(p.x / 0.085), q = h1(vec2(n, r2) + id), u = fract(p.x / 0.085) * 2.0 - 1.0, tall = 0.24 + 0.09 * fract(q * 9.0), neck = smoothstep(tall * 0.58, tall * 0.72, fy);
        vec3 tint = q < 0.3 ? vec3(0.10, 0.28, 0.08) : q < 0.6 ? vec3(0.42, 0.14, 0.03) : q < 0.8 ? vec3(0.60, 0.50, 0.34) : vec3(0.05, 0.10, 0.20); col = vec3(1.25, 0.72, 0.30) * (0.5 + 0.8 * smoothstep(0.0, 0.4, fy));
        if (fy < tall && abs(u) < mix(0.80, 0.26, neck) && q > 0.08) col = mix(tint * (0.5 + 1.1 * u * u) + 0.4 * (1.0 - smoothstep(0.0, 0.14, abs(u + 0.4))), vec3(0.72, 0.64, 0.48), box2(vec2(u, fy / tall), vec2(-0.7, 0.18), vec2(0.7, 0.44)) * step(0.4, fract(q * 31.0)));
        if (fy < 0.03) col = vec3(0.12, 0.055, 0.025); col = mix(col, vec3(0.55, 0.30, 0.12), far * 0.6);
      } else if (p.y > 1.7 && p.y < 2.5) { float q = fract(along / 0.27), n = h1(vec2(floor(along / 0.27), id.x + 4.0)); if (q > 0.15 && q < 0.85 && p.y > 1.8 + 0.12 * n) { col = vec3(0.72, 0.62, 0.44) * (0.8 + 0.3 * n); col *= 1.0 - 0.75 * step(abs(q - 0.5), 0.12) * step(0.35, fract(p.y * 8.0 + n)) * (1.0 - far); } } // Menu slips
    } else if (kind == 2) {
      float m = floor(along / 0.78), fx = fract(along / 0.78), q = h1(vec2(m, id.x + 2.0)); vec3 neon = q < 0.33 ? vec3(0.15, 1.1, 1.8) : q < 0.66 ? vec3(1.8, 0.25, 1.0) : vec3(1.6, 1.1, 0.2); col = vec3(0.05, 0.03, 0.10) * (1.0 + smoothstep(2.0, 3.2, p.y));
      if (p.y < 2.0 && fx > 0.06 && fx < 0.94) {
        col = vec3(0.055, 0.05, 0.085) * (0.7 + 0.6 * fx); vec2 s = vec2((fx - 0.5) / 0.36, (p.y - 1.32) / 0.27);
        if (max(abs(s.x), abs(s.y)) < 1.0) { vec2 g = floor(s * vec2(9.0, 7.0)); col = neon * (0.16 + 0.8 * step(0.62, h1(g + floor(h1(vec2(m, 3.0)) * 40.0)))) * (1.0 - 0.35 * dot(s, s)); }
        if (abs(p.y - 1.83) < 0.10) col = neon * (0.45 + 0.4 * step(0.4, fract(fx * 6.0 + q))); if (abs(p.y - 0.96) < 0.05) col = vec3(0.13, 0.12, 0.17) + neon * 0.5 * step(0.7, fract(fx * 8.0));
      }
      col /= light; // Screens keep their own colours
    } else if (kind == 4) {
      col = vec3(0.40, 0.35, 0.29) * (1.0 - 0.10 * step(0.96, fract(along / 0.9)));
      for (int q = 0; q < 2; q++) {
        float y = (q == 0 ? 1.05 : 2.15) - p.y, n = floor(along / 0.062), s = h1(vec2(n, id.x + float(q) * 9.0)), g = h1(vec2(floor(along / 0.5), id.y + float(q))), hang = 0.72 + 0.16 * g;
        if (y > 0.05 && y < hang) { vec3 cloth = g < 0.25 ? vec3(0.06, 0.065, 0.08) : g < 0.5 ? vec3(0.30, 0.24, 0.17) : g < 0.72 ? vec3(0.10, 0.15, 0.24) : g < 0.86 ? vec3(0.34, 0.08, 0.08) : vec3(0.52, 0.50, 0.46); col = cloth * (0.35 + 0.9 * sin(fract(along / 0.062) * 3.14) * (0.7 + 0.5 * s)) * smoothstep(-0.05, 0.25, y); } if (abs(y) < 0.014) col = vec3(0.62, 0.55, 0.42);
      }
    } else if (kind == 5) {
      // Cabinets with lit shelves, wood between them
      col = vec3(0.15, 0.085, 0.05) * (0.75 + 0.35 * step(0.05, fract(along / 0.33))); float gx = fract(along / 0.95) * 0.95; bool keys = int(mod(id.x, 10.0)) == 3 && mod(id.y, 2.0) < 0.5;
      if (p.y > 0.95 && p.y < 2.3 && gx > 0.05 && gx < 0.90) {
        float y = (p.y - 0.95) / 0.27, w2 = 0.85 / (keys ? 10.0 : 6.0), n = floor((gx - 0.05) / w2), q = h1(vec2(n + floor(along / 0.95) * 9.0, floor(y)) + id); vec3 velvet = keys ? vec3(0.13, 0.10, 0.075) : k < 0.5 ? vec3(0.11, 0.025, 0.035) : vec3(0.03, 0.05, 0.085);
        col = q > 0.12 ? precious(vec2((fract((gx - 0.05) / w2) - 0.5) * w2, (fract(y) - 0.42) * 0.27), fract(q * 7.7), keys, velvet) : velvet; col = mix(col, velvet * 2.0 + 0.03, far * 0.7); col *= 0.75 + 0.9 * smoothstep(0.35, 1.0, fract(y)); if (fract(y) < 0.045) col = vec3(0.50, 0.46, 0.38);
        if (min(gx - 0.05, 0.90 - gx) < 0.018) col = vec3(0.42, 0.31, 0.16);
      } else if (p.y > 2.38 && p.y < 2.43) col = vec3(2.2, 1.7, 1.0);
      else if (p.y < 0.85) col *= 0.8 + 0.4 * step(0.06, abs(fract(along / 0.475) - 0.5));
    } else if (kind == 6) col = p.y < 2.5 ? spines(vec2(along, p.y - 0.08), id * 5.0 + (back ? 0.0 : 2.0), far) : vec3(0.30, 0.21, 0.14);
    else if (kind == 7) {
      col = vec3(0.24, 0.29, 0.25);
      if (p.y < 2.1) {
        float r2 = floor(p.y / 0.5), fy = fract(p.y / 0.5), q = h1(vec2(floor(along / 0.34), r2) + id * 3.0), u = fract(along / 0.34) - 0.5, leaf = h1(floor(vec2(along, p.y) * 34.0) + id); col = vec3(0.03, 0.055, 0.03);
        if (fy < 0.30 && abs(u) < 0.36 + fy * 0.2) col = (q < 0.5 ? vec3(0.32, 0.34, 0.36) : vec3(0.36, 0.17, 0.09)) * (0.6 + 0.8 * (0.5 - abs(u)));
        else if (length(vec2(u * 1.05, (fy - 0.58) * 0.95)) < 0.42 + 0.09 * leaf) { vec3 petal = q < 0.22 ? vec3(0.95, 0.30, 0.45) : q < 0.42 ? vec3(0.95, 0.86, 0.80) : q < 0.60 ? vec3(0.95, 0.62, 0.12) : q < 0.78 ? vec3(0.52, 0.28, 0.85) : vec3(0.20, 0.42, 0.16); col = mix(vec3(0.08, 0.19, 0.07), petal, step(0.42, leaf) * smoothstep(0.35, 0.6, fy)) * (0.45 + 0.75 * fract(leaf * 7.0)); }
      }
    } else {
      // Clean rooms: tiles to shoulder height, a rail, then paint. A lit mirror, a cabinet or a chart.
      vec2 g = fract(vec2(along, p.y) / 0.2); col = p.y < 1.5 ? vec3(0.42, 0.47, 0.48) * (1.0 - 0.28 * step(0.93, max(g.x, g.y)) * (1.0 - far)) * (0.93 + 0.1 * h1(floor(vec2(along, p.y) / 0.2))) : mix(vec3(0.40, 0.41, 0.39), vec3(0.30, 0.38, 0.40), step(0.5, j)); if (abs(p.y - 1.52) < 0.025) col = vec3(0.16, 0.22, 0.24);
      float m = floor(along / 1.25), u = fract(along / 1.25) * 1.25 - 0.625, q = h1(vec2(m, id.x + 6.0) + id.y);
      if (q < 0.4) { if (abs(u) < 0.42 && abs(p.y - 1.72) < 0.52) { col = vec3(0.16, 0.20, 0.23) + 0.35 * (1.0 - smoothstep(0.0, 0.35, abs(u + (p.y - 1.7) * 0.5))); if (abs(u) > 0.39 || abs(p.y - 1.72) > 0.49) col = vec3(0.5); } if (abs(u) < 0.30 && abs(p.y - 2.32) < 0.035) col = vec3(2.4); if (abs(u) < 0.5 && abs(p.y - 1.0) < 0.05) col = vec3(0.55); }
      else if (q < 0.7) { if (abs(u) < 0.5 && p.y > 1.35 && p.y < 2.2) { col = goods(vec2(along, p.y), id + m, 0.28, far) * 1.1; if (abs(fract(u * 2.0 + 0.5) - 0.5) > 0.46) col = vec3(0.6); } }
      else if (abs(u) < 0.30 && abs(p.y - 1.75) < 0.42) { col = vec3(0.68, 0.66, 0.58); col = mix(col, vec3(0.20, 0.32, 0.36), min(1.0, 1.0 - smoothstep(0.0, 0.02, abs(length(vec2(u, p.y - 1.85)) - 0.13)) + step(p.y, 1.55) * step(0.5, fract(p.y * 24.0)) * step(abs(u), 0.22))); }
    }
    // One solid thing on the floor: a low shelf, a bar, a till, a couch
    int n; vec3 lo = vec3(-9.0), hi = vec3(-8.0);
    if (kind == 1) { lo = vec3(0.45, 0.0, 1.55); hi = vec3(wide - 0.45, 1.02, 2.15); } else if (kind == 0) { lo = vec3(wide * 0.42, 0.0, 1.5 + k * 0.4); hi = vec3(wide - 0.75, 1.38, 2.4 + k * 0.4); }
    else if (kind == 5) { lo = vec3(0.6, 0.0, 1.3); hi = vec3(wide - 0.6, 0.98, 1.9); } else if (kind == 6) { lo = vec3(wide * 0.30, 0.0, 1.3); hi = vec3(wide * 0.72, 0.84, 2.6); }
    else if (kind == 4) { lo = vec3(wide * 0.34, 0.0, 1.9); hi = vec3(wide * 0.70, 0.86, 2.9); } else if (kind == 7) { lo = vec3(wide * 0.52, 0.0, 1.2); hi = vec3(wide - 0.5, 0.80, 2.2); } else if (kind == 3) { lo = vec3(wide * (0.2 + 0.3 * k), 0.0, 2.3); hi = vec3(wide * (0.62 + 0.3 * k), 1.06, 2.95); }
    float t2 = slab(o, d, lo, hi, n);
    if (t2 < t) {
      t = t2; p = o + d * t; float s = n == 0 ? p.z : p.x; shade = n == 1 ? 1.25 : 0.72;
      if (n == 1) col = kind == 1 ? vec3(0.34, 0.17, 0.075) : kind == 5 ? vec3(0.40, 0.38, 0.34) : kind == 6 || kind == 4 ? spines(vec2(p.x, 0.12 + p.z * 0.3), id + 3.0, far) * 1.2 : kind == 7 ? vec3(0.12, 0.25, 0.09) + vec3(0.7, 0.3, 0.45) * step(0.72, h1(floor(p.xz * 26.0))) : vec3(0.42, 0.42, 0.41);
      else if (kind == 0) col = p.y < 1.3 ? goods(vec2(s, p.y - 0.10), id * 3.0 + 1.0, 0.40, far) : vec3(0.75, 0.12, 0.10);
      else if (kind == 1) col = vec3(0.17, 0.075, 0.035) * (0.65 + 0.5 * step(0.1, fract(s / 0.22))) + vec3(0.18, 0.08, 0.02) * smoothstep(0.85, 1.0, p.y);
      else if (kind == 5) { col = p.y > 0.62 ? precious(vec2((fract(s / 0.15) - 0.5) * 0.15, p.y - 0.77), h1(vec2(floor(s / 0.15), 4.0) + id), false, vec3(0.10, 0.035, 0.04)) * 1.9 + 0.03 : vec3(0.17, 0.095, 0.055) * (0.7 + 0.4 * step(0.03, abs(fract(s / 0.45) - 0.5))); if (abs(fract(s / 0.9) - 0.5) > 0.488 || abs(p.y - 0.62) < 0.018 || p.y > 0.95) col = vec3(0.45, 0.35, 0.20); }
      else if (kind == 7) col = vec3(0.26, 0.15, 0.08) * (0.6 + 0.6 * step(0.1, fract(p.y * 7.0)));
      else if (kind == 3) { col = mix(vec3(0.50, 0.52, 0.52), vec3(0.28, 0.17, 0.09), step(0.5, j)) * (1.0 - 0.3 * step(0.97, fract(s / 0.7))); if (p.y < 0.1) col = vec3(0.05); }
      else col = vec3(0.24, 0.14, 0.08) * (0.7 + 0.5 * step(0.05, fract(p.y * 4.0)));
    }
    col *= light * power * shade;
    float z = 1.75; vec2 at = c + d.xy * (z / d.z);
    if (kind == 1 && z / d.z < t + 0.6) { // Lamps on cords over the bar
      float u = abs(fract(at.x / 1.05) - 0.5) * 1.05, y = at.y - 2.18, bell = step(abs(y), 0.13) * step(u, mix(0.20, 0.05, smoothstep(-0.13, 0.13, y))); if (u < 0.007 && y > 0.0) col = vec3(0.01);
      col = mix(col, y < -0.09 ? vec3(3.2, 1.9, 0.8) : vec3(0.55, 0.16, 0.06), bell); col += vec3(0.60, 0.30, 0.10) * exp(-6.0 * length(vec2(u, y + 0.12)));
    }
    // People inside, dark against the light
    for (int q = 0; q < 2; q++) {
      float who = h1(id + 41.0 + float(q) * 13.0); z = q == 0 ? 1.25 : 3.1; if (who < (q == 0 ? 0.42 : 0.62) || z / d.z > t) continue;
      at = c + d.xy * (z / d.z); col *= 1.0 - (q == 0 ? 0.90 : 0.80) * person(vec2(at.x - wide * (0.22 + 0.56 * fract(who * 31.0)), at.y), 1.6 + 0.18 * fract(who * 53.0), fract(who * 77.0));
    }
    // Something in the window: a ledge with goods, close enough to shift against everything behind it
    at = c + d.xy * (0.34 / d.z);
    if (kind == 0 && at.y < 1.05 && h > 0.25) {
      float y = at.y - 0.56; vec3 g = goods(vec2(at.x + 7.0, y + 0.03), id * 2.0 + 5.0, 0.62, far);
      if (y < 0.0) col = mix(vec3(0.045), light * 0.10, step(-0.035, y)); else if (dot(g, vec3(1.0)) > 0.16) col = g * light * 0.34;
    }
    // Mist at the bottom of a warm window
    float mist = (kind == 1 || kind == 7 ? 0.55 : 0.16) * (1.0 - smoothstep(0.45, 1.5, c.y + 0.25 * sin(c.x * 3.0 + id.x))); col = mix(col, light * power * (0.10 + 0.10 * h1(floor(c * 140.0)) * (1.0 - far)), mist);
    return mix(col, light * power * (kind == 2 ? 0.10 : 0.24), blur * 0.75);
  }`;

const ROOM = (homes: boolean) => /* glsl */`
  vec3 tone(float h) { return h < 0.34 ? vec3(1.0, 0.66, 0.34) : h < 0.60 ? vec3(1.0, 0.80, 0.56) : h < 0.80 ? vec3(0.62, 0.82, 1.0) : h < 0.93 ? vec3(0.80, 0.92, 1.0) : h < 0.965 ? vec3(1.0, 0.34, 0.62) : vec3(0.36, 0.9, 1.0); }
  // Light that comes out of one window. c is the place on the glass, in metres; d the line of sight, z inward.
  vec3 room(vec2 id, vec2 c, vec3 d, vec2 size, float blur) {
    float h = h1(id), k = h1(id + 17.3), j = h1(id.yx + 5.1), floorOn = step(0.86, h1(vec2(id.y, floor(id.x / 9.0))));
    float on = step(1.0 - max(uLit, floorOn * 0.8), h), dist = length(vAt - cameraPosition), far = smoothstep(20.0, 60.0, dist);
    // A dark room still gets a little of the street
    vec3 light = mix(mix(vec3(0.26, 0.34, 0.62), vec3(0.55, 0.22, 0.42), step(0.7, k)), tone(k), on); float power = mix(0.055 + 0.05 * j, 0.50 + 0.65 * j, on), deep = 2.8 + 2.4 * j;
    d = mix(vec3(-1.0), vec3(1.0), step(0.0, d)) * max(abs(d), vec3(1e-3)); d.z = max(d.z, 0.02); vec3 o = vec3(c, 0.0);
    vec3 end = vec3(size, deep), t3 = max((step(0.0, d) * end - o) / d, vec3(0.0)); t3.z = deep / d.z;
    float t = min(t3.x, min(t3.y, t3.z)); vec3 p = o + d * t, col; vec2 q = p.xy / size;
    vec3 paper = (j < 0.4 ? vec3(0.50, 0.44, 0.36) : j < 0.7 ? vec3(0.34, 0.40, 0.44) : vec3(0.44, 0.34, 0.28)) * (0.8 + 0.3 * k);
    float corner = 0.62 + 0.38 * smoothstep(0.0, 0.6, t == t3.z ? min(p.x, size.x - p.x) : deep - p.z), shade = corner * (1.0 - 0.45 * clamp(p.z / deep, 0.0, 1.0));
    if (t == t3.y) {
      if (d.y > 0.0) { col = vec3(0.34); ${homes ? 'col += 0.9 * (1.0 - smoothstep(0.0, 0.9, length(vec2(p.x - size.x * 0.5, p.z - deep * 0.45)))) * on;' : 'vec2 g = abs(fract(p.xz / 0.6) - 0.5); col *= 1.0 - 0.3 * step(0.47, max(g.x, g.y)) * (1.0 - far); col += 2.2 * on * soft2(vec2(abs(q.x - 0.5), mod(p.z, 1.8)), vec2(0.0, 0.7), vec2(0.24, 0.98), 0.02);'} }
      else col = vec3(0.15, 0.115, 0.09) * (0.8 + 0.4 * step(0.06, fract(p.x / 0.16)));
    } else {
      bool back = t == t3.z; float along = back ? p.x : p.z, u = fract(along / 0.85) - 0.5, cell = h1(vec2(floor(along / 0.85), id.x + id.y * 3.0)); col = paper * (back ? 1.0 : 0.72) * (0.55 + 0.45 * q.y); if (p.y < 0.12) col *= 0.45;
      ${homes ? `
      // Bookcase, chest, sofa or nothing; a picture, a door left open to a lit hall
      if (cell < 0.28 && p.y < 1.85) { float y = p.y / 0.34, s = h1(vec2(floor(along / 0.045), floor(y)) + id); col = fract(y) < 0.08 || abs(u) > 0.47 ? vec3(0.20, 0.12, 0.07) : fract(y) < 0.5 + 0.4 * s ? mix(vec3(0.30, 0.12, 0.09), vec3(0.12, 0.18, 0.24), step(0.5, fract(s * 7.0))) * (0.6 + 0.8 * fract(s * 13.0)) : vec3(0.05); }
      else if (cell < 0.52 && p.y < 0.92) { col = vec3(0.26, 0.17, 0.10) * (0.75 + 0.4 * step(0.08, fract(p.y / 0.3))); if (p.y > 0.86) col *= 1.4; } else if (cell < 0.74 && p.y < 0.78) col = mix(vec3(0.24, 0.11, 0.10), vec3(0.12, 0.17, 0.22), step(0.63, cell)) * (0.6 + 0.6 * smoothstep(0.2, 0.75, p.y));
      if (back && k > 0.7 && abs(p.x - size.x * 0.74) < 0.40 && p.y < 2.05) col = abs(p.x - size.x * 0.74) > 0.35 || p.y > 1.99 ? vec3(0.30, 0.24, 0.18) : vec3(0.95, 0.70, 0.42) * (0.5 + 0.3 * p.y) / max(power, 0.2) * 0.55;
      else if (abs(u) < 0.26 && abs(p.y - 1.72) < 0.24 && fract(cell * 9.0) > 0.35) { col = vec3(0.10, 0.09, 0.08); if (abs(u) < 0.22 && abs(p.y - 1.72) < 0.20) col = 0.12 + 0.34 * vec3(fract(cell * 31.0), fract(cell * 17.0), fract(cell * 43.0)) * (0.6 + 0.5 * step(p.y, 1.7)); }`
      : `
      // Cabinets, a board with papers, a screen somebody forgot
      if (cell < 0.45 && p.y < 1.35) col = vec3(0.23, 0.25, 0.27) * (1.0 - 0.45 * step(0.93, fract(p.y / 0.44))) * (1.0 - 0.4 * step(0.47, abs(u))) + 0.08 * box2(vec2(u, fract(p.y / 0.44)), vec2(-0.1, 0.6), vec2(0.1, 0.7));
      if (cell > 0.62 && abs(u) < 0.42 && abs(p.y - 1.75) < 0.42) { col = vec3(0.60, 0.62, 0.62); vec2 g = vec2(u, p.y) * vec2(5.0, 6.0); float s = h1(floor(g) + id); if (s > 0.45 && max(abs(fract(g.x) - 0.5), abs(fract(g.y) - 0.5)) < 0.36) col = mix(vec3(0.85, 0.80, 0.45), vec3(0.35, 0.60, 0.75), fract(s * 9.0)); }
      if (back && h > 0.96) col = mix(col, vec3(0.4, 1.0, 1.5), box2(abs(vec2(p.x - size.x * 0.5, p.y - 1.8)), vec2(0.0), vec2(0.6, 0.35)));`}
    }
    // A table or desk by the window${homes ? '' : ', with a monitor'}
    int n; float w0 = size.x * (0.10 + 0.25 * k), t2 = slab(o, d, vec3(w0, ${homes ? '0.0' : '0.66'}, 0.75), vec3(w0 + size.x * 0.45, ${homes ? '0.62' : '0.74'}, 1.45), n); if (t2 < t && j > 0.3) { t = t2; col = vec3(0.24, 0.17, 0.11) * (n == 1 ? 1.5 : 0.7); shade = 1.0; }
    col *= light * power * shade;
    ${homes ? 'vec2 l = c + d.xy * (1.7 / d.z) - vec2(size.x * 0.5, 2.05); if (k < 0.55 && 1.7 / d.z < t) { if (abs(l.x) < 0.008 && l.y > 0.0) col *= 0.2; col = mix(col, light * power * 2.2, on * step(abs(l.y), 0.13) * step(abs(l.x), mix(0.24, 0.10, smoothstep(-0.13, 0.13, l.y)))); }'
      : 'vec2 mon = c + d.xy * (1.05 / d.z) - vec2(w0 + size.x * 0.2, 0.96); if (j > 0.3 && 1.05 / d.z < t + 0.7 && max(abs(mon.x) - 0.27, abs(mon.y) - 0.17) < 0.0) col = max(abs(mon.x) - 0.25, abs(mon.y) - 0.15) < 0.0 ? (h > 0.7 ? vec3(0.25, 0.55, 0.85) * (0.35 + 0.4 * step(0.5, fract(mon.y * 26.0)) * step(mon.x, 0.1)) : vec3(0.012)) : vec3(0.02);'}
    // Somebody standing or sitting inside, dark against the light
    float who = h1(id + 41.0); if (who > 0.80 && 1.6 / d.z < t + 0.5) { vec2 at = c + d.xy * (1.6 / d.z); col *= 1.0 - 0.9 * person(vec2(at.x - size.x * (0.25 + 0.5 * fract(who * 31.0)), at.y - 0.05), 1.6 + 0.18 * fract(who * 53.0), fract(who * 77.0)); }
    // Curtains from the sides, or slats
    float veil = h1(id + 9.0), cx = c.x / size.x, cloth = 0.55 + 0.30 * sin(c.x * 44.0 + 2.0 * sin(c.x * 9.0)) + 0.15 * sin(c.x * 97.0);
    if (veil > ${homes ? '0.35' : '0.72'}) { float shut = ${homes ? '0.12 + 0.4' : '0.1 + 0.3'} * fract(veil * 23.0); if (cx < 0.12 + shut || cx > 0.88 - shut * 0.7) col = light * power * mix(0.12 + 0.24 * cloth, 0.26, blur) * (veil > 0.7 ? vec3(0.95, 0.74, 0.60) : vec3(0.72, 0.78, 0.86)) * (0.75 + 0.35 * smoothstep(0.4, 2.4, c.y)); }
    else if (veil < 0.2) { float s = fract(c.y * 13.0); col = mix(col * mix(0.10 + 0.9 * step(0.45, s), 0.45, blur), light * power * 0.30, step(s, 0.45) * (1.0 - blur) * (0.35 + 0.65 * s)); }
    return mix(col, light * power * 0.26, blur * 0.75);
  }`;

export function roomy(mat: THREE.MeshStandardMaterial, o: Rooms): THREE.MeshStandardMaterial {
  const uniforms = { uDetail: { value: o.detail }, uCells: { value: new THREE.Vector2(...o.cells) }, uSize: { value: new THREE.Vector2(...o.size) }, uLit: { value: o.lit }, ...HAZE_FLOOR };
  // Freed with the material, like its other textures.
  mat.addEventListener('dispose', () => o.detail.dispose());
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz; vFace = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uDetail; uniform vec2 uCells, uSize, uHazeFrom; uniform float uLit, uHazeY, uHazeDepth; uniform vec3 uHazeA, uHazeB; varying vec3 vAt, vFace;
        ${COMMON}${o.shop ? SHOP : ROOM(!!o.homes)}`)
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += inside;')
      // Glass mirrors the neon opposite.
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= mix(1.0, 1.7, glass);\n#endif')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(4.0, 0.9, glass)));')
      // Streets glow into the haze between far buildings, so each row stands paler than the one before it
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        { float away = smoothstep(uHazeFrom.x, uHazeFrom.y, length(vViewPosition)), sunk = exp(-max(0.0, vAt.y - uHazeY) / uHazeDepth) * away;
          if (sunk > 0.003) gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uHazeA, uHazeB, 0.5 + 0.5 * sin(vAt.x * 0.013 + vAt.z * 0.009)), min(0.9, sunk)); }`);
  };
  mat.customProgramCacheKey = () => `rooms${o.shop ? 's' : ''}${o.homes ? 'h' : ''}`;
  return mat;
}
