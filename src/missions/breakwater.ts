import type { Game } from '../core/Game';
import type { EnemyKind } from '../entities/Enemy';
import { BOATS, HALL, PATROL, POST, WHEEL } from '../maps/breakwaterShape';
import type { MissionDef, Objective, SpawnPoint } from './MissionRunner';
import { line } from './rounds';
import { LANDINGS, RUSH, RUSH_TOTAL } from './rush';

export type Crew = readonly (readonly [EnemyKind, x: number, z: number, yaw?: number])[];
const S = Math.PI, EAST = -Math.PI / 2;
/** Who waits where. They look south, towards the player. */
export const CREWS = {
  road: [['guard', 6, -46, S], ['guard', -1.6, -44, S], ['guard', 1.4, -56, S - 0.3], ['guard', -6.6, -58, S], ['guard', 6.6, -64, S], ['guard', -2, -66, S], ['guard', 1.8, -76, S], ['guard', -6.8, -80, S + 0.3], ['guard', 4, -86, S]],
  hall: [['guard', 8, -97.5, S], ['guard', -2.8, -101.5, S], ['guard', 10.4, -100.2, S], ['guard', -10.4, -112, S + 0.4], ['guard', 3, -118, S], ['guard', -5.4, -121.8, S], ['heavy', 1.4, -114.5, S]],
  walk: [['guard', 3.4, -143.5, S], ['guard', -2, -150, S], ['guard', 4.4, -157, S], ['guard', -1.8, -172, S], ['guard', 1, -178.5, S], ['drone', 0, -152, S], ['drone', 3, -165, S], ['drone', -3, -176, S]],
  boat: [['guard', 1.6, -200, S], ['guard', -9, -203, S], ['guard', 8.4, -210, S - 0.3], ['guard', 1, -212, S], ['guard', -9.4, -217.6, S]],
  gate: [['guard', -1.4, -269.5, S], ['guard', 5.6, -274, S], ['guard', -5, -283.6, S], ['guard', 1, -286, S], ['runner', 6, -287, S], ['runner', -2, -293, S], ['heavy', 0.4, -294.6, S]],
} as const satisfies Record<string, Crew>;
/** Where each step begins again. */
export const SPAWNS = {
  weapon: { x: 7.4, y: 0, z: 9, yaw: 0 }, road: { x: -4.4, y: 0, z: POST.door.z, yaw: EAST }, hall: { x: -3.6, y: 0, z: -86.2, yaw: 0 }, motors: { x: 0, y: 0, z: -109.4, yaw: 0 }, walk: { x: 5.6, y: 0, z: -124.6, yaw: 0.6 },
  boat: { x: 10.4, y: 0, z: -187.6, yaw: 0.5 }, yard: { x: PATROL.x, y: PATROL.y, z: -219.6, yaw: 0 }, last: { x: 9.8, y: 0, z: -253.5, yaw: 0.4 }, wheel: { x: 0, y: 0, z: -297.4, yaw: 0 },
} as const satisfies Record<string, SpawnPoint>;
/** Seconds the motors need before the gate moves, and when each door lets somebody in. */
const MOTORS = { all: 30, south: 4, north: 15 };

