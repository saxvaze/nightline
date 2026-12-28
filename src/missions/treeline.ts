import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { EnemyKind } from '../entities/Enemy';
import type { MissionDef, Objective } from './MissionRunner';

type Crew = [EnemyKind, number, number, number?][];
const S = Math.PI; // Looking south, towards the player
const CREWS: Record<string, Crew> = {
  road: [['guard', 1.5, -101, S], ['guard', 13.5, -114, S - 0.4], ['guard', 17.5, -128, S + 0.6], ['guard', 14, -136.5, S - 0.5], ['guard', -7, -118, S + 0.3], ['guard', -3.5, -141.5, S], ['drone', 6, -124, S]],
  yard: [['guard', -5, -163, S], ['guard', 6, -174, S], ['guard', -15, -179, S + 0.3], ['guard', 16, -186, S - 0.3], ['guard', -3, -203, S], ['guard', 6, -211, S], ['drone', -2, -184, S], ['drone', 14, -200, S]],
  hall: [['guard', 3, -230, S], ['guard', -14, -243, S], ['guard', 14.5, -240, S], ['guard', 4.5, -254, S], ['guard', -6, -257, S], ['heavy', 0, -248.5, S]],
};
/** Rounds of the patrols in the wood. Each guard starts at one corner and follows the rest. */
const ROUNDS: [string, [number, number][], number[]][] = [
  ['west', [[-8, -33], [-3, -40], [-5, -47], [-13, -45], [-14, -35]], [0, 2]],
  ['fire', [[4.5, -40], [12, -34], [15, -41], [8, -49], [2.6, -46.5]], [0, 3]],
  ['beyond', [[-10, -65], [-2, -62.5], [6, -66], [9, -74], [-1, -76], [-9, -73]], [0, 2, 4]],
];
const HOLD = 48, TRAIN = 44;

