import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Sound } from '../src/core/Audio';
import { AT_ONCE, LATEST, SPACES, SPACES_OF, STEPS, heard, lengthOf, spaceAt, tail, wallBetween, type Place, type SpaceId } from '../src/core/Space';
import { CollisionWorld } from '../src/world/Collision';

const RATE = 12000, ids = Object.keys(SPACES) as SpaceId[];
const dice = (x = 7) => () => (x = (x * 16807) % 2147483647) / 2147483647;
const sum = (d: Float32Array, from = 0, to = d.length) => { let e = 0; for (let i = Math.round(from); i < Math.min(d.length, to); i++) e += d[i] * d[i]; return e; };

describe('what reaches the ear', () => {
  it('is quieter and duller behind a wall, but never gone', () => {
    for (const d of [2, 10, 25, 40]) {
      const open = heard(d, 1), shut = heard(d, 1, 1);
      expect(shut.gain).toBeLessThan(open.gain * 0.7); expect(shut.gain).toBeGreaterThan(open.gain * 0.35);
      expect(shut.cut).toBeLessThan(open.cut * 0.5); expect(shut.cut).toBeGreaterThan(400);
    }
    expect(heard(10, 1, 0.5).cut).toBeGreaterThan(heard(10, 1, 1).cut);
  });
  it('is shaded behind the player and never quieter for it', () => {
    expect(heard(5, 1).behind).toBe(0); expect(heard(5, 0).behind).toBe(0); expect(heard(5, -1).behind).toBe(1);
    expect(heard(5, -1).gain).toBeGreaterThan(heard(5, 1).gain);
  });
  it('comes late from far away, and only big sounds do', () => {
    expect(heard(AT_ONCE, 1, 0, true).late).toBe(0);
    expect(heard(AT_ONCE + 34.3, 1, 0, true).late).toBeCloseTo(0.1);
    expect(heard(2000, 1, 0, true).late).toBe(LATEST);
    expect(heard(100, 1, 1).late).toBe(0);
  });
  it('is mostly the answer of the walls when it is far or round a corner', () => {
    expect(heard(1, 1).walls).toBe(0); expect(heard(40, 1).walls).toBeGreaterThan(heard(8, 1).walls); expect(heard(12, 1, 1).walls).toBeGreaterThan(heard(12, 1).walls);
    for (let d = 0; d < 300; d += 7) expect(heard(d, 1, 1).walls).toBeLessThanOrEqual(STEPS);
  });
});

describe('what stands in between', () => {
  const ear = { x: 0, y: 1.65, z: 0 }, at = { x: 0, y: 1.3, z: -10 };
  const through = (f: (w: CollisionWorld) => void) => { const w = new CollisionWorld(); f(w); return wallBetween((a, b) => w.clear(a, b), ear, at); };
  it('is nothing in the open, behind glass or over a low crate', () => {
    expect(through(() => {})).toBe(0);
    expect(through((w) => w.add(0, 0, -5, 20, 4, 0.2, { bulletproof: false, kind: 'glass' }))).toBe(0);
    expect(through((w) => w.add(0, 0, -5, 1, 1, 1))).toBe(0);
  });
  it('counts a wall whole, and a pillar or a chest-high block in part', () => {
    expect(through((w) => w.add(0, 0, -5, 40, 8, 0.4))).toBe(1);
    const pillar = through((w) => w.add(0, 0, -5, 0.8, 8, 0.8)), block = through((w) => w.add(0, 0, -8, 40, 1.7, 0.4));
    for (const k of [pillar, block]) { expect(k).toBeGreaterThan(0.3); expect(k).toBeLessThan(0.9); }
  });
});

