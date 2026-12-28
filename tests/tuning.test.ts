import { describe, expect, it } from 'vitest';
import { guess, lower, plainer } from '../src/core/tuning';
import { Pace } from '../src/core/Pace';
import { DEFAULT_SETTINGS, SAVE_KEY, SaveStore } from '../src/core/Save';
import { STILL, worn } from '../src/world/LightPool';

describe('what a computer can draw', () => {
  it('gives strong cards the full picture', () => { for (const c of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11)', 'ANGLE (AMD, AMD Radeon RX 6600 Direct3D11)', 'ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics Direct3D11)', 'AMD Radeon Pro 5500M', '']) expect(guess(c), c).toBe('high'); });
  it('starts built-in graphics lower', () => { for (const c of ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce MX250 Direct3D11)', 'Intel(R) HD Graphics 400, or similar']) expect(guess(c), c).toBe('medium'); });
  it('starts the weakest at the bottom', () => { for (const c of ['ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11)', 'ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11)', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Microsoft Basic Render Driver']) expect(guess(c), c).toBe('low'); });
  it('goes down one step at a time and no further than low', () => { expect(lower('high')).toBe('medium'); expect(lower('medium')).toBe('low'); expect(lower('low')).toBe('low'); expect(plainer('high', 'medium')).toBe('medium'); expect(plainer('low', 'high')).toBe('low'); });
});

describe('a computer that is too slow whatever is given up', () => {
  const run = (p: Pace, ms: number, secs: number) => { for (let t = 0; t < secs * 1000; t += ms) p.note(ms); };
  it('is noticed', () => { const p = new Pace(5); run(p, 40, 20); expect(p.beaten).toBe(true); });
  it('is not one that manages with a less sharp picture', () => { const p = new Pace(5); for (let t = 0; t < 60_000;) { const ms = p.level >= 2 ? 16.7 : 28; p.note(ms); t += ms; } expect(p.beaten).toBe(false); });
  it('is forgotten with a new quality', () => { const p = new Pace(5); run(p, 40, 20); p.reset(); expect(p.beaten).toBe(false); });
});

describe('the automatic picture quality in a save', () => {
  const open = (settings: object) => { const m = new Map([[SAVE_KEY, JSON.stringify({ version: 2, settings })]]); return new SaveStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }, DEFAULT_SETTINGS).data.settings; };
  it('is on for whoever never chose', () => { expect(open({ quality: 'high' }).auto).toBe(true); expect(open({}).auto).toBe(true); });
  it('leaves a choice alone', () => { expect(open({ quality: 'low' })).toMatchObject({ auto: false, quality: 'low' }); expect(open({ quality: 'high', auto: false })).toMatchObject({ auto: false, quality: 'high' }); });
  it('remembers what it found out', () => { expect(open({ quality: 'medium', auto: true })).toMatchObject({ auto: true, quality: 'medium' }); });
});

describe('the still shadow of the moon', () => {
  it('is kept while the player stands and drawn again on the way', () => { expect(worn(0, 0.5)).toBe(false); expect(worn(STILL.metres + 0.1, 0)).toBe(true); expect(worn(0, STILL.seconds + 0.1)).toBe(true); });
});