export function breakwater(): MissionDef<Game> {
  let clock = 0, started = false, warned = false, turns = 0, sent = false, out = 0, queues: EnemyKind[][] = [], next: number[] = [];
  const radio = (...lines: string[]) => lines.map((text) => ({ who: 'CONDUCTOR', text })), para = (...lines: string[]) => lines.map((text) => ({ who: 'PARACETAMOL', text }));
  const crew = (g: Game, name: keyof typeof CREWS) => g.once(name, () => { for (const [kind, x, z, yaw] of CREWS[name] as Crew) g.spawn(kind, x, z, { yaw, group: name }); });
  const send = (g: Game, group: string, list: Crew) => { for (const [kind, x, z] of list) g.spawn(kind, x, z, { alert: true, group }); };
  const land = (g: Game, i: number, kinds: EnemyKind[], group: string) => kinds.forEach((kind, n) => { const a = g.sea.aboard(i, n + 3), e = g.spawn(kind, a.x, a.z, { yaw: a.yaw, alert: true, group }), q = BOATS[i]; if (kind === 'drone') { e.pos.y = 1.4; e.lead = { x: q.x - q.out * 4, z: q.z }; } });
  /** Somebody who stays behind a wall somewhere must not hold up a step: the last few are pointed out. */
  const stray = (g: Game, group: string) => { const left = g.enemies.filter((e) => !e.dead && e.group === group); if (!left.length || left.length > 3) return null; const p = g.player.pos, { pos } = left.sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]; return { x: pos.x, y: pos.y + 1.2, z: pos.z }; };
  const running = (g: Game) => { g.sea.panels.motors.finish(); g.sea.running = true; g.sea.door('north', true); g.sea.gates[0].sink = 1; };
  const docked = (g: Game) => { BOATS.forEach((_, i) => { if (g.sea.boats[i].state !== 'docked') g.sea.boat(i, 'comes', true); }); g.sea.bar.set(true, g.map.nav); };
  const turn = (g: Game): void => g.interact({
    at: g.sea.rim, spot: g.sea.rim, radius: 2.1, text: 'Turn the wheel', hold: 1.7, done: () => {
      g.sea.turned = ++turns; g.play('fuse'); clock = 0;
      if (turns === 1) { g.say(...radio('One. It has not been turned in thirty years.')); land(g, 2, ['runner', 'runner'], 'wheel'); turn(g); }
      if (turns === 2) { g.say(...radio('Two. They are coming back for you.')); land(g, 2, ['guard', 'guard', 'guard', 'runner'], 'wheel'); turn(g); }
      if (turns === 3) { g.sea.tide.set('off'); g.sea.surge = 1.6; g.say(...radio('That is it. Hold on to something.')); }
    },
  });

  return {
    id: 'breakwater', title: 'Breakwater', map: 'breakwater',
    brief: 'A typhoon is in the bay, and Orison has opened the flood gates. District 9 will drown by morning. The line home runs over the barrier.',
    kit: { weapon: 'pistol', stims: 2, ammo: { pistol: { mag: 12, reserve: 0 } } },
    objectives: ([
      {
        id: 'weapon', text: 'Find a weapon in the guard post', spawn: SPAWNS.weapon, marker: () => ({ x: POST.rack[0], y: 1.3, z: POST.rack[1] }),
        enter: (g) => {
          g.sea.tide.set('off'); g.once('rifle', () => { g.drop('undertow', POST.rack[0] + 0.55, POST.rack[1], 0.85); g.drop('stim', -4.2, -14.4); });
          g.say(...radio('End of the line. There is water over the rails.', 'The last wave took your bag. All you have is the pistol.', 'Orison has opened the flood gates. Both of them.'), ...para('District 9 is lower than the bay. Do the sum.'));
        },
        done: (g) => !!g.player.ammo.undertow,
      },
      {
        id: 'road', text: 'Get to the machine hall', spawn: SPAWNS.road, marker: () => ({ x: 0, y: 2, z: HALL.z1 }),
        enter: (g) => { crew(g, 'road'); clock = 0; warned = false; g.sea.tide.set('steady'); g.sea.tide.call(); g.say(...radio('Siren. Stay inside until it has passed.', 'After that: when you hear it, get behind a wall.')); },
        update: (g, dt) => { clock += dt; if (!warned && clock > 12) { warned = true; g.say(...radio('It takes them too, if they are slow.', 'The first gate has its motors in the hall. Go.')); } },
        done: (g) => g.near(0, HALL.z1 + 1, 5.5),
      },
      {
        id: 'hall', text: 'Clear the machine hall', spawn: SPAWNS.hall, marker: (g) => stray(g, 'hall'),
        enter: (g) => { crew(g, 'hall'); g.sea.tide.set('steady'); g.say(...radio('Dry in there. Not empty.')); },
        update: (g) => { g.detail = `${g.alive('hall')} left`; }, done: (g) => g.alive('hall') === 0,
      },
      {
        id: 'motors', text: 'Start the gate motors', spawn: SPAWNS.motors, marker: (g) => (started ? (clock > MOTORS.all ? stray(g, 'motors') : null) : { x: HALL.desk[0], y: 1.3, z: HALL.desk[1] }),
        enter: (g) => {
          clock = 0; started = false; g.drop('stim', -9.6, -106); g.drop('ammo', 9.8, -113);
          g.interact({ at: g.sea.panels.motors.spot, panel: g.sea.panels.motors, radius: 1.9, text: 'Start the motors', hold: 1.4, done: () => { started = true; g.play('breaker'); g.sea.running = true; g.say(...radio('Turning. They need half a minute to warm up.', 'They will have heard that on the road.')); } });
        },
        update: (g, dt) => {
          if (!started) return; clock += dt;
          if (clock > MOTORS.south) g.once('south', () => send(g, 'motors', [['guard', -1.2, -88.5], ['guard', 1.4, -87.6], ['runner', 0, -85.4], ['guard', 2.6, -84.6], ['runner', -2, -84]]));
          if (clock > MOTORS.north) g.once('north', () => { g.sea.door('north', true); send(g, 'motors', [['guard', 0.6, -131.6], ['guard', 2.6, -133], ['runner', -0.4, -136], ['guard', 1.2, -137.4]]); g.say(...radio('The north door as well.')); });
          g.detail = clock < MOTORS.all ? `${Math.ceil(MOTORS.all - clock)} s` : `${g.alive('motors')} left`;
        },
        done: (g) => started && clock > MOTORS.all && g.alive('motors') === 0, leave: (g) => { g.interact(null); running(g); },
      },
      {
        id: 'walk', text: 'Cross the low walkway', spawn: SPAWNS.walk, marker: () => ({ x: 0, y: 1.6, z: -187 }),
        enter: (g) => { crew(g, 'walk'); g.sea.tide.set('quick'); g.say(...radio('The gate is coming down on your left. Slowly.', 'Until it is shut, the waves come right over. Go from pillar to pillar.')); },
        update: (g) => { const { now } = g.sea.gates[0]; g.detail = now < 1 ? `Gate ${Math.round(now * 100)}% shut` : 'Gate shut'; },
        done: (g) => g.player.pos.z < -183.5, leave: (g) => { g.sea.gates[0].sink = 1; },
      },
      {
        id: 'boat', text: 'Get to the patrol boat', spawn: SPAWNS.boat, marker: () => ({ x: PATROL.x, y: PATROL.y + 1, z: -220.6 }),
        enter: (g) => { crew(g, 'boat'); g.sea.tide.set('steady'); g.once('gun', () => { g.drop('monsoon', PATROL.x, -220.8, PATROL.y); }); g.say(...para('That boat belonged to the coast guard. The sea put it there.', 'Its gun still works. Take it. You will want it.')); },
        done: (g) => !!g.player.ammo.monsoon, leave: (g) => { g.sea.shut(0, 1); },
      },
      {
        id: 'yard', text: 'Hold the yard', spawn: SPAWNS.yard, marker: (g) => (out >= RUSH_TOTAL ? stray(g, 'yard') : null),
        enter: (g) => {
          clock = 0; out = 0; queues = LANDINGS.map((q) => line(q)); next = LANDINGS.map(() => 0); g.sea.tide.set('steady'); g.arm('monsoon', 300); g.player.stims = Math.max(g.player.stims, 2); g.play('horn');
          for (const [x, z] of [[-5.2, -230], [7.6, -219], [-9.4, -235.4]]) g.drop('stim', x, z, x === -5.2 ? PATROL.y : 0); g.drop('ammo', 1.8, -221); g.drop('ammo', -8, -226.6);
          g.say(...radio('Boats on the bay side. Three of them.', 'All they have left is on those boats.'));
        },
        update: (g, dt) => {
          const m = g.sea; clock += dt; const alive = g.alive('yard');
          LANDINGS.forEach((q, i) => {
            if (clock > q.at && m.boats[q.boat].state === 'away') m.boat(q.boat, 'comes'); if (m.boats[q.boat].state !== 'docked' || !queues[i].length) return;
            if (!next[i]) next[i] = clock + 0.9; if (clock < next[i] || g.alive('yard') + RUSH.group > RUSH.most) return;
            // Not out of the ramp the player is standing on, while there is another
            const at = [q.boat, ...m.boats.map((_, k) => k)].find((k) => m.boats[k].state === 'docked' && !g.near(BOATS[k].x, BOATS[k].z, 7)) ?? q.boat; next[i] = clock + RUSH.every; const go = queues[i].splice(0, RUSH.group); out += go.length; land(g, at, go, 'yard');
          });
          if (out > 17) g.once('second', () => g.say(...radio('One on the sea side. Behind you.'))); if (out > 37) g.once('third', () => g.say(...radio('That is the last boat.')));
          g.detail = `${RUSH_TOTAL - out + alive} left`;
        },
        done: (g) => out >= RUSH_TOTAL && g.alive('yard') === 0, leave: docked,
      },
      {
        id: 'last', text: 'Get to the last gate', spawn: SPAWNS.last, marker: (g) => stray(g, 'gate') ?? { x: WHEEL.x, y: 1.6, z: WHEEL.z },
        enter: (g) => { crew(g, 'gate'); g.sea.tide.set('steady'); g.drop('ammo', 9.6, -253); g.say(...radio('Quiet. One gate left.', 'No power on that side. There is a wheel.')); },
        update: (g) => { g.detail = `${g.alive('gate')} left`; }, done: (g) => g.alive('gate') === 0 && g.player.pos.z < -284,
      },
      {
        id: 'wheel', text: 'Close the gate by hand', spawn: SPAWNS.wheel, marker: () => (turns < 3 ? { x: WHEEL.x, y: 1.5, z: WHEEL.z } : null),
        enter: (g) => { turns = 0; sent = false; clock = 0; g.sea.turned = 0; g.sea.surge = 1; g.sea.tide.set('steady'); g.player.stims = Math.max(g.player.stims, 1); turn(g); },
        update: (g, dt) => {
          clock += dt; g.detail = turns < 3 ? `Turn ${turns + 1} of 3` : 'It is falling';
          if (turns === 3 && !sent && g.sea.tide.phase === 'calm') { sent = true; g.sea.tide.call(); g.sea.gates[1].sink = 1; g.play('horn'); } // The biggest wave and the gate race each other: the gate wins by a hand
        },
        done: (g) => sent && g.sea.gates[1].now === 1 && g.sea.tide.phase === 'calm', leave: (g) => { g.interact(null); g.sea.tide.set('off'); g.sea.surge = 1; g.sea.turned = 3; g.sea.gates[1].sink = 1; },
      },
      {
        id: 'lights', text: 'Look at the lights', spawn: { ...SPAWNS.wheel, yaw: EAST }, marker: () => ({ x: 9, y: 1.6, z: -293 }),
        enter: (g) => { clock = 0; g.sea.shut(1, 1); g.sea.tide.set('off'); for (const e of g.enemies) if (!e.dead) e.gone = true; g.say(...radio('It holds.'), ...para('Every window in District 9 is still lit.', 'Nobody there will ever know why.', 'Come home, courier.')); },
        update: (_, dt) => { clock += dt; }, done: (g) => clock > 9 && !g.talking,
      },
    ] satisfies Objective<Game>[]),
  };
}