describe('the echo of a place', () => {
  const made = Object.fromEntries(ids.map((id) => [id, tail(SPACES[id], RATE, dice())])) as Record<SpaceId, [Float32Array, Float32Array]>;
  /** Seconds until all but a thousandth of the energy has come. */
  const dies = (d: Float32Array) => { const all = sum(d); let left = all, i = 0; while (left > all / 1000) left -= d[i] * d[i++]; return i / RATE; };
  it('has the loudness the table asks for, and is different in each ear', () => {
    for (const id of ids) {
      const [l, r] = made[id]; expect(l.length).toBe(Math.ceil(lengthOf(SPACES[id]) * RATE)); expect(l.every(Number.isFinite)).toBe(true);
      expect(10 * Math.log10((sum(l) + sum(r)) / 2)).toBeCloseTo(SPACES[id].wet, 1); expect(l).not.toEqual(r);
    }
  });
  it('is over at once in a carriage or a hut, and long in a tunnel or a hall', () => {
    for (const small of ['carriage', 'hut', 'track'] as const) expect(dies(made[small][0])).toBeLessThan(0.15);
    for (const big of ['tunnel', 'hall'] as const) expect(dies(made[big][0])).toBeGreaterThan(0.7);
    expect(dies(made.street[0])).toBeGreaterThan(dies(made.carriage[0]) * 2);
  });
  it('comes back once from the slope across the valley, after a silence', () => {
    const [l] = made.mountain, part = (a: number, b: number) => sum(l, a * RATE, b * RATE) / (b - a);
    expect(part(0.46, 0.56)).toBeGreaterThan(part(0.3, 0.44) * 20);
  });
  it('is thrown back by the walls of the proving ground, one after the other, and rolls on', () => {
    const [l, q] = made.bowl, near = (t: number) => sum(l, (t - 0.01) * RATE, (t + 0.03) * RATE) + sum(q, (t - 0.01) * RATE, (t + 0.03) * RATE);
    expect(near(0.13)).toBeGreaterThan(near(0.085) * 8); expect(near(0.256)).toBeGreaterThan(near(0.225) * 3); expect(near(0.256)).toBeGreaterThan(near(0.13));
    expect(dies(l)).toBeGreaterThan(0.7); expect(dies(made.gate[0])).toBeLessThan(dies(l) * 0.7);
  });
  it('knows every place on every map before the mission starts', () => {
    for (const map of Object.keys(SPACES_OF) as Place[]) for (const roofed of [true, false]) for (const tunnel of [true, false]) expect(SPACES_OF[map]).toContain(spaceAt(map, roofed, tunnel));
    expect(spaceAt('train', true, true)).toBe('carriage'); expect(spaceAt('train', false, true)).toBe('tunnel'); expect(spaceAt('valley', true)).toBe('hall'); expect(spaceAt('mountain', false)).toBe('mountain'); expect(spaceAt('range', false)).toBe('bowl'); expect(spaceAt('range', true)).toBe('gate');
  });
});

