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

/** The brightest anything may mirror. White is 1. */
export const MIRROR_MOST = 2.5;
const MIRRORED = 'return envMapColor.rgb * envMapIntensity;';
/**
 * Every surface mirrors the one picture taken of a place, wherever it stands, and seen from the side it mirrors all of it.
 * A shop front then showed the neon of the street 14 times brighter than white where nothing bright stood. Null as above.
 */
export function dimmed(chunk: string): string | null {
  if (!chunk.includes(MIRRORED)) return null;
  return chunk.replace(MIRRORED, `vec3 mirrored = envMapColor.rgb * envMapIntensity; return mirrored / length( vec2( 1.0, max( mirrored.r, max( mirrored.g, mirrored.b ) ) / ${MIRROR_MOST.toFixed(2)} ) );`);
}

/** The most light all lamps together may throw on a surface. 1 shows its own colour in full. */
export const LIT_MOST = 1.3;
/**
 * A lamp or a flash next to a pale wall or snow lit it many times brighter than white, and half the screen was empty.
 * Up to about two thirds of the limit nothing changes. Above it the light is held back and not the finished colour, so the
 * grain and the seams of the surface stay visible.
 */
const HELD = `
{
  float litBy = max( reflectedLight.directDiffuse.r, max( reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b ) ) / max( 0.02, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) ) / ${LIT_MOST.toFixed(2)};
  reflectedLight.directDiffuse *= pow( 1.0 + litBy * litBy * litBy * litBy, -0.25 );
}
`;

/**
 * Four changes to the light shaders of three.js. It works out the whole shine of every lamp for every pixel, also where
 * the lamp does not reach or is behind the surface, and then multiplies it by nothing. With ten lamps about, two or three
 * reach any one place. The picture stays the same; what would be black is only not worked out. And its grid of light is
 * read in our own, shorter way. The other two are limits: on what surfaces mirror, and on how brightly lamps light them. Runs once, before the first shader is made.
 */
export function ourLight() {
  const now = inReach(ShaderChunk.lights_fragment_begin), grid = lean(ShaderChunk.lightprobes_pars_fragment), mirror = dimmed(ShaderChunk.envmap_physical_pars_fragment);
  if (!ShaderChunk.lights_fragment_end.includes('litBy')) ShaderChunk.lights_fragment_end += HELD;
  if (mirror) ShaderChunk.envmap_physical_pars_fragment = mirror;
  if (now) ShaderChunk.lights_fragment_begin = now;
  if (grid) { ShaderChunk.lightprobes_pars_fragment = grid; FIELD.fits = true; }
}
