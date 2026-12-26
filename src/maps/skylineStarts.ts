import type { EnemyKind } from '../entities/Enemy';

/**
 * Where Skyline starts and restarts, and what hides those spots, apart from the drawing so a test can check it:
 * nobody may see a start. The player looks round a side first, and the fight begins when they choose.
 */
export const START = { x: 0, z: 43 };
/** Who waits on the floor: kind, x, z. */
export const TOWER_CREW: [EnemyKind, number, number][] = [
  ['guard', -7.5, 27], ['guard', 7.6, 21.4], ['guard', -5.8, 14.6], ['guard', 1, 11.4], ['guard', 8.8, 8.6], ['drone', 15, 16], ['drone', -15, 12],
];
/** Pallets of building blocks in front of the start: x, z, width, height, depth. The first has a layer missing. */
export const BLOCKS: [number, number, number, number, number][] = [[-1.49, 39.4, 1.42, 1.94, 1.1], [-0.05, 39.4, 1.42, 2.18, 1.1], [1.39, 39.4, 1.42, 2.18, 1.1]];

type Solid = [x: number, z: number, wide: number, high: number, deep: number];
/** Restart in the lift, beside the open gate. */
export const LIFT_START = { x: -3.15, z: -0.4, yaw: -0.5 };
export const LIFT_PLATE: Solid = [-2.9, -3.94, 2.2, 2.2, 0.12];
/** Restart on the billboard roof, beside the place where the big pad lands. */
export const ROOF_START = { x: -8.3, z: -60.3, yaw: -0.75 };
/** A stair house. */
export const ROOF_HOUSE: Solid = [-7.7, -63.6, 3.4, 2.9, 3];
export const TANKS_CREW: Record<'tanks' | 'tanksRear', [EnemyKind, number, number][]> = { tanks: [['guard', 1.6, -20], ['guard', -2.8, -26.5]], tanksRear: [['guard', 5, -34], ['guard', -1, -39.4]] };
export const BILLBOARD_CREW: Record<'billboard' | 'billboardRear', [EnemyKind, number, number][]> = { billboard: [['guard', 5.6, -76.2], ['guard', -5, -80.6]], billboardRear: [['guard', 4, -91]] };
