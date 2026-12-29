import type { Game } from '../core/Game';
import type { EnemyKind } from '../entities/Enemy';
import type { RangeMap } from '../maps/range';
import { DECK, DOOR } from '../maps/rangeShape';
import { DETAIL } from '../world/detail';
import type { MissionDef, Objective } from './MissionRunner';
import { ROUNDS, line, openAt, total } from './rounds';

/** Seconds of quiet before a round, how long a door warns, and how many come out together. */
const QUIET = 7, WARNS = 3, GROUP = 3;
/** So many bodies may lie about. The oldest go first. */
const BODIES = DETAIL.lite ? 6 : 14;
/** Stims lie in the corners of the platform: a reason to move. */
const CORNERS = [[-3.7, -3.7], [3.7, 3.7], [-3.7, 3.7], [3.7, -3.7]] as const;
const SAYS: Record<number, string[]> = {
  0: ['They test their guards here. Tonight they test them on you.', 'Watch the lamps over the doors. Amber means three seconds.'],
  1: ['That was one tenth. Nine to go.'], 2: ['Fast ones now. They use the stairs.'], 3: ['Behind you this time.'], 4: ['Heavy armour. Put a shell in the doorway before they spread.'],
  5: ['Half of it is out. They have sent drones.'], 6: ['Eight doors.'], 7: ['They are running out of doors.'], 8: ['One more after this.'], 9: ['All twelve. Do not stand still.'],
};

export function provingGround(): MissionDef<Game> {
  let clock = 0, begun = false, out = 0, next = 0, turn = 0, queue: EnemyKind[] = [], since: Record<number, number> = {}, plugged = false;
  const place = (g: Game) => g.map as RangeMap, say = (...lines: string[]) => lines.map((text) => ({ who: 'PARACETAMOL', text }));
  const spawn = { x: 0, y: DECK.y, z: -3.9, yaw: 0 }; // At the front edge: from behind the mast doors 12 and 1 could not be seen
  const rest = (g: Game, sent: number) => { const m = place(g); for (const d of m.doors) if (d.state !== 'shut') m.door(d.no, 'shut'); m.sent = sent; m.hostile = false; };
  const tidy = (g: Game) => { let n = 0; for (let i = g.enemies.length - 1; i >= 0; i--) if (g.enemies[i].dead && ++n > BODIES) g.enemies[i].gone = true; };

  const round = (i: number): Objective<Game> => {
    const q = ROUNDS[i], name = `round${i + 1}`, all = total(q), most = DETAIL.lite ? Math.ceil(q.most / 2) : q.most;
    return {
      id: name, text: `Round ${i + 1} of ${ROUNDS.length}`, spawn,
      enter: (g) => {
        clock = -QUIET; begun = false; out = turn = next = 0; queue = line(q); since = {}; rest(g, i / 10);
        g.player.stims = Math.max(g.player.stims, i < 4 ? 1 : i < 8 ? 2 : 3); // Who comes here with nothing would try again with nothing
        for (let k = 0; k < (i < 4 ? 1 : i < 8 ? 2 : 3); k++) { const [x, z] = CORNERS[(i + k) % 4]; g.drop('stim', x, z, DECK.y); } if (SAYS[i]) g.say(...say(...SAYS[i]));
      },
      update: (g, dt) => {
        const m = place(g); clock += dt; tidy(g);
        if (queue.length && clock > -WARNS) for (const no of openAt(q, out)) { // Amber first, then up
          if (since[no] === undefined) { since[no] = clock; m.door(no, 'warns'); } else if (m.doors[no - 1].state === 'warns' && clock - since[no] > WARNS) m.door(no, 'open');
        }
        m.hostile = clock > -WARNS; if (!begun && clock > -WARNS) { begun = true; g.play('begin'); }
        const open = m.doors.filter((d) => d.state === 'open' && d.up > 0.5), alive = g.alive(name);
        if (queue.length && open.length && clock > next && alive + GROUP <= most) {
          next = clock + q.every; const d = open[turn++ % open.length];
          for (let k = 0; k < GROUP && queue.length; k++) { const at = m.behind(d.no, k + 3); g.spawn(queue.shift()!, at.x, at.z, { yaw: at.yaw, alert: true, group: name }).lead = { x: d.x - d.dx * 4, z: d.z - d.dz * 4 }; out++; }
        }
        if (!queue.length) for (const d of m.doors) { // Shut behind the last of them, once the tunnel is empty
          if (d.state === 'open') { m.door(d.no, 'last'); since[d.no] = clock; }
          if (d.state === 'last' && clock - since[d.no] > 4 && !g.enemies.some((e) => !e.dead && Math.hypot(e.pos.x - d.x - d.dx * DOOR.deep / 2, e.pos.z - d.z - d.dz * DOOR.deep / 2) < DOOR.deep * 0.75)) m.door(d.no, 'shut');
        }
        m.sent = (i + Math.max(0, out - alive) / all) / 10;
        g.detail = clock < 0 ? `Doors ${openAt(q, 0).join(', ')} in ${Math.ceil(-clock)} s` : `${queue.length + alive} left`;
      },
      done: (g) => clock > 0 && !queue.length && g.alive(name) === 0,
      leave: (g) => { rest(g, (i + 1) / 10); if (begun) g.play('won'); begun = false; },
    };
  };

  return {
    id: 'proving-ground', title: 'Proving Ground', map: 'range', next: 'breakwater',
    brief: 'Orison tests its guards in a concrete bowl. The mast in the middle reaches every screen in the country. Hold it until the file is out.',
    kit: { weapon: 'mg', stims: 2, ammo: { mg: { mag: 1, reserve: 0 }, launcher: { mag: 1, reserve: 0 } } },
    objectives: [
      {
        id: 'plug', text: 'Plug into the mast', spawn: { x: 0, y: DECK.y, z: 4.2, yaw: 0 }, marker: (g) => ({ ...place(g).plug, y: DECK.y + 1.5 }),
        enter: (g) => { g.say(...say('This mast feeds every screen in the country.', 'Plug in. The rest is waiting.')); g.interact({ at: place(g).plug.clone(), radius: 2.4, text: 'Plug in', hold: 1.4, done: () => { plugged = true; } }); },
        done: () => plugged, leave: (g) => { g.interact(null); },
      },
      ...ROUNDS.map((_, i) => round(i)),
      {
        id: 'out', text: 'The file is out', spawn,
        enter: (g) => { clock = 0; rest(g, 1); g.say(...say('It is out. Every screen has it.', 'Orison is reading it too.', 'Stay up there. A train is coming for you.')); },
        update: (_, dt) => { clock += dt; }, done: (g) => clock > 7 && !g.talking,
      },
    ],
  };
}
