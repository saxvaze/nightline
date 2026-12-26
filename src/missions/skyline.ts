import type { Game } from '../core/Game';
import type { EnemyKind } from '../entities/Enemy';
import { RIDE_SECS } from '../maps/bargeRide';
import { LIFT_SECS, PLACE, TRAIN_TOP, TRAIN_Z } from '../maps/skyline';
import type { MissionDef } from './MissionRunner';

type Crew = [EnemyKind, number, number][];
const S = Math.PI;
/** Who waits where: kind, x, z. */
const CREWS: Record<string, Crew> = {
  tower: [['guard', -7.5, 27], ['guard', 7.6, 21.4], ['guard', -5.8, 14.6], ['guard', 1, 11.4], ['guard', 8.8, 8.6], ['drone', 15, 24], ['drone', -15, 12]],
  // Two and two, out of earshot of each other, so a roof is a run of small fights and never a firing squad
  tanks: [['guard', 1.6, -20], ['guard', -2.8, -26.5]], tanksRear: [['guard', 5, -34], ['guard', -1, -39.4]],
  billboard: [['guard', 5.6, -76.2], ['guard', -5, -80.6]], billboardRear: [['guard', 4, -91]],
  garden: [['guard', -4.6, -133.4], ['guard', 4.4, -136.6]], gardenRear: [['guard', -3.6, -144.4], ['heavy', 1.6, -147.4]], gardenAir: [['drone', -15, -142], ['drone', 15, -146]],
  last: [['guard', -2.4, -284.4], ['guard', 1.6, -296]],
};
const BEHIND = Object.keys(CREWS).filter((n) => n !== 'tower' && n !== 'last');
const say = (g: Game, ...text: string[]) => g.say(...text.map((t) => ({ who: 'PARACETAMOL', text: t })));
const ahead = (z: number) => ({ x: 0, y: 1.5, z });

