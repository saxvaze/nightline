export interface P3 { x: number; y: number; z: number }

export interface Box {
  minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number;
  enabled: boolean;
  /** Stops bullets and sight. Glass and rails set this to false. */
  bulletproof: boolean;
  /** Set on unlocked doors: shut right now, but route planning may go through. */
  walkable?: boolean;
  /** What the surface is made of; picks impact sparks and sounds. */
  kind: 'concrete' | 'metal' | 'glass' | 'soft';
}

export interface RayHit { dist: number; normal: P3; box: Box }
export interface MoveResult { grounded: boolean; hitWall: boolean }

const STEP = 0.45;
/** The boxes round the body that is moving right now: one list for all of them. */
const NEAR: Box[] = [];

/** Static world made of axis-aligned boxes. Bodies are upright cylinders whose origin is at the feet. */
export class CollisionWorld {
  readonly boxes: Box[] = [];
  /** The very bottom. Nothing falls below it. */
  floorY = 0;
  /** The height people walk at. Higher than `floorY` only on maps with edges to fall from. */
  level = 0;
  /** Where there is a floor at `level`. Null means everywhere. */
  ground: { minX: number; maxX: number; minZ: number; maxZ: number }[] | null = null;

  /** True when there is floor here and for `margin` metres around, or the map has no edges. */
  onGround(x: number, z: number, margin = 0): boolean {
    return !this.ground || this.ground.some((g) => x >= g.minX + margin && x <= g.maxX - margin && z >= g.minZ + margin && z <= g.maxZ - margin);
  }

  /** `x`/`z` are the centre, `y` is the underside. */
  add(x: number, y: number, z: number, w: number, h: number, d: number,
      opts: Partial<Pick<Box, 'bulletproof' | 'kind'>> = {}): Box {
    const box: Box = {
      minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2,
      enabled: true, bulletproof: opts.bulletproof ?? true, kind: opts.kind ?? 'concrete',
    };
    this.boxes.push(box);
    return box;
  }

  /** Moves in short steps, so a long frame can never carry a body through a wall. */
  move(p: P3, dx: number, dy: number, dz: number, r: number, h: number): MoveResult {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / (r * 0.5)));
    const out: MoveResult = { grounded: false, hitWall: false };
    const reach = Math.hypot(dx, dz) + r + 0.01;
    const near = NEAR; near.length = 0;
    for (const b of this.boxes) if (b.enabled && b.maxX > p.x - reach && b.minX < p.x + reach && b.maxZ > p.z - reach && b.minZ < p.z + reach) near.push(b);
    // A top with too little room above it is a wall, or the roof would push the body out sideways through the side of a train. The floor itself never is: who stood up beside something low sank through it.
    const cramped = (b: Box) => b.maxY > this.level + 0.001 && near.some((c) => c.minY >= p.y + h - 0.01 && c.minY < b.maxY + h - 0.001 && c.maxX > b.minX && c.minX < b.maxX && c.maxZ > b.minZ && c.minZ < b.maxZ && overlaps(p, c, r));
    for (let i = 0; i < n; i++) {
      const fromX = p.x, fromZ = p.z, trapped = near.some((b) => b.minY <= p.y + STEP && b.maxY > p.y + STEP && overlaps(p, b, r - 0.05));
      p.x += dx / n; p.z += dz / n;
      for (let pass = 0; pass < 2; pass++) for (const b of near) {
        if (b.minY >= p.y + h || b.maxY <= p.y || (b.maxY <= p.y + STEP && !cramped(b))) continue;
        if (this.pushOut(p, b, r)) out.hitWall = true;
      }
      // A big correction means being squeezed out through whatever is on the other side. Stay put, unless a door shut on the body.
      if (!trapped && Math.hypot(p.x - fromX, p.z - fromZ) > r) { p.x = fromX; p.z = fromZ; }
      const before = p.y;
      p.y += dy / n;
      out.grounded = false;
      if (p.y <= this.floorY) { p.y = this.floorY; out.grounded = true; }
      for (const b of near) {
        if (!overlaps(p, b, r * 0.92)) continue;
        if (b.maxY >= p.y && b.maxY <= before + STEP) {
          if (dy <= 0 && !cramped(b)) { p.y = b.maxY; out.grounded = true; }
        } else if (dy > 0 && before + h <= b.minY + 0.3 && p.y + h > b.minY) p.y = b.minY - h;
      }
    }
    return out;
  }

  private pushOut(p: P3, b: Box, r: number): boolean {
    const nx = Math.min(b.maxX, Math.max(b.minX, p.x));
    const nz = Math.min(b.maxZ, Math.max(b.minZ, p.z));
    const dx = p.x - nx, dz = p.z - nz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    if (d2 > 1e-9) {
      const d = Math.sqrt(d2), k = (r - d) / d;
      p.x += dx * k; p.z += dz * k;
      return true;
    }
    const left = p.x - b.minX, right = b.maxX - p.x, back = p.z - b.minZ, front = b.maxZ - p.z;
    const m = Math.min(left, right, back, front);
    if (m === left) p.x = b.minX - r;
    else if (m === right) p.x = b.maxX + r;
    else if (m === back) p.z = b.minZ - r;
    else p.z = b.maxZ + r;
    return true;
  }

  raycast(o: P3, d: P3, max: number): RayHit | null {
    let box: Box | null = null, limit = max, axis = 0, sign = 0;
    for (const b of this.boxes) {
      if (!b.enabled || !b.bulletproof) continue;
      const t = enter(o, d, b, limit);
      if (t >= 0 && t < limit) { limit = t; box = b; axis = side.axis; sign = side.sign; }
    }
    if (d.y < -1e-6) {
      const t = (this.floorY - o.y) / d.y;
      if (t >= 0 && t < limit) { limit = t; box = FLOOR; axis = 1; sign = 1; }
    }
    return box && { dist: limit, normal: facing(axis, sign), box };
  }

  /** True when nothing solid sits between the two points. */
  clear(a: P3, b: P3): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return true;
    const d = { x: dx / len, y: dy / len, z: dz / len }, max = len - 0.05; // Anything at all is enough, so this may stop at the first
    for (const b of this.boxes) if (b.enabled && b.bulletproof) { const t = enter(a, d, b, max); if (t >= 0 && t < max) return false; }
    return d.y > -1e-6 || (this.floorY - a.y) / d.y < 0 || (this.floorY - a.y) / d.y >= max;
  }
}

