import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { MissionDef } from './MissionRunner';

const E = Math.PI / 2;

export function deadDrop(): MissionDef<Game> {
  let talked = false, plugged = false, progress = 0;
  /** Everybody is down, but the gun they dropped is still lying by the bar. */
  const gunLeft = (g: Game) => g.alive('ambush') === 0 && !g.player.ammo.smg;
  const kiosk = (g: Game) => ({ x: g.city.kiosk.x, y: 2.1, z: g.city.kiosk.z });
  /** By the end of the bar, under the lamp, and the corner behind it that the street cannot see. */
  const SPOT = { x: 8.9, z: 15.2 }, COVER = { x: 10.75, z: 15.05 };
  const addMako = (g: Game) => g.once('mako', () => g.meet(SPOT.x, SPOT.z, 2.3));
  const avenue = (g: Game) => g.once('avenue', () => {
    for (const [x, z] of [[-3, -16], [4, -21], [-7, -26], [1, -45], [6, -49], [-5, -53]]) g.spawn('guard', x, z, { yaw: Math.PI, group: z > -40 ? 'near' : 'far' });
    g.spawn('drone', 3, -40, { yaw: Math.PI, group: 'far' });
  });
  const plaza = (g: Game) => g.once('plaza', () => { for (const [x, z] of [[-9, -80], [10, -86], [3, -97]]) g.spawn('guard', x, z, { yaw: Math.PI, group: 'plaza' }); g.spawn('drone', -12, -92, { yaw: Math.PI, group: 'plaza' }); });
  const wave = (g: Game, n: number) => g.once('wave' + n, () => {
    const o = { alert: true, group: 'hold' };
    if (n === 0) { g.spawn('guard', -26, -88, o); g.spawn('guard', 27, -80, o); g.spawn('guard', 27, -106, o); }
    if (n === 1) { g.spawn('drone', -20, -112, o); g.spawn('drone', 20, -112, o); g.spawn('guard', 0, -68, o); g.spawn('guard', -6, -66, o); g.drop('stim', -3.6, -88.4); }
    if (n === 2) { g.say({ who: 'PARACETAMOL', text: 'Big one coming from the station side. Go for the helmet.' }); g.spawn('heavy', 0, -116, o); g.spawn('guard', -26, -100, o); g.spawn('guard', 26, -96, o); }
  });

  return {
    id: 'dead-drop', title: 'Dead Drop', map: 'city', next: 'skyline',
    brief: 'District 9 loses power at midnight. Someone wants you to know why.',
    objectives: [
      {
        id: 'walk', text: 'Meet Paracetamol at the noodle bar', spawn: { x: -42, y: 0, z: 38.5, yaw: -E },
        marker: (g) => ({ x: g.city.bar.x, y: 2.6, z: g.city.bar.z }),
        enter: (g) => { addMako(g); g.say({ who: 'PARACETAMOL', text: "You're late, courier. Noodle bar on the avenue. Look for the fox." }, { who: 'PARACETAMOL', text: 'Keep your coat shut. Orison has people on the street tonight.' }); },
        done: (g) => g.near(8, 17, 4.5),
      },
      {
        id: 'talk', text: 'Talk to Paracetamol', spawn: { x: 4, y: 0, z: 26, yaw: -0.5 },
        marker: () => ({ x: 8.9, y: 2.3, z: 15.2 }),
        enter: (g) => {
          addMako(g);
          g.interact({ at: new THREE.Vector3(8.9, 0, 15.2), radius: 3.2, text: 'Talk', hold: 0, done: () => {
            g.say(
              { who: 'PARACETAMOL', text: 'Midnight, Orison cuts the power to District 9. They told the news it is empty.', act: 'explain' },
              { who: 'PARACETAMOL', text: 'Eleven thousand people live there. The proof is in the plaza kiosk.', act: 'point' },
              { who: 'PARACETAMOL', text: 'Pull it, then get on the Nightline. Last train north, 23:40.', act: 'count' },
              { who: 'PARACETAMOL', text: '...Those are not customers. Get down!', secs: 2.2, act: 'warn' });
            talked = true;
          } });
        },
        done: (g) => talked && !g.talking,
      },
      {
        id: 'ambush', text: 'Survive the ambush', spawn: { x: 6.5, y: 0, z: 19, yaw: Math.PI }, marker: (g) => (gunLeft(g) ? { x: 5.5, y: 0.9, z: 22 } : null),
        enter: (g) => { const here = !!g.mako; addMako(g); g.mako!.hide(COVER.x, COVER.z, !here); const o = { alert: true, group: 'ambush' }; g.spawn('guard', -4, 47, o); g.spawn('guard', 4, 50, o); g.spawn('guard', -15, 38.5, o); },
        update: (g) => { if (g.alive('ambush') <= 1) g.once('ambush2', () => { const o = { alert: true, group: 'ambush' }; g.spawn('guard', 0, -4, o); g.spawn('guard', -10, 0, o); g.spawn('guard', 3, 54, o); g.drop('smg', 5.5, 22); g.say({ who: 'PARACETAMOL', text: 'One of them dropped a Wasp by the bar. Take it!' }); }); g.detail = gunLeft(g) ? 'Take the Wasp by the bar' : ''; },
        done: (g) => g.alive('ambush') === 0 && !!g.player.ammo.smg,
        leave: (g) => { const here = !!g.mako; addMako(g); if (!here) g.mako!.hide(COVER.x, COVER.z, true); g.mako!.rise(); g.city.roadblock.set(true, g.map.nav); if (!g.player.ammo.smg) g.player.give('smg', 96); },
      },
      {
        id: 'avenue', text: 'Fight your way to the plaza', spawn: { x: 2, y: 0, z: 8, yaw: 0 }, marker: kiosk,
        enter: (g) => { avenue(g); g.say({ who: 'PARACETAMOL', text: 'Roadblock is down. Go north, under the highway.' }, { who: 'PARACETAMOL', text: 'There is a side street on the right if the avenue gets hot.' }); },
        done: (g) => g.player.pos.z < -67,
      },
      {
        id: 'plug', text: 'Plug into the data kiosk', spawn: { x: 0, y: 0, z: -66, yaw: 0 }, marker: kiosk,
        enter: (g) => { plaza(g); g.interact({ at: g.city.kiosk.clone().add(new THREE.Vector3(0, 0, 0.8)), spot: g.city.kiosk.clone().add(new THREE.Vector3(0.28, 1.02, 0.12)), radius: 2.2, text: 'Plug in', hold: 1.6, done: () => { plugged = true; } }); },
        done: () => plugged,
      },
      {
        id: 'hold', text: 'Hold the plaza', spawn: { x: 0, y: 0, z: -85, yaw: 0 }, marker: kiosk,
        enter: (g) => { progress = 0; g.city.setAlarm(true); g.say({ who: 'PARACETAMOL', text: 'It is copying. Stay close to the kiosk or the link drops.' }); wave(g, 0); },
        update: (g, dt) => {
          const close = g.near(0, -90, 24);
          if (close) progress = Math.min(1, progress + dt / 52);
          if (progress > 0.3) wave(g, 1);
          if (progress > 0.58) wave(g, 2);
          g.city.setDownload(progress);
          g.detail = close ? `${Math.floor(progress * 100)}%` : 'Link lost: go back to the kiosk';
        },
        done: () => progress >= 1,
        leave: (g) => { g.city.setDownload(1); g.city.setAlarm(false); g.city.gate.set(true, g.map.nav); },
      },
      {
        id: 'station', text: 'Get to the station', spawn: { x: 0, y: 0, z: -84, yaw: 0 }, marker: () => ({ x: 0, y: 2.4, z: -127 }),
        enter: (g) => { g.say({ who: 'PARACETAMOL', text: 'Got it. I opened the gates. That train will not wait!' }); g.once('gate', () => { const o = { alert: true, group: 'gate' }; g.spawn('guard', -5, -114, o); g.spawn('guard', 6, -115, o); g.spawn('drone', 0, -112, o); }); },
        done: (g) => g.player.pos.z < -124.2 && Math.abs(g.player.pos.x) < 6.2,
        leave: (g) => g.say({ who: 'PARACETAMOL', text: 'They shut the gates again. The building site next door. Go up.' }),
      },
    ],
  };
}
