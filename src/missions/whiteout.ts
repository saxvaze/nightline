import type { Game } from '../core/Game';
import type { EnemyKind } from '../entities/Enemy';
import type { MissionDef } from './MissionRunner';

/** Who waits where: kind, x, z, and which way they look. */
type Crew = [EnemyKind, number, number, number?][];
const S = Math.PI; // Looking down the mountain, towards the player
const CREWS: Record<string, Crew> = {
  halt: [['guard', -6, -22.5, S], ['guard', 7.5, -26, S - 0.5], ['guard', 0.5, -31, S + 0.4]],
  field: [['guard', -7.5, -62.5, S], ['guard', 6.8, -69, S - 0.3], ['guard', 13, -76, S], ['guard', -13.5, -80, S + 0.3], ['guard', 1.5, -85, S], ['guard', 9.5, -93, S - 0.4], ['drone', 0, -78, S]],
  hut: [['guard', 3.4, -110.4, S - 0.4], ['guard', 11.5, -116, S], ['guard', -4.4, -119, S + 0.5]],
  ice: [['drone', -8, -172, S], ['drone', 9, -178, S], ['drone', -1, -190, S], ['guard', -11.5, -188.4, S], ['guard', 7.4, -187, S - 0.3], ['guard', -2.5, -199, S]],
  station: [['guard', -11, -221, S], ['guard', 4, -222, S], ['guard', 8, -227, S - 0.3], ['guard', -7, -238.5, S], ['guard', 1.2, -243.5, S + 0.5], ['heavy', -2, -231.5, S], ['drone', 0, -227, S]],
};
const WARM = 38, HOLD = 54;