const FLOOR: Box = {
  minX: -1e6, maxX: 1e6, minY: -1, maxY: 0, minZ: -1e6, maxZ: 1e6, enabled: true, bulletproof: true, kind: 'concrete',
};

function overlaps(p: P3, b: Box, r: number): boolean {
  const nx = Math.min(b.maxX, Math.max(b.minX, p.x)) - p.x;
  const nz = Math.min(b.maxZ, Math.max(b.minZ, p.z)) - p.z;
  return nx * nx + nz * nz < r * r;
}

type Block = Omit<Box, 'enabled' | 'bulletproof' | 'kind'>;
/** Which face the last line went in through. Kept here, so that asking hundreds of boxes leaves nothing behind to clear away. */
const side = { axis: 0, sign: 0 };
const facing = (axis: number, sign: number): P3 => ({ x: axis === 0 ? sign : 0, y: axis === 1 ? sign : 0, z: axis === 2 ? sign : 0 });

/** How far along the line it goes into the box, or -1 when it does not, or began inside. */
function enter(o: P3, d: P3, b: Block, max: number): number {
  let t0 = 0, t1 = max, axis = -1, sign = 0;
  if (Math.abs(d.x) < 1e-9) { if (o.x < b.minX || o.x > b.maxX) return -1; }
  else { const k = 1 / d.x, a = ((k > 0 ? b.minX : b.maxX) - o.x) * k, c = ((k > 0 ? b.maxX : b.minX) - o.x) * k; if (a > t0) { t0 = a; axis = 0; sign = k > 0 ? -1 : 1; } if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(d.y) < 1e-9) { if (o.y < b.minY || o.y > b.maxY) return -1; }
  else { const k = 1 / d.y, a = ((k > 0 ? b.minY : b.maxY) - o.y) * k, c = ((k > 0 ? b.maxY : b.minY) - o.y) * k; if (a > t0) { t0 = a; axis = 1; sign = k > 0 ? -1 : 1; } if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(d.z) < 1e-9) { if (o.z < b.minZ || o.z > b.maxZ) return -1; }
  else { const k = 1 / d.z, a = ((k > 0 ? b.minZ : b.maxZ) - o.z) * k, c = ((k > 0 ? b.maxZ : b.minZ) - o.z) * k; if (a > t0) { t0 = a; axis = 2; sign = k > 0 ? -1 : 1; } if (c < t1) t1 = c; if (t0 > t1) return -1; }
  side.axis = axis; side.sign = sign; return axis < 0 ? -1 : t0;
}

export function rayBox(o: P3, d: P3, b: Block, max: number): { dist: number; normal: P3 } | null {
  const t = enter(o, d, b, max); return t < 0 ? null : { dist: t, normal: facing(side.axis, side.sign) };
}
