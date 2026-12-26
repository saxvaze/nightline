export type Surface = 'snow' | 'bridge' | 'tunnel';

/** Metres per second. The train never moves; the mountains do. */
export const TRAIN_SPEED = 44;

/** The train itself: length of a carriage, and from one carriage to the next. The front of the first one is towards -z. */
export const CAR_LENGTH = 22, CAR_STEP = 23.6;
export const carZ = (i: number) => -i * CAR_STEP - CAR_LENGTH / 2;

/** Top of the sleepers. The floor of the carriages is y 0. */
export const RAIL_Y = -1.55;

/** Every length is a multiple of this, so scenery chunks never straddle two surfaces. */
export const CHUNK = 80;

const ROUTE: { surface: Surface; length: number }[] = [
  { surface: 'snow', length: 800 },
  { surface: 'bridge', length: 640 },
  { surface: 'snow', length: 480 },
  { surface: 'tunnel', length: 720 },
  { surface: 'snow', length: 640 },
  { surface: 'bridge', length: 480 },
  { surface: 'tunnel', length: 560 },
];
export const ROUTE_LENGTH = ROUTE.reduce((a, r) => a + r.length, 0);

export interface Section { surface: Surface; into: number; remaining: number; next: Surface }

const wrap = (s: number) => ((s % ROUTE_LENGTH) + ROUTE_LENGTH) % ROUTE_LENGTH;

export function sectionAt(s: number): Section {
  let into = wrap(s);
  for (let i = 0; i < ROUTE.length; i++) {
    const { surface, length } = ROUTE[i];
    if (into < length) return { surface, into, remaining: length - into, next: ROUTE[(i + 1) % ROUTE.length].surface };
    into -= length;
  }
  throw new Error('unreachable');
}

function factor(s: number, surface: Surface, blend: number): number {
  const a = sectionAt(s);
  if (a.surface !== surface) return 0;
  return Math.min(1, a.into / blend, a.remaining / blend);
}

/** 0 on solid ground, 1 over the gorge. */
export const bridgeFactor = (s: number) => factor(s, 'bridge', 45);
/** 0 in the open, 1 inside the mountain. The mouth is abrupt on purpose. */
export const tunnelFactor = (s: number) => factor(s, 'tunnel', 6);
