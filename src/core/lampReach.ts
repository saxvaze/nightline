import { ShaderChunk } from 'three';
import { FIELD, LEAN_PROBES } from '../world/LampField';

const FULL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** The light shader of three.js, or null if this version of it is written differently. */
export function inReach(chunk: string): string | null {
  const now = chunk.replaceAll(FULL, `if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 ) { ${FULL} }`);
  return now === chunk ? null : now;
}

/** Reads the grid of lamp light (`LampField`) as it is stored, or null as above. */
export function lean(chunk: string): string | null {
  const from = chunk.indexOf('vec3 getLightProbeGridIrradiance('), end = chunk.indexOf('return max( result', from), close = chunk.indexOf('}', end);
  return from < 0 || end < 0 || close < 0 ? null : chunk.slice(0, from) + LEAN_PROBES + chunk.slice(close + 1);
}



/**
 * Two changes to the light shaders of three.js. It works out the whole shine of every lamp for every pixel, also where
 * the lamp does not reach or is behind the surface, and then multiplies it by nothing. With ten lamps about, two or three
 * reach any one place. The picture stays the same; what would be black is only not worked out. And its grid of light is
 * read in our own, shorter way. Runs once, before the first shader is made.
 */
export function ourLight() {
  const now = inReach(ShaderChunk.lights_fragment_begin), grid = lean(ShaderChunk.lightprobes_pars_fragment);
  if (now) ShaderChunk.lights_fragment_begin = now;
  if (grid) { ShaderChunk.lightprobes_pars_fragment = grid; FIELD.fits = true; }
}
