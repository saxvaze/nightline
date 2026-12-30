import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { across, bent, lobe, stretched } from '../src/world/brushed';

describe('highlights on brushed metal', () => {
  // Fails when a new version of three.js words its shaders differently: the guns would lose the effect, or not be drawn at all
  it('fits the shaders of the installed three.js, and leaves others alone', () => {
    expect(stretched(ShaderChunk.lights_physical_pars_fragment)).toContain('brushK > 0.0'); expect(stretched('something else')).toBeNull();
    expect(bent(ShaderChunk.lights_fragment_maps)).toContain('brushK'); expect(bent('something else')).toBeNull();
  });
  it('is wider across the scratches than along them, more so with more brushing', () => {
    for (const a of [0.05, 0.09, 0.18]) { expect(across(a, 0)).toBeCloseTo(a); expect(across(a, 1)).toBeGreaterThan(a * 1.5); expect(across(a, 1)).toBeLessThan(0.6); expect(across(a, 0.5)).toBeLessThan(across(a, 1)); }
    expect(lobe(across(0.09, 1), 0.09, [0.2, 0, Math.sqrt(0.96)])).toBeGreaterThan(5 * lobe(across(0.09, 1), 0.09, [0, 0.2, Math.sqrt(0.96)]));
  });
  it('spreads the light and adds none', () => {
    const sum = (x: number, y: number) => { let s = 0; const n = 900, m = 360; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = (i + 0.5) / n, r = Math.sqrt(1 - c * c), p = ((j + 0.5) / m) * Math.PI * 2; s += lobe(x, y, [r * Math.cos(p), r * Math.sin(p), c]) * c; } return (s * 2 * Math.PI) / (n * m); };
    expect(sum(0.18, 0.18)).toBeCloseTo(1, 1); expect(sum(across(0.18, 1), 0.18)).toBeCloseTo(1, 1);
    expect(lobe(across(0.09, 1), 0.09, [0, 0, 1])).toBeLessThan(lobe(0.09, 0.09, [0, 0, 1]));
  });
});