export function whiteout(): MissionDef<Game> {
  let started = false, clock = 0, sent = false, arrived = false;
  const crew = (g: Game, name: string) => g.once(name, () => { for (const [kind, x, z, yaw] of CREWS[name]) g.spawn(kind, x, z, { yaw, group: name }); });
  const radio = (...lines: string[]) => lines.map((text) => ({ who: 'CONDUCTOR', text }));
  const wave = (g: Game, group: string, list: Crew) => { for (const [kind, x, z] of list) g.spawn(kind, x, z, { alert: true, group }); };

  return {
    id: 'whiteout', title: 'Whiteout', map: 'mountain', next: 'treeline',
    brief: 'Orison has cut the network. One old radio station can still reach the city. It is at the top.',
    kit: { weapon: 'smg', stims: 2, ammo: { pistol: { mag: 12, reserve: 0 }, smg: { mag: 32, reserve: 160 }, shotgun: { mag: 6, reserve: 18 } } },
    objectives: [
      {
        id: 'halt', text: 'Get past the patrol', spawn: { x: -3.5, y: 0, z: 1.2, yaw: -1.2 }, marker: () => ({ x: 4, y: 1.6, z: -47.5 }),
        enter: (g) => {
          crew(g, 'halt');
          g.say(...radio('Snow on the line. This is as far as she goes.', 'Orison cut the network at ten. The city hears nothing.', 'There is an old relay at the top. Follow the poles.'));
        },
        update: (g) => { if (g.mountain.storm.phase === 'soon') g.once('teach', () => g.say(...radio('Whiteout coming. They lose you in it. You lose them.', 'Move while they are blind. Look for the red eyes.'))); },
        done: (g) => g.player.pos.z < -45,
      },
      {
        id: 'field', text: 'Cross the snowfield', spawn: { x: -2.2, y: 0, z: -36.6, yaw: -0.5 }, marker: () => ({ x: -6.4, y: 1.6, z: -106 }),
        enter: (g) => { crew(g, 'field'); g.drop('stim', 7.6, -42.4); g.drop('ammo', -12, -57.5); g.drop('ammo', 15.6, -65); g.say(...radio('Snowfield next. Rocks on the right, fences on the left.', 'Wait behind something. Cross when it blows.')); },
        done: (g) => g.player.pos.z < -104,
      },
      {
        id: 'generator', text: 'Start the generator', spawn: { x: 0.8, y: 0, z: -97, yaw: 0.5 }, marker: (g) => (started ? null : { ...g.mountain.generator, y: 1.4 }),
        enter: (g) => {
          clock = 0; crew(g, 'hut'); g.drop('stim', 0.6, -115); g.drop('ammo', 2.6, -121.4); g.drop('ammo', -4.4, -116.6);
          g.say(...radio('The relay has no power. The generator is in that hut.'));
          g.interact({ at: g.mountain.generator, panel: g.mountain.panels.starter, radius: 1.7, text: 'Start the generator', hold: 1.4, done: () => { started = true; g.play('engine'); g.say(...radio('It needs a minute to warm up. They will have heard that.')); } });
        },
        update: (g, dt) => {
          if (!started) return;
          clock += dt;
          if (clock > 3) g.once('hut1', () => { wave(g, 'hut', [['guard', -12, -105.5], ['guard', 11, -106.5]]); g.say(...radio('Two from below!')); });
          if (clock > 17) g.once('hut2', () => { wave(g, 'hut', [['guard', -9.5, -134], ['guard', 7.5, -134.5], ['drone', 14, -126]]); g.say(...radio('More behind the hut!')); });
          g.detail = clock < WARM ? `${Math.floor((clock / WARM) * 100)}%` : 'Finish them';
        },
        done: (g) => clock >= WARM && g.alive('hut') === 0,
        // Lamps run up the mountain while you watch. After Continue they are simply on.
        leave: (g) => { g.mountain.setPower(true, !started); g.mountain.gate.set(true); if (started) g.say(...radio('Power! The shutter is up. Follow the lamps.')); },
      },
      {
        id: 'ice', text: 'Cross the ice', spawn: { x: -0.5, y: 0, z: -143.6, yaw: -0.45 }, marker: () => ({ x: -6.6, y: 1.6, z: -207.5 }),
        enter: (g) => { crew(g, 'ice'); g.drop('stim', 2.2, -146.6); g.drop('ammo', -2.2, -146.6); g.drop('ammo', 9, -171.4); g.say(...radio('The lake is frozen right through. Nothing on it stops the wind.', 'Drones out there. Keep behind the ice.')); },
        done: (g) => g.player.pos.z < -205,
      },
      {
        id: 'station', text: 'Clear the station', spawn: { x: 0.8, y: 0, z: -204.6, yaw: 0 }, marker: (g) => (g.player.pos.z > -214 ? { x: -1.9, y: 1.6, z: -233 } : null),
        enter: (g) => { crew(g, 'station'); g.drop('stim', 2.4, -204.2); g.drop('ammo', -0.8, -204.2); g.drop('ammo', -18.6, -221.6); g.say(...radio('That is the relay. One of them wears heavy plate.', 'There is a side door and a back door.')); },
        done: (g) => g.alive('station') === 0,
      },
      {
        id: 'send', text: 'Send the broadcast', spawn: { x: 1.4, y: 0, z: -244.6, yaw: 1.2 }, marker: (g) => (sent ? null : { ...g.mountain.console, y: 1.5 }),
        enter: (g) => {
          clock = 0; g.drop('stim', -5.6, -238.4); g.drop('ammo', 5.4, -246.4); g.drop('ammo', -10, -246.4); g.drop('ammo', 1, -236.4);
          g.interact({ at: g.mountain.console, panel: g.mountain.panels.sender, radius: 1.8, text: 'Send the proof', hold: 1.6, done: () => { sent = true; g.mountain.storm.set('peak'); g.mountain.setOnAir('sending'); g.say(...radio('It is going out. Slowly. Keep them off that desk.')); } });
        },
        update: (g, dt) => {
          if (!sent) return;
          clock += dt; g.mountain.setOnAir('sending', Math.min(1, clock / HOLD));
          if (clock > 4) g.once('last1', () => { wave(g, 'last', [['guard', -6, -214], ['guard', 4, -213], ['guard', 14, -222]]); g.say(...radio('Three in the yard!')); });
          if (clock > 20) g.once('last2', () => { wave(g, 'last', [['guard', 16, -255], ['guard', -18, -257], ['drone', -14, -228], ['drone', 12, -232]]); g.say(...radio('Watch the back door. The storm is right on top of you.')); });
          if (clock > 37) g.once('last3', () => { wave(g, 'last', [['heavy', -3, -215], ['guard', 5, -214]]); g.say(...radio('Heavy plate in the yard. Nearly there!')); });
          g.detail = clock < HOLD ? `${Math.floor((clock / HOLD) * 100)}%` : 'Finish them';
        },
        done: (g) => clock >= HOLD && g.alive('last') === 0,
        leave: (g) => { g.mountain.storm.set('over'); g.mountain.setOnAir('live'); },
      },
      {
        id: 'outside', text: 'Go out to the terrace', spawn: { x: -5.6, y: 0, z: -245.6, yaw: 0.9 }, marker: (g) => (arrived ? null : { ...g.mountain.terrace, y: 1.6 }),
        enter: (g) => g.say(...radio('That is all of it. Every channel.', 'The wind has dropped. Go out and look at the valley.')),
        update: (g) => {
          if (arrived || g.talking || !g.near(g.mountain.terrace.x, g.mountain.terrace.z, 4.5)) return;
          arrived = true;
          g.say({ who: 'PARACETAMOL', text: 'Courier? You are on every screen on the avenue.' }, { who: 'PARACETAMOL', text: 'Orison says it was a drill. Nobody believes them.' }, { who: 'PARACETAMOL', text: 'It is past midnight. District 9 still has its lights.' }, ...radio('The valley is awake. I can see it from the cab.'));
        },
        done: (g) => arrived && !g.talking,
      },
    ],
  };
}
