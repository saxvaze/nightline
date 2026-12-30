import { describe, expect, it } from 'vitest';
import { mouthAt } from '../src/entities/acting';
import { VOICES, voiceOf, voicesOf } from '../src/voice/lines';

const SOURCES = import.meta.glob<string>(['../src/missions/*.ts', '../src/core/Game.ts'], { eager: true, query: '?raw', import: 'default' });

describe('spoken lines', () => {
  it('cover everything Paracetamol says, and nothing he no longer says: change a text and it needs a new recording', () => {
    const said = new Set<string>();
    for (const [file, code] of Object.entries(SOURCES)) {
      if (file.includes('northbound')) continue; // Only the conductor speaks there
      const his = code.replace(/\.\.\.radio\((?:'(?:[^'\\]|\\.)*'(?:, )?)*\)/g, '').replace(/\{ who: 'CONDUCTOR'[^}]*\}/g, '');
      for (const part of his.matchAll(/who: 'PARACETAMOL', text: ('(?:[^'\\]|\\.)*'|"[^"]*")|(?:para|\bsay)\((?:g, )?((?:(?:'(?:[^'\\]|\\.)*'|"[^"]*")(?:, )?)+)\)|^  \d+: \[.*$/gm)) for (const m of part[0].replace("who: 'PARACETAMOL'", '').matchAll(/'((?:[^'\\]|\\.)*)'|"([^"]*)"/g)) said.add((m[1] ?? m[2]).replace(/\\'/g, "'"));
    }
    expect([...said].filter((t) => !voiceOf(t))).toEqual([]); expect(VOICES.filter((v) => !said.has(v.text)).map((v) => v.text)).toEqual([]);
  });
  it('are loaded with the mission that needs them', () => { for (const v of VOICES) { const file = Object.keys(SOURCES).find((f) => f.toLowerCase().includes(v.mission.replace('-', '')))!, code = SOURCES[file]; expect(v.id === 'caught' || code.includes(v.text) || code.includes(v.text.replace(/'/g, "\\'")), `${v.mission}: ${v.text}`).toBe(true); } });
  it('have a file each, and no file is left over', () => { expect(Object.keys(import.meta.glob('../src/voice/*.mp3')).sort()).toEqual(VOICES.map((v) => `../src/voice/${v.id}.mp3`).sort()); });
  it('give one time for each word, in order and inside the recording', () => {
    for (const v of VOICES) {
      expect(v.said.length, v.text).toBe(v.text.split(' ').length); let last = 0;
      for (const [from, to] of v.said) { expect(from).toBeGreaterThanOrEqual(last); expect(to).toBeGreaterThan(from); last = to; }
      expect(last).toBeLessThanOrEqual(v.secs + 0.12);
    }
  });
  it('are not loaded for a mission that has none', () => { expect(voicesOf('northbound')).toEqual([]); });
});

describe('lips that follow a recording', () => {
  it('move while a word is heard and rest in the pauses', () => {
    for (const v of VOICES) {
      const open = (t: number) => mouthAt(v.text, t, v.secs, v.said), most = (a: number, b: number) => Math.max(...Array.from({ length: 21 }, (_, i) => open(a + ((b - a) * i) / 20).jaw));
      for (const [from, to] of v.said) if (to - from > 0.3) expect(most(from, to), v.text).toBeGreaterThan(0.2);
      v.said.forEach(([from], i) => { const before = i ? v.said[i - 1][1] : 0; if (from - before > 0.38) expect(open((from + before) / 2).jaw, `${v.text} ${from}`).toBeLessThan(0.1); });
      expect(open(v.secs + 0.2).jaw).toBe(0);
    }
  });
});
