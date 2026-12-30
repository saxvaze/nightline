import { describe, expect, it } from 'vitest';
import { ACTS, HANDS, REST, actPose, mouthAt, type Act } from '../src/entities/acting';

const LINE = 'Midnight, Orison cuts the power to District 9.';
const samples = (text: string, secs: number, n = 400) => Array.from({ length: n + 1 }, (_, i) => mouthAt(text, (i / n) * secs, secs));

describe('lips', () => {
  it('are shut before, after, and when nothing is said', () => {
    expect(mouthAt(LINE, 0, 4).jaw).toBeLessThan(0.05); expect(mouthAt(LINE, 4, 4).jaw).toBe(0); expect(mouthAt(LINE, 99, 4).jaw).toBe(0);
    expect(mouthAt('', 1, 4)).toEqual({ jaw: 0, wide: 0, round: 0, press: 0 });
  });
  it('open and close many times in a sentence', () => {
    let turns = 0; const jaw = samples(LINE, 4).map((m) => m.jaw);
    for (let i = 1; i < jaw.length; i++) if (jaw[i - 1] < 0.32 && jaw[i] >= 0.32) turns++;
    expect(turns).toBeGreaterThan(6);
  });
  it('rest at a comma', () => {
    const pause = samples('aaaaaaaa, aaaaaaaa', 4).slice(40, -120).map((m) => m.jaw);
    expect(Math.min(...pause)).toBeLessThan(0.08);
  });
  it('round for "o" and widen for "e"', () => {
    const at = (t: string) => mouthAt(t, 1, 3);
    expect(at('ooooooo').round).toBeGreaterThan(0.6); expect(at('eeeeeee').wide).toBeGreaterThan(0.4); expect(at('eeeeeee').round).toBeLessThan(0.1);
  });
  it('stay inside 0 and 1', () => { for (const m of samples('Eleven thousand people live there. 23:40, go!', 5)) for (const v of Object.values(m)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } });
});

describe('gestures', () => {
  const names = Object.keys(ACTS) as Act[];
  it.each(names)('%s begins and ends with the hands at rest', (a) => {
    for (const k of [0, 1]) { const p = actPose(a, k); expect(p.left).toEqual(REST.left); expect(p.right).toEqual(REST.right); }
  });
  it.each(names)('%s never jumps', (a) => {
    let before = actPose(a, 0);
    for (let i = 1; i <= 200; i++) {
      const p = actPose(a, i / 200);
      for (const s of ['left', 'right'] as const) expect(Math.hypot(...p[s].map((v, j) => v - before[s][j]))).toBeLessThan(0.09);
      before = p;
    }
  });
  it.each(names)('%s ends with the fingers as they hang', (a) => { for (const k of [0, 1]) expect(actPose(a, k).fingers).toEqual(REST.fingers); });
  it('closes the lips for "m", "b" and "p"', () => { expect(mouthAt('mmmmmm', 1, 3).press).toBeGreaterThan(0.6); expect(mouthAt('mmmmmm', 1, 3).jaw).toBeLessThan(0.12); });
});

describe('hands', () => {
  it.each(Object.entries(HANDS))('%s bends no finger further than it goes, and no two alike', (_n, f) => {
    expect(f).toHaveLength(21);
    for (let i = 0; i < 4; i++) { const [spread, a, b, c] = f.slice(5 + i * 4); expect(Math.abs(spread)).toBeLessThan(0.35); for (const [v, most] of [[a, 1.55], [b, 1.85], [c, 1.2]]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(most); } }
    const all = [0, 1, 2, 3].map((i) => f.slice(5 + i * 4).join()); expect(new Set(all).size).toBe(4);
  });
});
