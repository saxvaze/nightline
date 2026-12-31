import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sound } from '../src/core/Audio';

/** Starts the sound as far as the sound card, and says what the phone had been told by then. */
function started(nav: object) {
  let told: string | undefined, opened = 0;
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('AudioContext', class { constructor() { opened++; told = (nav as { audioSession?: { type: string } }).audioSession?.type; throw new Error('no sound card here'); } });
  expect(() => new Sound().unlock()).toThrow('no sound card here');
  return { told, opened };
}

describe('an iPhone in silent mode', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is told that the sound matters before there is any', () => { expect(started({ audioSession: { type: 'auto' } }).told).toBe('playback'); });
  it('changes nothing where the browser has no such thing', () => { expect(started({}).opened).toBe(1); });
  it('still opens the sound if the phone refuses', () => { expect(started({ audioSession: { get type() { return 'auto'; }, set type(_) { throw new Error('refused'); } } }).opened).toBe(1); });
});
