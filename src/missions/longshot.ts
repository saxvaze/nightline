import type { Game } from '../core/Game';
import type { EnemyKind } from '../entities/Enemy';
import { GANTRY, HIDES, PLATFORM, RELAY, TOWERS } from '../maps/cedarShape';
import type { MissionDef, Objective } from './MissionRunner';

const S = Math.PI; // Looking south, towards the ridge
/** Rounds of the guards in the yard: each walks from one corner to the next. */
const YARD: [number, number][][] = [[[20, -84.6], [25.5, -81.4], [30.6, -80.6]], [[33.6, -88], [26.4, -88.4]], [[36, -84.4], [36.6, -79], [32.4, -77]], [[24, -91], [20, -86.6]]];
/** On the way back they come in pairs, always close. */
const BACK: [number, number][][] = [[[-46.4, -82], [-49.4, -77.6]], [[-39.6, -45.4], [-34.6, -39]], [[-10.6, -9.4], [-8.4, -1.6]]];
const [ONE, TWO] = TOWERS, DOOR = { x: 3.2, y: PLATFORM.y + 1.2, z: 18.2 };

export function longshot(): MissionDef<Game> {
  /** `out`: the enemies of this step are there. They come out when the player reaches the next hide, so none can be shot from the one before. */
  let aboard = false, left = 0, out = false;
  const least = (g: Game, n: number) => { g.player.stims = Math.max(g.player.stims, n); }; // Who comes here with nothing would try again with nothing
  const para = (...lines: string[]) => lines.map((text) => ({ who: 'PARACETAMOL', text }));
  const post = (g: Game, group: string, kind: EnemyKind, x: number, z: number, yaw: number, y?: number) => g.spawn(kind, x, z, { yaw, group, y });
  /** Says something the first time a shot is heard down there, and the first time one is not. */
  const teach = (g: Game) => {
    if (g.unheard) g.once('covered', () => g.say(...para('Good. The thunder ate it. Nobody looked up.')));
    if (g.heard) g.once('loud', () => g.say(...para('They heard that one. Wait for the sky next time.')));
  };
  return {
    id: 'longshot', title: 'Longshot', map: 'cedar', next: 'proving-ground',
    brief: 'The line runs under a cliff where Orison listens to every train. Nobody gets close to it. You do not have to.',
    kit: { weapon: 'raijin', stims: 3, ammo: { pistol: { mag: 12, reserve: 0 }, raijin: { mag: 5, reserve: 40 } } },
    objectives: ([
      {
        id: 'trail', text: 'Climb to the fallen cedar', spawn: { x: 0.4, y: PLATFORM.y + 0.02, z: 15.4, yaw: 0.25 }, marker: () => ({ x: HIDES.cedar.x, y: HIDES.cedar.y + 1.4, z: HIDES.cedar.z + 1 }),
        enter: (g) => { g.arm('raijin', 40); g.say(...para('Courier. It is me. The train waits here until the line is clear.', 'There is a station on the cliff. It hears everything that rolls past.', 'So we make it deaf. Take the path up. I can see you from here.')); },
        done: (g) => g.near(HIDES.cedar.x, HIDES.cedar.z, 4.4),
      },
      {
        id: 'landing', text: 'Clear the yard in the valley', spawn: { x: -0.6, y: HIDES.cedar.y, z: -19.9, yaw: -0.42 }, marker: () => null,
        enter: (g) => {
          g.arm('raijin', 35);
          g.once('landing', () => YARD.forEach((round, i) => { const [x, z] = round[0], e = g.spawn('guard', x, z, { yaw: S - 0.5, group: 'landing' }); e.patrol([...round.slice(1), round[0]].map(([a, b]) => ({ x: a, z: b }))); if (i === 1) g.torch(e); }));
          g.drop('stim', -5.4, -20.6);
          g.say(...para('Down by the timber. Four of them. They have no idea.', 'See the lightning? Count to three. Thunder covers the shot.', 'Hold your breath and the glass goes still.'));
        },
        update: (g) => { teach(g); g.spare('raijin', -3.4, -16.4); g.detail = `${g.alive('landing')} left`; if (g.alive('landing') < 4) g.once('first', () => g.say(...para('One down. Do not admire it. Work the bolt.'))); },
        done: (g) => g.alive('landing') === 0,
      },
      {
        id: 'towers', text: 'Take the two watchtowers', spawn: { x: -46.6, y: HIDES.rock.y, z: -51.4, yaw: -0.9 }, marker: (g) => (g.near(HIDES.rock.x, HIDES.rock.z, 9) ? null : { x: HIDES.rock.x, y: HIDES.rock.y + 1.4, z: HIDES.rock.z }),
        enter: (g) => {
          g.arm('raijin', 30); left = 2; out = false; least(g, 2);
          g.drop('ammo', -52.4, -65); g.drop('stim', -45.2, -50.8); g.say(...para('That is the yard. Follow the path west, up to the rocks.'));
        },
        update: (g) => {
          if (!out) { g.detail = ''; if (!g.near(HIDES.rock.x, HIDES.rock.z, 13)) return; out = true; for (const t of [ONE, TWO]) { post(g, 'marks', 'marksman', t.x, t.z, S - 0.9, t.y + t.h); } post(g, 'towers', 'guard', ONE.x - 2.8, ONE.z + 3.2, S - 0.6); post(g, 'towers', 'guard', TWO.x + 2.9, TWO.z + 2.9, S - 0.4);
          g.say(...para('Two towers over there, with a marksman on each. They shoot as well as you do.', 'If a red line finds you, get behind the rock. You have about two seconds.')); }
          teach(g); g.spare('raijin', -46.4, -52.6); const n = g.alive('marks'); g.detail = `${n + g.alive('towers')} left`;
          if (n < left) { left = n; if (n === 1) g.news(...para('That tower is quiet. Now the other one.')); }
        },
        done: (g) => out && g.alive('marks') + g.alive('towers') === 0,
      },
      {
        id: 'relay', text: 'Break the three blue glasses', spawn: { x: -36.4, y: HIDES.falls.y, z: -94.4, yaw: -0.5 }, marker: (g) => (g.near(HIDES.falls.x, HIDES.falls.z, 9) ? null : { x: HIDES.falls.x, y: HIDES.falls.y + 1.4, z: HIDES.falls.z }),
        enter: (g) => {
          g.arm('raijin', 30); left = 3 - g.cedar.deaf; out = false; least(g, 3);
          g.drop('ammo', -39.4, -93.4); g.drop('stim', -32.8, -93.2);
          g.news(...para('Both towers. I would not like to be your enemy.', 'Keep going, to the ledge over the waterfall. Then look up.'));
        },
        update: (g) => {
          if (!out && g.near(HIDES.falls.x, HIDES.falls.z, 12)) { out = true; post(g, 'relay', 'guard', 14.6, -190.4, S - 0.4); post(g, 'relay', 'guard', 21.4, -190.8, S - 0.3); post(g, 'relay', 'heavy', 18, -191.6, S - 0.4); post(g, 'relay', 'guard', 24.6, -196.4, S - 0.3); post(g, 'relay', 'marksman', HIGH.x, HIGH.z, S - 0.4, HIGH.y);
          g.say(...para('Three blue glasses on the cliff. Those are the ears. Break them.')); }
          teach(g); g.spare('raijin', -38.8, -94.4); const n = 3 - g.cedar.deaf, crew = g.alive('relay'); g.detail = n ? `${n} left` : out ? `${crew} guards left` : ''; g.retitle(n ? null : 'Clear the station');
          if (n < left) { left = n; if (n === 2) g.news(...para('One. The needle jumped.')); if (n === 0) g.news(...para('That is all three. It hears nothing now.', 'Finish the crew, or they call for a new one.')); }
        },
        done: (g) => out && g.cedar.deaf >= 3 && g.alive('relay') === 0, leave: (g) => { g.cedar.silence(); },
      },
      {
        id: 'back', text: 'Get back to the train', spawn: { x: -37.6, y: HIDES.falls.y, z: -93.4, yaw: S - 0.7 }, marker: () => ({ x: 0, y: PLATFORM.y + 1.5, z: 14.6 }),
        enter: (g) => {
          g.once('back', () => { for (const pair of BACK) for (const [i, [x, z]] of pair.entries()) { const e = g.spawn('guard', x, z, { yaw: 0.6 - i * 0.4, group: 'back' }); if (!i) g.torch(e); } }); g.drop('stim', -47.8, -68.8); g.drop('ammo', -22.6, -30.8);
          g.say(...para('Now come home. Six of them are on your path, two and two.', 'They are close, so put the long one away. Use the pistol.'));
        },
        update: (g) => { g.detail = g.alive('back') ? `${g.alive('back')} on the path` : ''; },
        done: (g) => g.player.pos.z > 10.5 && g.player.pos.x > -13,
      },
      {
        id: 'signal', text: 'Take the last one, down the line', spawn: { x: -2.4, y: PLATFORM.y + 0.02, z: 15, yaw: -1.2 }, marker: (g) => (g.alive('signal') ? null : { x: DOOR.x, y: DOOR.y + 0.5, z: DOOR.z }),
        enter: (g) => {
          g.arm('raijin', 15); aboard = false; least(g, 1); g.clear('back'); g.once('signal', () => post(g, 'signal', 'marksman', GANTRY.x - 0.3, GANTRY.z, Math.PI / 2, GANTRY.y)); g.drop('stim', -9.6, 15.4);
          g.say(...para('Wait. Down the line, on the signal bridge. One more.', 'He is waiting for the driver to move. Do not let him.'));
        },
        update: (g) => {
          if (g.alive('signal')) { g.spare('raijin', -4.6, 15.4); return; } g.once('door', () => { g.retitle('Board the train'); g.play('horn'); g.news(...para('Clear. That was a hundred and twenty metres, and I am not even surprised.', 'Get in. Nobody hears this train go.')); g.interact({ at: DOOR_AT(g), radius: 2.4, text: 'Board the train', hold: 0.5, done: () => { aboard = true; } }); });
        },
        done: () => aboard,
      },
    ] satisfies Objective<Game>[]),
  };
}
/** The lookout of the station: the roof of its hut. */
const HIGH = { x: RELAY.x + 2.6, y: RELAY.y + 3.24, z: -199 };
const DOOR_AT = (g: Game) => g.player.pos.clone().set(DOOR.x, DOOR.y, DOOR.z);