/** Just enough of a sound card to see what it is told. */
function card() {
  const starts: number[] = [], notes: number[] = [], made: Record<string, number> = {}, on = new Set<object>();
  const param = (kind = '') => ({ value: 0, setValueAtTime: (v: number) => { if (kind === 'Oscillatorfrequency') notes.push(v); }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (kind: string) => { made[kind] = (made[kind] ?? 0) + 1; const n: Record<string, unknown> = { connect: (to: unknown) => to, disconnect() {}, start: (t = 0) => { starts.push(t); on.add(n); }, stop: () => on.delete(n) }; for (const p of ['gain', 'frequency', 'Q', 'pan', 'detune', 'playbackRate', 'threshold', 'ratio']) n[p] = param(kind + p); return n; };
  const c: Record<string, unknown> = { state: 'running', currentTime: 1, sampleRate: 8000, destination: {}, starts, notes, on, made, suspend: async () => { c.state = 'suspended'; }, resume: async () => { c.state = 'running'; },
    createBuffer: (n: number, len: number) => { const d = Array.from({ length: n }, () => new Float32Array(len)); return { getChannelData: (i: number) => d[i], copyToChannel() {} }; } };
  for (const k of ['Gain', 'BiquadFilter', 'DynamicsCompressor', 'WaveShaper', 'Convolver', 'BufferSource', 'Oscillator', 'StereoPanner']) c[`create${k}`] = () => node(k);
  return c as unknown as { state: string; starts: number[]; notes: number[]; on: Set<object>; made: Record<string, number>; currentTime: number };
}

describe('the sound of the game', () => {
  let c: ReturnType<typeof card>, s: Sound, page: { hidden: boolean }, on: Record<string, () => void>, asked: number;
  const far = { x: 0, y: 0, z: -80 };
  beforeEach(() => {
    c = card(); on = {}; page = { hidden: false }; asked = 0;
    const listen = (e: string, f: () => void) => { on[e] = f; };
    vi.stubGlobal('AudioContext', function () { return c; }); vi.stubGlobal('document', Object.assign(page, { addEventListener: listen })); vi.stubGlobal('addEventListener', listen);
    s = new Sound(); s.prepare(['street']); s.unlock(); s.blocked = () => { asked++; return 1; }; c.starts.length = 0; c.on.clear();
    return () => vi.unstubAllGlobals();
  });
  it('asks once per sound what is in the way, and never for warnings or the player', () => {
    s.shot('guard', far); expect(asked).toBe(1); s.explode(far); expect(asked).toBe(2);
    s.shot('smg'); s.step('wet', true); s.reload(0); s.knife('raise', far); s.charge(far); s.shell(far); expect(asked).toBe(2);
  });
  it('lets far shots come late, but never a warning', () => {
    const first = (f: () => void) => { c.starts.length = 0; f(); return Math.min(...c.starts) - c.currentTime; };
    expect(first(() => s.explode(far))).toBeGreaterThan(0.15); expect(first(() => s.shot('guard', far))).toBeGreaterThan(0.15);
    for (const f of [() => s.knife('raise', far), () => s.charge(far), () => s.shell(far), () => s.scurry('snow', far), () => s.shot('pistol'), () => s.hit(true)]) expect(first(f)).toBe(0);
  });
  it('stops while nobody looks at the page, and comes back', async () => {
    page.hidden = true; on.visibilitychange(); expect(c.state).toBe('suspended');
    s.unlock(); expect(c.state).toBe('suspended'); // Not even for a click that came through before it was hidden
    page.hidden = false; on.visibilitychange(); expect(c.state).toBe('running');
    c.state = 'interrupted'; on.pointerdown(); expect(c.state).toBe('running'); // A phone call
  });
  it('makes a clatter of a whole stack coming down, not fifty sounds', () => {
    for (let i = 0; i < 50; i++) s.impact(i % 2 ? 'tin' : 'glass', { x: 1, y: 0, z: 1 }, 0.5);
    const few = c.starts.length; expect(few).toBeGreaterThan(0); expect(few).toBeLessThan(30);
  });
  it('knows every loose thing, with and without a strength, and shots as before', () => {
    for (const k of ['tin', 'glass', 'card', 'steel', 'plastic', 'wood', 'metal', 'concrete']) for (const f of [undefined, 0, 0.5, 4]) { c.currentTime += 1; c.starts.length = 0; s.impact(k, { x: 1, y: 0, z: 1 }, f); expect(c.starts.length, `${k} ${f}`).toBeGreaterThan(0); }
  });

  it('fires the machine gun from one loop, whatever the number of shots', () => {
    s.prepare(['bowl', 'gate']); const all = () => Object.values(c.made).reduce((a, b) => a + b, 0), hold = (n: number, gap: number) => { for (let i = 0; i < n; i++) { s.cicada(i); c.currentTime += gap; } };
    s.cicada(0); const first = all(); hold(40, 0.05); expect(all()).toBe(first); hold(20, 0.12); expect(all()).toBe(first); // Nor does a slow frame begin it anew
    expect(c.on.size).toBe(0); // It ends by itself when nobody asks for more
    c.currentTime += 1; s.cicada(0); expect(all()).toBeGreaterThan(first); expect(all() - first).toBeLessThan(8);
  });
  it('turns the barrels without cost when they stand still', () => {
    const all = () => c.starts.length; s.spin(0); expect(all()).toBe(0); s.spin(0.5); const n = all(); expect(n).toBeGreaterThan(0); expect(c.on.size).toBe(n);
    for (const k of [0.6, 1, 1, 1, 0.4]) s.spin(k); expect(all()).toBe(n); s.spin(0); expect(c.on.size).toBe(0); s.spin(0); expect(all()).toBe(n);
  });
  it('follows a round until it lands, and leaves nothing running in a pause', () => {
    let at: { x: number; y: number; z: number } | null = { x: 0, y: 2, z: -3 }, looked = 0;
    s.rocket(() => { looked++; return at; }); const n = c.on.size; expect(n).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) { at = { x: 0, y: 2, z: -3 - i }; s.update(1 / 60); c.currentTime += 1 / 60; } expect(looked).toBe(6); expect(c.on.size).toBe(n);
    at = null; s.update(1 / 60); expect(c.on.size).toBe(0); s.update(1 / 60); expect(looked).toBe(7);
    s.rocket(() => null); expect(c.on.size).toBe(0);
    s.rocket(() => far as never); s.spin(1); s.quiet(); expect(c.on.size).toBe(0);
  });
  it('hears the blast late, the warning of a door at once, and never loses either behind a wall', () => {
    const first = (f: () => void) => { c.starts.length = 0; f(); return Math.min(...c.starts) - c.currentTime; };
    expect(first(() => s.bigBlast(far))).toBeGreaterThan(0.15); expect(first(() => s.launch())).toBe(0);
    asked = 0; expect(first(() => s.siren(far))).toBeLessThan(0.06); expect(asked).toBe(0);
    for (let i = 0; i < 12; i++) { expect(first(() => s.slam(far, i % 2 > 0))).toBeLessThan(0.08); expect(c.starts.length).toBeGreaterThan(5); }
  });
  it('keeps the bells and gongs off the ping of a head hit', () => {
    for (const f of [() => s.launch(), () => s.gong('start'), () => s.gong('end'), () => s.siren(far), () => s.loadShell(0), () => s.loadShell(1), () => s.loadShell(2), () => s.heave(), () => s.slam(far, true), () => s.slam(far, false)]) {
      c.notes.length = 0; f(); for (const hz of c.notes) for (const ping of [2349, 3520]) expect(Math.abs(hz / ping - 1)).toBeGreaterThan(0.06);
    }
    c.notes.length = 0; s.launch(); expect(Math.min(...c.notes)).toBeLessThan(65); expect(c.notes.filter((hz) => hz >= 90 && hz <= 200).length).toBeGreaterThan(3);
  });
});
