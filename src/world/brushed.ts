/**
 * Brushed steel and aluminium carry fine scratches, all one way. A lamp mirrored in them is smeared across the scratches and
 * stays narrow along them, so the shine on a gun is a band that moves as it turns, not a round spot. The scratches run along
 * the length of a part, its z axis, as the brushing in `sculpt.ts` is drawn. Both functions change the light shader of
 * three.js for the one material of all models, and return null if this version of it is written differently.
 */

/** How strong it is: 1 as drawn, 0 off. Shared by every model, for comparing. */
export const BRUSH = { value: 1 };
/** Only what is held in the hand: further off nobody sees the scratches. In metres from the eye. */
const NEAR = [1.1, 1.8];
const WIDE = 0.15;

/** How far light spreads across the scratches, from how far it spreads along them (roughness squared). */
export const across = (along: number, k: number) => along + (1 - along) * WIDE * k;
/** The shape of the highlight, by the direction between eye and lamp: [across, along, straight up]. Its light always adds up to the same. */
export const lobe = (x: number, y: number, h: readonly [number, number, number]) => { const a2 = x * y, v = [y * h[0], x * h[1], a2 * h[2]], w = a2 / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2); return (a2 * w * w) / Math.PI; };

/** `brushK` is how much of it there is on this pixel, `brushT` the way across the scratches. */
export const BRUSHED = 'uniform float uBrush; float brushK = 0.0; vec3 brushT = vec3(1.0, 0.0, 0.0), brushB = vec3(0.0, 0.0, 1.0);';
/** Finds the scratches: the way along the surface in which the z of the model grows fastest. An end that faces along z has none. Needs what the bumps worked out. */
export const FIND_BRUSH = `
  brushK = uBrush * (steel + alu) * (1.0 - bead) * (1.0 - smoothstep(${NEAR[0].toFixed(1)}, ${NEAR[1].toFixed(1)}, far));
  if (brushK > 0.0) {
    vec3 along = (dFdx(vObj.z) * r1 + dFdy(vObj.z) * r2) * sign(det) / max(abs(det), 1e-12); along -= normal * dot(along, normal);
    float l = length(along); brushK *= smoothstep(0.3, 0.8, l); brushB = along / max(l, 1e-4); brushT = cross(brushB, normal);
    // Single scratches catch the light a little before or after their neighbours: fine lines inside the band.
    // Where they get thinner than two pixels they would flicker, so there they go
    float line = mNoise(vObj * vec3(430.0, 430.0, 11.0)) - 0.5; line *= 1.0 - smoothstep(0.4, 0.8, length(fwidth(vObj.xy)) * 430.0); normal = normalize(normal + brushT * line * 0.34 * brushK);
  }`;

const SHAPE = 'float D = D_GGX( alpha, dotNH );', OF = 'vec3 BRDF_GGX( const in vec3 lightDir';
export function stretched(chunk: string): string | null {
  const from = chunk.indexOf(OF), at = chunk.indexOf(SHAPE, from); if (from < 0 || at < 0) return null;
  return `${chunk.slice(0, at)}${SHAPE}
    if (brushK > 0.0) {
      float wide = alpha + (1.0 - alpha) * ${WIDE.toFixed(2)} * brushK, a2 = wide * alpha; vec3 v = vec3(alpha * dot(brushT, halfDir), wide * dot(brushB, halfDir), a2 * dotNH);
      float w = a2 / max(dot(v, v), 1e-9); D = RECIPROCAL_PI * a2 * w * w; V = V_GGX_SmithCorrelated(sqrt(a2), dotNL, dotNV);
    }${chunk.slice(at + SHAPE.length)}`;
}

const MIRROR = 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
/** The same for what the metal mirrors of the place: the surface is tilted a little towards the eye, across the scratches. */
export function bent(chunk: string): string | null {
  if (!chunk.includes(MIRROR)) return null;
  return chunk.replace(MIRROR, `vec3 brushN = geometryNormal;
    if (brushK > 0.0) { vec3 q = cross(cross(brushB, geometryViewDir), brushB); float keep = 1.0 - 0.22 * brushK * (1.0 - material.roughness); keep *= keep; brushN = normalize(mix(q / max(length(q), 1e-4), geometryNormal, keep * keep)); }
    vec3 iblRadiance = getIBLRadiance( geometryViewDir, brushN, material.roughness );`);
}
