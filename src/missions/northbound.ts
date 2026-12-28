import * as THREE from 'three';
import type { Game } from '../core/Game';
import { carZ } from '../maps/train';
import type { EnemyKind } from '../entities/Enemy';
import type { MissionDef } from './MissionRunner';

type Crew = [EnemyKind, number, number][];
/** Who waits in each carriage: kind, x, and metres from the carriage centre (+ is the rear). */
const CREWS: Record<string, { car: number; crew: Crew }> = {
  coach: { car: 1, crew: [['guard', 0.2, 1], ['guard', -0.2, -6], ['guard', 0.3, -9]] },
  dining: { car: 2, crew: [['guard', -0.3, 2.4], ['guard', 0.2, -5.6], ['guard', -0.5, -8.8], ['guard', 1.6, -7.4]] },
  cargo: { car: 3, crew: [['guard', 0.2, 3], ['guard', 0, -3], ['heavy', 0, -8.6]] },
  flatcar: { car: 4, crew: [['guard', 0.4, -4], ['guard', 0.2, -9.6], ['drone', -1.2, 1], ['drone', 1.6, -6]] },
  engine: { car: 5, crew: [['guard', 0.4, 2], ['guard', -0.4, -2], ['heavy', 0, -6.4]] },
};

export function northbound(): MissionDef<Game> {
  let started = false, clock = 0;
  const HOLD = 42;
  const crew = (g: Game, name: string) => g.once(name, () => { const { car, crew: list } = CREWS[name]; for (const [kind, x, dz] of list) g.spawn(kind, x, carZ(car) + dz, { yaw: Math.PI, group: name }); });
  const rear = (car: number) => ({ x: 0, y: 0, z: carZ(car) + 9.8, yaw: 0 });
  const doorMark = (i: number) => (g: Game) => (g.train.doors[i].locked ? null : { x: 0, y: 1.6, z: g.train.doors[i].z - 2.4 });
  const cab = (g: Game) => ({ x: 0, y: 1.5, z: g.train.console.z - 0.7 });

  return {
    id: 'northbound', title: 'Northbound', map: 'train',
    brief: 'The Nightline should be empty. It is not, and it is not slowing down.', next: 'whiteout',
    kit: { weapon: 'smg', ammo: { pistol: { mag: 12, reserve: 0 }, smg: { mag: 32, reserve: 96 } } },
    objectives: [
      {
        id: 'board', text: 'Move up the train', spawn: { x: 0, y: 0, z: -2.2, yaw: 0 }, marker: doorMark(0),
        enter: (g) => {
          crew(g, 'coach');
          g.say({ who: 'CONDUCTOR', text: 'To anyone who can hear me: Orison boarded at the last stop. They have the engine.' }, { who: 'CONDUCTOR', text: 'The line is rough tonight. When the board says bridge or tunnel, crouch and hold on.' });
          g.train.doors[0].unlock();
        },
        done: (g) => g.player.pos.z < carZ(1) + 10.6,
        leave: (g) => g.train.doors[0].unlock(),
      },
      {
        id: 'coach', text: 'Clear the coach', spawn: rear(1),
        enter: (g) => { crew(g, 'coach'); crew(g, 'dining'); },
        done: (g) => g.alive('coach') === 0, leave: (g) => g.train.doors[1].unlock(),
      },
      {
        id: 'dining', text: 'Clear the dining car', spawn: { x: 0, y: 0, z: carZ(1) - 8, yaw: 0 }, marker: (g) => (g.player.pos.z > carZ(2) + 11 ? doorMark(1)(g) : null),
        enter: (g) => { crew(g, 'dining'); g.drop('stim', -0.6, carZ(1) - 9.6); },
        done: (g) => g.alive('dining') === 0, leave: (g) => { g.train.doors[2].unlock(); if (!g.player.ammo.smg) g.player.give('smg', 96); },
      },
      {
        id: 'cargo', text: 'Get through the cargo car', spawn: { x: 0, y: 0, z: carZ(2) - 8.4, yaw: 0 }, marker: (g) => (g.player.pos.z > carZ(3) + 11 ? doorMark(2)(g) : null),
        enter: (g) => { crew(g, 'cargo'); g.once('shotgun', () => { g.drop('shotgun', 0.2, carZ(3) + 9.4); g.drop('ammo', -0.4, carZ(2) - 9.4); }); g.say({ who: 'CONDUCTOR', text: 'Heavy armour in cargo. There is a Bulwark by the door. Use it up close.' }); },
        done: (g) => g.alive('cargo') === 0, leave: (g) => { g.train.doors[3].unlock(); if (!g.player.ammo.shotgun) g.player.give('shotgun', 18); },
      },
      {
        id: 'flatcar', text: 'Cross the open flatcar', spawn: { x: 0, y: 0, z: carZ(3) - 8.8, yaw: 0 }, marker: (g) => (g.player.pos.z > carZ(4) + 11 ? doorMark(3)(g) : null),
        // Cargo has no windows, so the line can be moved unseen: the big bridge starts as you step outside.
        enter: (g) => { g.train.distance = 560 + g.player.pos.z; crew(g, 'flatcar'); g.drop('stim', 0.4, carZ(3) - 9.6); g.say({ who: 'CONDUCTOR', text: 'Outside next. The Kurobe bridge is coming up. Mind the wind!' }); },
        done: (g) => g.alive('flatcar') === 0, leave: (g) => g.train.doors[4].unlock(),
      },
      {
        id: 'engine', text: 'Take the engine', spawn: { x: 0, y: 0, z: carZ(4) - 9.4, yaw: 0 }, marker: (g) => (g.player.pos.z > carZ(5) + 11 ? doorMark(4)(g) : null),
        enter: (g) => { crew(g, 'engine'); g.drop('ammo', 0, carZ(4) - 10); },
        done: (g) => g.alive('engine') === 0,
      },
      {
        id: 'override', text: 'Override the controls', spawn: { x: 0, y: 0, z: carZ(5) - 4, yaw: 0 }, marker: cab,
        enter: (g) => { g.interact({ at: g.train.console.clone().add(new THREE.Vector3(0, 0, 0.3)), spot: g.train.console.clone().add(new THREE.Vector3(0, 1.2, -0.76)), radius: 1.9, text: 'Override', hold: 2, done: () => { started = true; } }); },
        done: () => started,
      },
      {
        id: 'hold', text: 'Hold the cab', spawn: { x: 0, y: 0, z: carZ(5) - 7, yaw: Math.PI }, marker: () => null,
        enter: (g) => { clock = 0; g.play('horn'); g.drop('ammo', 1.2, carZ(5) - 7.6); g.drop('stim', -1.2, carZ(5) - 7.6); g.say({ who: 'CONDUCTOR', text: 'Brakes are answering, but slowly. They are coming back over the flatcar!' }); },
        update: (g, dt) => {
          clock += dt; const o = { alert: true, group: 'last' }, z = carZ(4);
          if (clock > 2) g.once('last1', () => { g.spawn('guard', 0, z + 9, o); g.spawn('guard', 0.6, z + 4, o); g.spawn('guard', -0.4, z - 3, o); });
          if (clock > 18) g.once('last2', () => { g.spawn('heavy', 0, z + 8, o); g.spawn('guard', 0.4, z + 2, o); g.say({ who: 'CONDUCTOR', text: 'One more push. Almost there!' }); });
          g.detail = clock < HOLD ? `${Math.ceil(HOLD - clock)} s` : 'Finish them';
        },
        done: (g) => clock >= HOLD && g.alive('last') === 0,
        leave: (g) => { g.play('horn'); g.say({ who: 'CONDUCTOR', text: 'She is ours. Next stop, the north. Thank you, courier.' }); },
      },
    ],
  };
}