export function treeline(): MissionDef<Game> {
  let clock = 0, next = 0, shells = 0, going = -1, found = false, taken = false, placed = false, fetched = false, post = -1, quiet = [false, false], closed = 0, live = false, called = false, aboard = false;
  const radio = (...lines: string[]) => lines.map((text) => ({ who: 'CONDUCTOR', text })), para = (...lines: string[]) => lines.map((text) => ({ who: 'PARACETAMOL', text }));
  const crew = (g: Game, name: string) => g.once(name, () => { for (const [kind, x, z, yaw] of CREWS[name]) g.spawn(kind, x, z, { yaw, group: name }); });
  const wave = (g: Game, group: string, list: Crew) => { for (const [kind, x, z] of list) g.spawn(kind, x, z, { alert: true, group }); };
  /** The alarm post that is nearer is the one to work on; it changes only when the player has clearly turned to the other. */
  const alarmJob = (g: Game) => {
    const p = g.player.pos, far = (i: number) => (quiet[i] ? 1e9 : Math.hypot(g.valley.alarms[i].x - p.x, g.valley.alarms[i].z - p.z)), best = far(0) < far(1) ? 0 : 1;
    if (quiet[0] && quiet[1]) return; if (post >= 0 && !quiet[post] && (best === post || far(best) > far(post) - 4)) return;
    post = best; g.interact({ at: g.valley.alarms[best], panel: g.valley.panels.alarms[best], radius: 1.8, text: 'Shut off the alarm', hold: 1.2, done: () => {
      quiet[best] = true; g.valley.hush(best); g.play('fuse');
      if (quiet[0] && quiet[1]) g.say(...radio('Quiet at last. Now the hall.')); else { g.say(...radio('That is one. The other is across the yard.')); wave(g, 'yard', best ? [['runner', -22, -212], ['guard', -4, -212]] : [['runner', 22, -199], ['guard', 5, -212]]); }
    } });
  };
  const breakerJob = (g: Game) => {
    if (closed > 2) return; const i = closed;
    g.interact({ at: g.valley.breakers[i], panel: g.valley.panels.breakers[i], radius: 1.7, text: 'Close the breaker', hold: 1.3, done: () => {
      g.valley.close(i); closed++; g.play('breaker'); clock = 0; breakerJob(g);
      if (i === 0) { wave(g, 'breakers', [['runner', 0, -213], ['runner', -14, -213], ['guard', 3, -211]]); g.say(...radio('One. Two more. They saw the lights come up.')); }
      if (i === 1) { wave(g, 'breakers', [['guard', 1, -212], ['guard', -2, -210], ['guard', -14, -212], ['runner', 5, -208]]); g.say(...radio('Two. Now the one at the north end.')); }
      if (i === 2) g.say(...radio('Three. The whole board is green.'));
    } });
  };

  return {
    id: 'treeline', title: 'Treeline', map: 'valley', next: 'proving-ground',
    brief: 'The broadcast is out. Orison goes for the power station in the valley. You are standing right above it.',
    kit: { weapon: 'smg', stims: 2, ammo: { pistol: { mag: 12, reserve: 0 }, smg: { mag: 32, reserve: 160 }, shotgun: { mag: 6, reserve: 18 } } },
    objectives: ([
      {
        id: 'edge', text: 'Get off the terrace', spawn: { x: -20, y: 0, z: -256.4, yaw: -0.7 }, marker: () => ({ x: 15, y: 1.4, z: -260.6 }),
        enter: (g) => {
          clock = 0; next = 6; shells = 4; going = -1;
          g.mountain.setPower(true, true); g.mountain.gate.set(true); g.mountain.storm.set('over'); g.mountain.setOnAir('live');
          g.say(...radio('Courier. Lights on the slope behind you. Those are not ours.', 'They want that desk back.'));
        },
        // They come through the station and round the west side, and there are always more. The shells push from behind.
        update: (g, dt) => {
          clock += dt; const p = g.player.pos;
          if (clock > 2.4) g.once('first', () => wave(g, 'edge', [['guard', -7.9, -246], ['guard', -19, -234]]));
          if (clock > 6.5) g.once('mortar', () => g.say(...radio('Mortars! Get off that terrace.', 'Far end, by the rail. It is the only way left.')));
          if (clock > next && g.alive('edge') < 5) { next = clock + 5; wave(g, 'edge', Math.floor(clock) % 2 ? [['guard', -7.9, -245.6], ['guard', -5.5, -244]] : [['guard', -19.5, -232], ['drone', -14, -236]]); }
          if (clock > shells) { const near = Math.max(2.2, 9 - clock * 0.16); shells = clock + Math.max(1.3, 3.4 - clock * 0.05); g.shell(p.x - near * 0.8 + (Math.random() - 0.5) * 3, Math.min(-249.5, Math.max(-261, p.z + (Math.random() - 0.4) * near))); }
          if (going < 0 && p.x > 10 && p.z < -257.5) { going = 0; g.shell(p.x - 1.4, p.z + 3.2); }
          if (going >= 0 && (going += dt) > 0.94) g.plunge(Math.max(-0.5, Math.min(0.5, Math.atan2(Math.sin(g.player.yaw), Math.cos(g.player.yaw)))));
        },
        done: (g) => g.landed,
      },
      {
        id: 'car', text: 'Search the wrecked car', spawn: { x: 0, y: 0, z: 1, yaw: 0 }, marker: (g) => (found ? null : { ...g.valley.case, y: 1.5 }),
        enter: (g) => {
          g.drop('stim', -3.2, -6);
          g.say(...radio('Courier? Courier. Say something.', 'You fell a hundred metres into deep snow. Do not do that again.', 'There is a wreck ahead of you with its light on. See what is in it.'));
          g.interact({ at: g.valley.case, radius: 2, text: 'Take the rifle', hold: 0.6, done: () => { found = true; g.valley.take(); g.arm('rifle', 96); } });
        },
        done: () => found, leave: (g) => { g.valley.take(); },
      },
      {
        id: 'woods', text: 'Get through the woods', spawn: { x: -4.2, y: 0, z: -14.4, yaw: 0.2 }, marker: () => ({ x: -1, y: 1.6, z: -82 }),
        enter: (g) => {
          g.arm('rifle', 48);
          g.once('patrols', () => { for (const [group, round, from] of ROUNDS) for (const i of from) { const e = g.spawn('guard', ...round[i], { group }), route = [...round.slice(i + 1), ...round.slice(0, i + 1)]; e.patrol(route.map(([x, z]) => ({ x, z }))); g.torch(e); } });
          g.drop('ammo', 11.5, -27.6); g.drop('ammo', -11, -56.5); g.drop('stim', 9.5, -59.4);
          g.say(...radio('That is army issue. It reaches further than anything you own.', 'Patrols in the trees. In this fog they listen.', 'Creep and they hear nothing. Run and they all do.'));
        },
        update: (g) => { if (g.player.pos.z < -46) g.once('stream', () => g.say(...radio('Water. Nobody hears you next to that.'))); },
        done: (g) => g.player.pos.z < -80,
      },
      {
        id: 'road', text: 'Clear the old road', spawn: { x: -3.4, y: 0, z: -79.4, yaw: 0.1 },
        enter: (g) => {
          g.arm('rifle', 48); clock = 0; crew(g, 'road'); g.drop('ammo', -15, -92.4); g.drop('stim', 9.4, -88.6); g.drop('ammo', 9.6, -115.6); g.drop('stim', 18.5, -124);
          g.say(...radio('The old road. There was a war here once. They left the tank.', 'Orison camps behind it.'));
        },
        // The first of the fast ones come once the shooting has started, from both sides of the road.
        update: (g, dt) => {
          if (g.alive('road') < 7) clock += dt;
          if (clock > 5) g.once('pack', () => { wave(g, 'road', [['runner', -20, -128], ['runner', 21, -104]]); g.say(...radio('Something fast in the trees. No gun. It has a knife.', 'Do not let it reach you. Step aside when it lifts its arm.')); });
          if (clock > 20) g.once('pack2', () => wave(g, 'road', [['runner', -18, -138], ['guard', 1, -147]]));
          g.detail = clock > 5 ? `${g.alive('road')} left` : '';
        },
        done: (g) => clock > 5 && g.alive('road') === 0,
      },
      {
        id: 'detonator', text: 'Find a detonator in the camp', spawn: { x: 2.4, y: 0, z: -107, yaw: 0.2 }, marker: (g) => (fetched ? null : { ...g.valley.kit, y: 1.7 }),
        enter: (g) => {
          g.arm('rifle', 48); fetched = false; g.drop('ammo', 18.6, -124.6);
          g.say(...radio('The gate behind that camp is ten tonnes of steel.', 'You need a charge and something to set it off. Soldiers keep the small part where they sleep.'));
          wave(g, 'camp', [['guard', 1, -147], ['guard', 9, -147.5], ['guard', -4, -146.5]]);
          g.interact({ at: g.valley.kit, spot: new THREE.Vector3(23.05, 1.2, -134.6), radius: 1.9, text: 'Take the detonator', hold: 1, done: () => {
            fetched = true; g.valley.fetch(); g.play('ui'); g.say(...radio('Out of the tent. Now. They are coming from three sides.')); wave(g, 'camp', [['runner', 24, -110], ['runner', 9, -147], ['guard', 4, -120], ['guard', 11, -145]]);
          } });
        },
        update: (g) => { if (fetched && g.alive('camp') < 2) g.once('camp2', () => wave(g, 'camp', [['guard', 1, -146], ['runner', -3, -104], ['drone', 6, -140]])); },
        done: (g) => fetched && g.alive('camp') === 0, leave: (g) => { g.valley.fetch(); },
      },
      {
        id: 'charge', text: 'Take a charge from the truck', spawn: { x: 16.4, y: 0, z: -133.4, yaw: Math.PI / 2 }, marker: (g) => (taken ? null : { ...g.valley.charge, y: 1.6 }),
        enter: (g) => {
          g.arm('rifle', 48); taken = false; g.say(...radio('Across the road, the truck that still stands. It was carrying what opens that gate.'));
          g.interact({ at: g.valley.charge, radius: 2, text: 'Take a charge', hold: 1.4, done: () => { taken = true; g.play('ui'); wave(g, 'charge', [['runner', -21, -112], ['runner', 19, -112]]); g.say(...radio('More of the fast ones. Put your back against something.')); } });
        },
        update: (g) => { if (taken && g.alive('charge') < 1) g.once('chargers', () => wave(g, 'charge', [['guard', 14, -103], ['runner', -4, -98]])); },
        done: (g) => taken && g.alive('charge') === 0,
      },
      {
        id: 'gate', text: 'Blow the gate', spawn: { x: -4.4, y: 0, z: -135.4, yaw: 0 }, marker: (g) => (placed ? null : { ...g.valley.gateAt, y: 1.6 }),
        enter: (g) => {
          g.arm('rifle', 48); placed = false; clock = 0; g.drop('ammo', -6.6, -139.4); g.drop('stim', 7.2, -139);
          g.interact({ at: g.valley.gateAt, spot: g.valley.gateAt.clone().setY(1.35).setZ(-151.8), radius: 2, text: 'Place the charge', hold: 1.6, done: () => { placed = true; g.valley.arm(); g.say(...radio('Eight seconds. Be somewhere else.')); wave(g, 'gate', [['guard', -20, -146], ['guard', 21, -146]]); } });
        },
        update: (g, dt) => {
          if (!placed) return; const was = clock; clock += dt; g.detail = `${Math.max(0, Math.ceil(8 - clock))}`;
          if (Math.floor(clock * 2) !== Math.floor(was * 2) && clock < 8) g.play('fuse');
          if (clock > 8) g.once('boom', () => { g.explode(g.valley.gateAt.clone().setY(1.4), 9, 80); g.valley.blow(); });
        },
        done: () => placed && clock > 9.2, leave: (g) => { g.valley.blow(); },
      },
      {
        id: 'yard', text: 'Shut off both alarms', spawn: { x: -6.2, y: 0, z: -144, yaw: -0.6 }, marker: (g) => (post >= 0 && !quiet[post] ? { ...g.valley.alarms[post], y: 2 } : null),
        enter: (g) => {
          g.arm('rifle', 48); clock = 0; quiet = [false, false]; post = -1; crew(g, 'yard'); alarmJob(g); g.drop('ammo', -7.6, -160.4); g.drop('ammo', 8.6, -188); g.drop('stim', -18.4, -198.8); g.drop('ammo', 17.6, -163.6);
          g.say(...radio('Two alarm posts, one in each corner. While they ring, more keep coming.', 'Those tanks are full of oil. Shoot one and stand well back.'));
        },
        // While a post still rings, somebody comes out of the hall every now and then
        update: (g, dt) => {
          alarmJob(g); clock += dt; if (clock > 16 && g.alive('yard') < 5) { clock = 0; wave(g, 'yard', Math.random() < 0.5 ? [['guard', 1, -212.4]] : [['runner', -2, -212.4]]); }
          g.detail = `${Number(quiet[0]) + Number(quiet[1])} of 2`;
        },
        done: () => quiet[0] && quiet[1], leave: (g) => { g.valley.hush(0); g.valley.hush(1); },
      },
      {
        id: 'hall', text: 'Clear the turbine hall', spawn: { x: 0.6, y: 0, z: -211.4, yaw: 0 }, marker: (g) => (g.player.pos.z > -217 ? { x: 0, y: 2.4, z: -217 } : null),
        enter: (g) => { g.arm('rifle', 48); clock = 0; crew(g, 'hall'); g.drop('stim', 2.6, -212.6); g.drop('ammo', -2.4, -212.6); g.drop('ammo', 15.8, -227.4); g.drop('stim', -16, -238); g.say(...radio('Orison pulled the breakers an hour ago. The hall is dark.', 'So is District 9.')); },
        update: (g, dt) => { if (g.player.pos.z < -221 || g.alive('hall') < 6) clock += dt; if (clock > 8) g.once('hallpack', () => wave(g, 'hall', [['runner', -16.5, -258], ['runner', 16.5, -258]])); g.detail = clock > 8 ? `${g.alive('hall')} left` : ''; },
        done: (g) => clock > 8 && g.alive('hall') === 0,
      },
      {
        id: 'breakers', text: 'Close the breakers', spawn: { x: 1, y: 0, z: -221.6, yaw: 0.6 }, marker: (g) => (closed < 3 ? { ...g.valley.breakers[closed], y: 1.7 } : null),
        enter: (g) => { g.arm('rifle', 48); closed = 0; g.drop('ammo', -4.6, -224.6); g.drop('ammo', 5.6, -238.8); g.drop('stim', -6.4, -251.6); g.say(...radio('Three breakers. Close them in order, west wall first.')); breakerJob(g); },
        update: (g) => { g.detail = closed < 3 ? `${closed} of 3` : 'Finish them'; },
        done: (g) => closed > 2 && g.alive('breakers') === 0,
        leave: (g) => { for (let i = 0; i < 3; i++) g.valley.close(i, closed < 3); },
      },
      {
        id: 'hold', text: 'Start the line', spawn: { x: 4.6, y: 0, z: -254.6, yaw: 2.6 }, marker: (g) => (live ? null : { ...g.valley.desk, y: 1.5 }),
        enter: (g) => {
          g.arm('rifle', 48); live = false; clock = 0; g.drop('ammo', 1.8, -258.6); g.drop('stim', 11, -258.6); g.drop('ammo', -4, -247); g.drop('ammo', 12.5, -251.5);
          g.interact({ at: g.valley.desk, panel: g.valley.panels.starter, radius: 1.8, text: 'Start the line', hold: 1.5, done: () => { live = true; g.play('breaker'); g.say(...radio('It is charging. Do not let anybody touch that desk.')); } });
        },
        update: (g, dt) => {
          if (!live) return; clock += dt;
          if (clock > 3) g.once('hold1', () => wave(g, 'hold', [['guard', 0, -212], ['guard', 3, -210], ['guard', -14, -212], ['runner', -2, -209]]));
          if (clock > 17) g.once('hold2', () => { wave(g, 'hold', [['runner', 2, -211], ['runner', -14, -211], ['runner', -1, -208], ['drone', 0, -212]]); g.say(...radio('Half way. I can see one street light. One!')); });
          if (clock > 32) g.once('hold3', () => { wave(g, 'hold', [['heavy', 0, -211], ['guard', -14, -212], ['guard', 3, -209]]); g.say(...radio('Heavy at the big door!')); });
          g.detail = clock < HOLD ? `${Math.floor((clock / HOLD) * 100)}%` : 'Finish them';
        },
        done: (g) => clock >= HOLD && g.alive('hold') === 0,
        leave: (g) => { g.valley.setLine(true, !live); if (live) { g.play('breaker'); g.say(...para('Courier. It is all back on. The whole avenue is standing outside.'), ...radio('North door is open. Follow the lamps down to the line.', 'I am coming to get you.')); } },
      },
      {
        id: 'railway', text: 'Get down to the railway', spawn: { x: 0, y: 0, z: -258.4, yaw: 0 }, marker: () => ({ x: 0, y: 1.6, z: -332 }),
        enter: (g) => { g.arm('rifle', 48); next = 0; g.drop('ammo', 2.4, -258.8); g.drop('stim', -7, -290); g.drop('ammo', 7, -304); wave(g, 'chase', [['guard', -6, -291], ['guard', 7, -299]]); },
        // The whole pack is behind them, one after another. Standing still is the only mistake.
        update: (g, dt) => {
          const p = g.player.pos; if (p.z < -268) { next -= dt; g.once('packed', () => g.say(...radio('They are right behind you. Do not stop to count them.'))); }
          if (p.z < -268 && next <= 0 && g.alive('chase') < 6) { next = 4.2; const e = p.z > -300 ? [-262.8, 0] : [p.z + 26, Math.random() < 0.5 ? -13 : 13]; wave(g, 'chase', [['runner', e[1], Math.min(-263.5, e[0])]]); }
          if (p.z < -300) g.once('low', () => wave(g, 'chase', [['guard', -12, -324], ['guard', 11, -326]]));
        },
        done: (g) => g.player.pos.z < -330,
      },
      {
        id: 'platform', text: 'Hold the platform', spawn: { x: 0.8, y: 0, z: -335.4, yaw: S }, marker: (g) => (g.valley.train === 'here' ? { ...g.valley.boarding, y: 1.7 } : null),
        enter: (g) => { g.arm('rifle', 72); clock = 0; called = aboard = false; g.drop('ammo', -8, -336.6); g.drop('ammo', 8, -336.6); g.drop('stim', 3.6, -336.8); g.drop('stim', -12, -336); g.say(...radio('Forty seconds. Stay on your feet.')); },
        update: (g, dt) => {
          clock += dt; if (!called) { called = true; g.valley.call(TRAIN); }
          if (clock > 2) g.once('last1', () => wave(g, 'last', [['guard', -9, -306], ['guard', 8, -305], ['runner', 0, -302]]));
          if (clock > 14) g.once('last2', () => { wave(g, 'last', [['runner', -18, -309], ['runner', 18, -309], ['guard', 2, -303], ['drone', 0, -312]]); g.say(...radio('I can see your lamps.')); });
          if (clock > 27) g.once('last3', () => { wave(g, 'last', [['heavy', 1, -304], ['runner', -17, -311], ['runner', 15, -311]]); g.play('horn'); });
          if (g.valley.train === 'here') g.once('here', () => {
            g.play('horn'); g.say(...radio('All aboard. That means you.'));
            g.interact({ at: g.valley.boarding, radius: 2.4, text: 'Get on the train', hold: 0.8, done: () => { aboard = true; } });
          });
          g.detail = clock < TRAIN ? `Train in ${Math.ceil(TRAIN - clock)}` : '';
        },
        done: () => aboard,
        leave: (g) => { g.say(...para('Eleven thousand people, and every one of them left a light on.'), ...radio('Next stop, home. Sit down, Courier.')); },
      },
    ] satisfies Objective<Game>[]).map((o, i) => (i ? o : { ...o, map: 'mountain' as const })), // It begins where Whiteout ended, and falls out of it
  };
}