export function skyline(): MissionDef<Game> {
  let lift = 0, flight = 0;
  const crew = (g: Game, name: string) => g.once(name, () => { for (const [kind, x, z] of CREWS[name]) g.spawn(kind, x, z, { yaw: S, group: name }); });
  const loot = (g: Game) => g.once('loot', () => {
    for (const [kind, x, z] of [['ammo', 9.2, 38.4], ['stim', -9.6, 9.8], ['ammo', 8.6, -13.4], ['stim', -8.8, -36.4], ['ammo', 8.8, -84.8], ['stim', -5.2, -93.6], ['stim', 0, -115.6], ['ammo', 9.3, -143.6], ['stim', -9.2, -145.8]] as const) g.drop(kind, x, z);
  });
  const bargeLoot = (g: Game) => g.once('bargeLoot', () => { g.drop('ammo', 3.2, -182.6); g.drop('stim', -3.2, -186.2); g.drop('ammo', -1.4, -170.2); });
  const padLoot = (g: Game) => g.once('padLoot', () => { for (const [kind, x, z] of [['ammo', -14.4, -219.6], ['stim', 14.4, -232.2], ['ammo', 13.6, -221], ['stim', -13, -233.6], ['ammo', 0.6, -238.6]] as const) g.drop(kind, x, z); });
  const van = (g: Game, name: string, at: number, side: number, z: number, who: EnemyKind[]) => {
    if (flight > at - 2.6) g.once('van' + name, () => g.sky.dropOff(side, z));
    if (flight > at) g.once('crew' + name, () => who.forEach((kind, i) => g.spawn(kind, side * 3.3, z + (i - (who.length - 1) / 2) * 1.5, { alert: true, group: 'barge' })));
  };

  return {
    id: 'skyline', title: 'Skyline', map: 'skyline', next: 'northbound',
    brief: 'The streets are shut. The roofs are not.',
    kit: { weapon: 'smg', stims: 2, ammo: { pistol: { mag: 12, reserve: 0 }, smg: { mag: 32, reserve: 128 } } },
    objectives: [
      {
        id: 'tower', text: 'Get to the lift', spawn: { x: 0, y: 0, z: 43, yaw: 0 }, marker: () => ({ x: 0, y: 1.6, z: 1 }),
        enter: (g) => { crew(g, 'tower'); loot(g); say(g, 'Twelfth floor. The lift still works. I checked. Twice.'); },
        done: (g) => g.player.pos.z < 2.4 && Math.abs(g.player.pos.x) < 3.4,
      },
      {
        id: 'lift', text: 'Hold the lift', spawn: { x: 0, y: 0, z: 1.8, yaw: 0 },
        enter: (g) => { lift = 0; loot(g); g.play('ui'); },
        update: (g, dt) => {
          lift += dt; g.sky.ride(lift); if (g.sky.climbed > 8) g.clear('tower');
          const o = { alert: true, group: 'lift' };
          if (lift > 4) g.once('lift1', () => { say(g, 'Drones. They heard the lift.'); g.spawn('drone', -17, 8, o); g.spawn('drone', 17, 7, o); g.spawn('drone', 15, 1, o); });
          if (lift > 19) g.once('lift2', () => { for (const [x, z] of [[-18, 6], [18, 2], [-16, 0], [13, 10]]) g.spawn('drone', x, z, o); });
          g.detail = lift < LIFT_SECS ? `Floor ${12 + Math.round(g.sky.climbed / 4)}` : g.alive('lift') ? 'Clear the drones' : '';
        },
        done: (g) => lift >= LIFT_SECS && g.alive('lift') === 0,
        leave: (g) => { g.sky.ride(LIFT_SECS); g.clear('tower'); },
      },
      {
        id: 'tanks', text: 'Cross to the billboard', spawn: { x: 0, y: 0, z: 1.8, yaw: 0 }, marker: () => ahead(PLACE.tanks[1] + 1.9),
        enter: (g) => { loot(g); for (const n of ['tanks', 'tanksRear', 'billboard', 'billboardRear']) crew(g, n); },
        update: (g) => { if (g.player.pos.z < -27) g.once('padLine', () => say(g, 'Delivery drones use those pads. Run at it. Do not think about it.')); },
        done: (g) => g.player.pos.z < PLACE.billboard[0] + 0.4 && g.player.grounded && g.player.pos.y > -1,
      },
      {
        id: 'garden', text: 'Reach the barge', spawn: { x: 0, y: 0, z: -61, yaw: 0 }, marker: (g) => ahead((g.player.pos.z > -105 ? PLACE.billboard[1] : PLACE.garden[1]) + 1.9),
        enter: (g) => { loot(g); for (const n of ['billboard', 'billboardRear', 'garden', 'gardenRear']) crew(g, n); },
        update: (g) => { if (g.player.pos.z < -118 && g.alive('garden') === 0 && g.alive('gardenRear') < 2) crew(g, 'gardenAir'); if (g.player.pos.z < -112) g.once('bargeLine', () => say(g, 'Your ride is a rubbish barge. Do not breathe in.')); },
        done: (g) => g.player.pos.z < PLACE.barge[0] + 0.4 && g.player.grounded && g.player.pos.y > -1,
      },
      {
        id: 'barge', text: 'Hold the barge', spawn: { x: 0, y: 0, z: -172.6, yaw: 0 },
        enter: (g) => { flight = 0; bargeLoot(g); g.play('horn'); },
        update: (g, dt) => {
          flight += dt; g.sky.fly(flight);
          // Whoever stayed on the roofs slides away with them
          for (const e of g.enemies) if (e.group !== 'barge') { e.pos.x += g.sky.slip.x; e.pos.z += g.sky.slip.z; } if (flight > 5.5) for (const n of BEHIND) g.clear(n);
          van(g, 'a', 5, -1, -188.4, ['guard', 'guard']); van(g, 'b', 20, 1, -170, ['guard', 'guard']); van(g, 'c', 31, -1, -189, ['guard']); van(g, 'd', 38, 1, -188.6, ['heavy']); van(g, 'e', 46, -1, -169.4, ['guard', 'guard']);
          g.detail = flight < RIDE_SECS ? `${Math.ceil(RIDE_SECS - flight)} s` : 'Finish them';
        },
        done: (g) => flight >= RIDE_SECS && g.alive('barge') === 0,
        leave: (g) => { g.sky.fly(RIDE_SECS); for (const n of BEHIND) g.clear(n); },
      },
      {
        id: 'gunship', text: 'Bring down the gunship', spawn: { x: 0, y: 0, z: -186, yaw: 0 },
        marker: (g) => (g.player.pos.z > PLACE.pad[0] + 3 ? ahead(PLACE.barge[1] + 1.9) : null),
        enter: (g) => { bargeLoot(g); padLoot(g); },
        update: (g) => {
          if (g.player.pos.z < PLACE.pad[0] && g.player.grounded) g.once('ship', () => { g.summon(0, (PLACE.pad[0] + PLACE.pad[1]) / 2); say(g, 'That one is new. Shoot the engines, not the paint.'); });
          const s = g.ship; if (!s) { g.detail = ''; return; }
          if (s.mind.angry) g.once('angry', () => { for (const [x, z] of [[13.8, -217.4], [-13.8, -234.6], [-13, -235.6]]) g.spawn('guard', x, z, { alert: true, group: 'ship' }); g.drop('ammo', 2.8, -214.6); g.drop('stim', -3, -237.8); });
          const [a, b] = s.engines.map((e) => (e > 0 ? `${Math.ceil(e * 100)}%` : 'out')); g.detail = `Engines ${a} / ${b}`;
        },
        done: (g) => !!g.ship?.down,
        leave: (g) => g.sky.openLast(),
      },
      {
        id: 'train', text: 'Jump onto the train', spawn: { x: 0, y: 0, z: -239, yaw: 0 }, marker: (g) => (g.player.pos.z > PLACE.pad[1] - 6 ? ahead(PLACE.pad[1] + 1.9) : ahead(PLACE.last[1] + 1.9)),
        enter: (g) => { padLoot(g); crew(g, 'last'); g.once('lastLoot', () => { g.drop('ammo', 6.8, -270.4); g.drop('stim', -4.2, -276); }); say(g, 'That is your train. It will not stop, so do not wait for it.'); },
        update: (g) => { if (g.player.pos.z < -281) g.once('behind', () => { const o = { alert: true, group: 'last' }; g.spawn('guard', -4.2, -270.6, o); g.spawn('guard', -4.2, -273.6, o); }); },
        done: (g) => g.player.grounded && g.player.pos.z < TRAIN_Z + 3 && Math.abs(g.player.pos.y - TRAIN_TOP) < 0.5,
        leave: (g) => { g.sky.board(); g.play('horn'); },
      },
    ],
  };
}
