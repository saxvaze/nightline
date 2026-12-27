import { ShaderChunk } from 'three';
import { expect, it } from 'vitest';
import { inReach, lean } from '../src/core/lampReach';

// Fails when a new version of three.js words its light shader differently: the game would still look right, but run far slower.
it('fits the light shader of the installed three.js', () => {
  const was = ShaderChunk.lights_fragment_begin, now = inReach(was)!;
  expect(now).not.toBeNull();
  expect(now.match(/directLight\.visible && dot/g)!.length).toBe(was.match(/RE_Direct\( directLight/g)!.length);
});

it('leaves a shader it does not know alone', () => { expect(inReach('something else')).toBeNull(); });

// Fails when three.js reads its light grid differently. The grid would still work, at more than twice the cost.
it('fits the light grid of the installed three.js', () => { expect(lean(ShaderChunk.lightprobes_pars_fragment)).not.toBeNull(); expect(lean('something else')).toBeNull(); });
