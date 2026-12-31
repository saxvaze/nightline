import type { Game } from '../core/Game';
import { breakwater } from './breakwater';
import { deadDrop } from './deadDrop';
import { longshot } from './longshot';
import type { MissionDef } from './MissionRunner';
import { northbound } from './northbound';
import { provingGround } from './provingGround';
import { skyline } from './skyline';
import { treeline } from './treeline';
import { whiteout } from './whiteout';

/** Story order. Each entry is a function so every run starts with clean mission state. */
export const MISSIONS: Record<string, () => MissionDef<Game>> = { 'dead-drop': deadDrop, skyline, northbound, whiteout, treeline, longshot, 'proving-ground': provingGround, breakwater };
export const MISSION_LIST = Object.values(MISSIONS).map((f) => f());
