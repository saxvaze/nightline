import type { Quality } from './Save';

/** From the plainest picture to the finest. */
const STEPS: Quality[] = ['low', 'medium', 'high'];
export const lower = (q: Quality): Quality => STEPS[Math.max(0, STEPS.indexOf(q) - 1)];
export const plainer = (a: Quality, b: Quality): Quality => STEPS[Math.min(STEPS.indexOf(a), STEPS.indexOf(b))];

/**
 * A first guess at what a computer can draw, from the name of its graphics card. It only has to be roughly right: if frames
 * still come late, the next mission starts one step lower (`App.tune`). A name nobody knows gets the full picture.
 */
export function guess(card: string): Quality {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) return 'low'; // No card at all: the processor draws
  if (/intel/i.test(card) && !/\barc\b/i.test(card)) return /\b(gma|hd graphics( [2-5]\d{2,3})?)\b/i.test(card) && !/uhd|or similar/i.test(card) ? 'low' : 'medium';
  if (/geforce (mx|gt |[789]\d0m|[67]\d\d\b)|quadro (k|m)\d|radeon (hd|r[2-7]\b)/i.test(card)) return 'medium';
  if (/radeon.*(vega \d\b|graphics)|\bmali\b|adreno|powervr|videocore/i.test(card) && !/radeon (rx|pro)/i.test(card)) return 'medium';
  return 'high';
}
