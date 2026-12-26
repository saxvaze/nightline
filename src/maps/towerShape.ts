import type { EnemyKind } from '../entities/Enemy';

/**
 * The start of Skyline, apart from the drawing, so a test can check it: from where the player starts, nobody on
 * this floor may see them. They look round one side of the blocks first, and the fight begins when they choose.
 */
export const START = { x: 0, z: 43 };
/** Who waits on the floor: kind, x, z. */
export const TOWER_CREW: [EnemyKind, number, number][] = [
  ['guard', -7.5, 27], ['guard', 7.6, 21.4], ['guard', -5.8, 14.6], ['guard', 1, 11.4], ['guard', 8.8, 8.6], ['drone', 15, 16], ['drone', -15, 12],
];
/** Pallets of building blocks in front of the start: x, z, width, height, depth. The first has a layer missing. */
export const BLOCKS: [number, number, number, number, number][] = [[-1.49, 39.4, 1.42, 1.94, 1.1], [-0.05, 39.4, 1.42, 2.18, 1.1], [1.39, 39.4, 1.42, 2.18, 1.1]];
