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

/** `ratio` is the least and the most sharpness, `pixels` the most points the picture may have. */
export interface Fine { ratio: [number, number]; pixels: number }
/** Phones and tablets. Their screens are small and very dense, so the number of points decides and not the ratio. */
export const FINE: Record<Quality, Fine> = {
  low: { ratio: [1, 2], pixels: 0.8e6 },
  medium: { ratio: [1, 3], pixels: 1.65e6 },
  high: { ratio: [1, 3], pixels: 2.6e6 },
};
/** Sharpness of a phone at each level of `Pace`, as a share of what its quality asks for. The last ones are for phones that would be too slow otherwise. */
export const PHONE_SHARP = [1, 0.9, 0.8, 0.7, 0.56, 0.42];
/** The most points the canvas of a phone or tablet gets. */
const CANVAS = 4e6;

/**
 * How many points are drawn and how many are shown, for each point of the page. On a phone the last step always fills the
 * real screen and sharpens on the way (`CRISP` in `View.ts`): left to the browser, a smaller picture is only stretched, and looks blurred.
 */
export function fineness(w: number, h: number, density: number, { ratio: [least, most], pixels }: Fine, share: number, phone: boolean): { draw: number; show: number } {
  const draw = Math.min(Math.max(density, least), most, Math.sqrt(pixels / (w * h))) * share;
  return { draw, show: phone ? Math.max(draw, Math.min(density, Math.sqrt(CANVAS / (w * h)))) : draw };
}
