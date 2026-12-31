import * as THREE from 'three';
import type { App } from '../core/App';
import type { Action } from '../core/Input';
import type { Game } from '../core/Game';
import { turnSoon } from '../maps/bargeRide';
import type { Pad } from '../world/boost';

const HELD: Action[] = ['forward', 'back', 'left', 'right', 'fire', 'aim', 'sprint', 'crouch', 'use'];

/** Where it lies in wait in the cedar wood, a new place every few seconds. */
const LAIRS = { cedar: [[-0.8, -20], [1.8, -20]], rock: [[-45.3, -56], [-49.6, -56.9]], falls: [[-33.5, -98.2], [-37, -97.9]] };
function perch(step: string, t: number) { const l = LAIRS[step === 'landing' ? 'cedar' : step === 'towers' ? 'rock' : 'falls'], [x, z] = l[Math.floor(t / 14) % 2]; return step === 'signal' ? { x: -2.4 + (Math.floor(t / 9) % 2) * 3, z: 15 } : { x, z }; }

/** Development only. Lists places that nobody can walk to from the player, with every door unlocked. */
export function unreachable(g: Game, spots: [number, number][]) {
  if (g.isTrain()) g.map.doors.forEach((d) => d.unlock());
  else if (g.isMountain()) g.map.gate.set(true);
  else if (g.isValley()) { g.map.blow(); g.map.setLine(true, true); }
  else if (g.isSea()) { g.map.door('north', true, true); g.map.bar.set(true, g.map.nav); }
  else if (!g.isSky() && !g.isRange()) { g.city.roadblock.set(true, g.map.nav); g.city.gate.set(true, g.map.nav); }
  return spots.filter(([x, z]) => !g.map.nav.find(g.player.pos.x, g.player.pos.z, x, z).length);
}

/**
 * Development only. Plays the current mission through the normal controls, faster than real time.
 * In the browser console: `bot(120)` plays up to 120 seconds; `bot(300, { immortal: true })` checks
 * that a mission can be finished. It fights badly on purpose: if it survives, a person will.
 */
export function makeBot(app: App) {
  return (seconds: number, o: { immortal?: boolean; until?: string } = {}) => {
    const render = app.view.render, input = app.input, dt = 1 / 30, log: string[] = [];
    app.view.render = () => {}; const hurried = app.instant; app.instant = true;
    let last = '', path: { x: number; z: number }[] = [], replan = 0, stuck = 0, before = { x: 0, z: 0 }, trigger = 0, runUp: Pad | null = null, charge = false; const chased = new Map<object, number>(); // Seconds spent on each pickup: one behind a detour is given up, or it runs to and fro for ever
    for (let t = 0; t < seconds; t += dt) {
      const g = app.game;
      if (!g || app.paused) { log.push(`stopped: ${g?.over}`); break; }
      // The bot looks behind the scenes on purpose.
      const inner = g as unknown as { use: { at: { x: number; z: number }; radius: number } | null; pickups: { kind: string; pos: Game['player']['pos'] }[] };
      const p = g.player, step = g.runner.current!;
      if (step.id !== last) { last = step.id; log.push(`${g.time.toFixed(0)}s ${last}: hp ${Math.round(p.health)}, stims ${p.stims}, kills ${g.stats.kills}, ${JSON.stringify(p.ammo)}`); }
      if (o.until === last) break;
      if (o.immortal && p.alive) p.health = Math.max(p.health, 60);
      HELD.forEach((a) => input.release(a));
      const eye = p.eye(), living = g.enemies.filter((e) => !e.dead).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
      const sight = g.isMountain() && g.map.storm.blind ? 11 : g.isCedar() ? 230 : 45; // It has no eyes, so a gust has to be explained to it
      const flee = (last === 'edge' && g.time > 8) || last === 'railway'; // More of them come for ever: only shoot what is in the way
      const target = living.find((e) => e.pos.distanceTo(p.pos) < (flee ? 6 : sight) && g.map.collision.clear(eye, e.eye()) && (e.kind === 'drone' || e.pos.distanceTo(p.pos) < 16 || !g.isSky() || g.map.nav.find(p.pos.x, p.pos.z, e.pos.x, e.pos.z).length > 0)), near = target?.pos.distanceTo(p.pos) ?? 99;
      const use = inner.use, deck = (v: number) => Math.max(-4.6, Math.min(4.6, v)), want = inner.pickups.find((k) => (chased.get(k) ?? 0) < 12 && k.pos.distanceTo(p.pos) < 14 && (!g.isRange() || k.pos.y > 2) && g.map.nav.find(p.pos.x, p.pos.z, k.pos.x, k.pos.z).length > 0 && (k.kind === 'undertow' || k.kind === 'monsoon' || k.kind === 'smg' || k.kind === 'shotgun' || k.kind === 'rifle' || (k.kind === 'stim' && p.stims < 3)));
      if (want) chased.set(want, (chased.get(want) ?? 0) + dt);
      const open = g.ship?.mind.open ? ([0, 1] as const).filter((i) => g.ship!.mind.engines[i] > 0 && g.map.collision.clear(eye, g.ship!.engineAt(i))).map((i) => g.ship!.engineAt(i))[0] : undefined;
      // Under the gunship: keep running round the pad
      const ring = g.ship && !g.ship.down ? (() => { const c = { x: 0, z: -226 }, a = Math.atan2(p.pos.z - c.z, p.pos.x - c.x) + 0.7; return { x: c.x + Math.cos(a) * 8.6, z: c.z + Math.sin(a) * 8.6 }; })() : undefined;
      const goal = (last === 'gate' && !use ? { x: -12, z: -137 } : undefined) ?? want?.pos ?? use?.at ?? step.marker?.(g) ?? ring ?? (g.isCedar() ? perch(last, t) : undefined) ?? (g.isRange() && living[0] ? { x: deck(living[0].pos.x), z: deck(living[0].pos.z) } : living[0]?.pos); // On the range it stays up on the platform
      // Over a gap: hold on to the landing place. On the ground with no way to the goal: take the big pad that leads there
      if (p.boost === 'vault') { const to = runUp?.to ?? goal; if (to) p.yaw = Math.atan2(p.pos.x - to.x, p.pos.z - to.z); p.pitch = 0; input.press('forward'); app.step(dt); continue; }
      const sky = g.isSky() ? g.sky.flight : 0, turn = sky > 0 ? turnSoon(sky) : null; if (turn && turn.secs < 0.5) input.press('crouch');
      const loaded = (w: 'smg' | 'shotgun' | 'rifle') => !!p.ammo[w] && p.ammo[w].mag + p.ammo[w].reserve > 0;
      if (p.health < 45) input.press('stim');
      if (g.isCedar()) p.select(target ? (near > 22 ? 'raijin' : 'pistol') : 'raijin'); else if (!g.isSea()) p.select(near < 6 && loaded('shotgun') ? 'shotgun' : near >= 6 && loaded('rifle') ? 'rifle' : loaded('smg') ? 'smg' : loaded('rifle') ? 'rifle' : 'pistol');
      if (g.isRange()) { const crowd = target ? living.filter((e) => e.pos.distanceTo(target.pos) < 5).length : 0; p.select((crowd > 2 && near > 13) || (p.weapon === 'launcher' && near > 22) ? 'launcher' : 'mg'); }
      if (g.isSea()) {
        const has = (w: 'undertow' | 'monsoon') => !!p.ammo[w] && p.ammo[w].mag + p.ammo[w].reserve > 0, crowd = living.filter((e) => e.alert && e.pos.distanceTo(p.pos) < 32).length;
        p.select(has('monsoon') && (crowd > 3 || near < 9) ? 'monsoon' : has('undertow') ? 'undertow' : has('monsoon') ? 'monsoon' : 'pistol');
        // It cannot hear the siren: tell it. It runs for the nearest wall and ducks there until the water is gone
        const m = g.map, { tide } = m; if (tide.phase !== 'calm' && !(tide.front !== null && tide.front > p.pos.x + 4)) {
          const at = m.wet(p.pos.x, p.pos.z) && p.pos.y < 0.85 ? m.refuges.slice().sort((a, b) => Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(b.x - p.pos.x, b.z - p.pos.z))[0] : null;
          if (at) { if (Math.hypot(at.x - p.pos.x, at.z - p.pos.z) < 0.5) input.press('crouch'); else { const w = m.nav.find(p.pos.x, p.pos.z, at.x, at.z)[0] ?? at; p.yaw = Math.atan2(p.pos.x - w.x, p.pos.z - w.z); input.press('forward'); input.press('sprint'); app.step(dt); continue; } }
        }
      }
      // To its hide first: out in the open it is only a target
      const dry = g.isCedar() && p.ammo.raijin!.mag + p.ammo.raijin!.reserve === 0, lair = g.isCedar() && near > 22 && !dry && last !== 'trail' && last !== 'back' ? perch(last, t) : null, far = !!lair && Math.hypot(lair.x - p.pos.x, lair.z - p.pos.z) > 0.8;
      if (g.isCedar() && near > 22 && !far && living.some((e) => e.sighting > 0.45)) { input.press('crouch'); app.step(dt); continue; } // The red line is on it
      const glass = g.isCedar() && !far && last === 'relay' && (!target || near > 22) ? g.map.breakables!.list.find((q) => !q.broken && g.map.collision.clear(eye, { x: q.at.x, y: q.at.y, z: q.at.z })) : undefined;
      if (g.isCedar() && !far && !dry && (glass || (target && near > 22))) {
        const a = glass ? new THREE.Vector3(glass.at.x, glass.at.y, glass.at.z) : target!.eye(); if (!glass) { a.y -= 0.35; if (!g.map.collision.clear(eye, a)) a.y += 0.33; } const dx = a.x - eye.x, dy = a.y - eye.y, dz = a.z - eye.z, yaw = Math.atan2(-dx, -dz) + Math.sin(t * 2.1) * 0.0022, off = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw));
        p.yaw += Math.max(-0.16, Math.min(0.16, off)); p.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - p.pitch) * 0.35; input.press('aim'); input.press('sprint'); trigger -= dt; if (p.scoped > 0.9 && Math.abs(off) < 0.004 && trigger <= 0) { input.press('fire'); trigger = 1.5; } app.step(dt); continue;
      }
      if ((target && !far && !dry) || open) {
        const a = open ?? target!.eye(); if (!open && target!.kind !== 'drone') a.y -= p.weapon === 'launcher' ? 1.3 : 0.35;
        const dx = a.x - eye.x, dy = a.y - eye.y, dz = a.z - eye.z, yaw = Math.atan2(-dx, -dz) + Math.sin(t * 2.1) * 0.012, off = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw));
        p.yaw += Math.max(-0.16, Math.min(0.16, off)); p.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - p.pitch) * 0.35;
        input.press('aim');
        // Never step where there is no roof
        const edge = (x: number, z: number) => !g.map.collision.onGround(p.pos.x + x * 1.4, p.pos.z + z * 1.4) || (g.isRange() && Math.max(Math.abs(p.pos.x + x), Math.abs(p.pos.z + z)) > 4.7), sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), left = Math.sin(t * 1.3) > 0;
        if (!edge(left ? -cs : cs, left ? sn : -sn)) input.press(left ? 'left' : 'right');
        if (near > 14 && !open && !edge(-sn, -cs)) input.press('forward');
        trigger -= dt;
        if (Math.abs(off) < 0.05 && (p.spec.auto || trigger <= 0)) { input.press('fire'); trigger = 0.3; }
      } else if (goal) {
        replan -= dt; if (replan <= 0) { path = g.map.nav.find(p.pos.x, p.pos.z, goal.x, goal.z); replan = 0.5;
          const lead = want || use ? null : g.map.pads.list.find((q) => q.to && Math.hypot(q.x - goal.x, q.z - goal.z) < 40 && g.map.nav.find(p.pos.x, p.pos.z, q.x, q.z + 4).length);
          if (!lead) runUp = null; else if (lead !== runUp) { runUp = lead; charge = false; }
          if (runUp && !charge) path = g.map.nav.find(p.pos.x, p.pos.z, runUp.x, runUp.z + 4);
        }
        // A few steps back first, then straight at it
        if (runUp) { const dx = Math.abs(p.pos.x - runUp.x), dz = p.pos.z - runUp.z; if (dx < 0.7 && dz > 3.3 && dz < 5) charge = true; if (dx > 1.6 || dz > 6 || dz < -1) charge = false; if (charge) path = [{ x: runUp.x, z: runUp.z - 2 }]; }
        const w = path[0] ?? goal; if (path.length > 1 && Math.hypot(w.x - p.pos.x, w.z - p.pos.z) < 0.4) path.shift();
        p.yaw = Math.atan2(p.pos.x - w.x, p.pos.z - w.z); p.pitch = 0;
        if (use && g.near(use.at.x, use.at.z, use.radius * 0.8)) input.press('use'); else { input.press('forward'); input.press('sprint'); stuck = Math.hypot(p.pos.x - before.x, p.pos.z - before.z) < 0.02 ? stuck + dt : 0; }
        before = { x: p.pos.x, z: p.pos.z };
        if (stuck > 3 && !g.scene) { log.push(`STUCK in ${last} at ${p.pos.x.toFixed(1)}, ${p.pos.z.toFixed(1)}; goal ${goal.x.toFixed(1)}, ${goal.z.toFixed(1)}; path ${path.length}`); break; }
      }
      app.step(dt);
    }
    HELD.forEach((a) => input.release(a));
    app.view.render = render; app.instant = hurried;
    const g = app.game;
    return { log, over: g?.over, time: g && Math.round(g.time), health: g?.player.health, at: g?.player.pos.toArray().map((v) => +v.toFixed(1)), detail: g?.detail, stats: g?.stats,
      alive: g?.enemies.filter((e) => !e.dead).map((e) => `${e.kind}/${e.group} ${e.pos.toArray().map((v) => v.toFixed(1)).join(',')}${e.alert ? ' alert' : ''}`) };
  };
}

/** Development only. Plays a mission `n` times from the start, trying again from the last checkpoint after each death. The result waits in `window.runs`. */
export function makeCampaign(app: App, bot: ReturnType<typeof makeBot>) {
  const start = async (id: string, from: unknown = null) => {
    app.input.capture = async () => false; // No mouse here, and asking for it may never be answered
    const wait = window.setTimeout; window.setTimeout = ((f: TimerHandler, t?: number) => wait(f, t && t > 100 ? 20 : t)) as typeof window.setTimeout;
    await (app as unknown as { play(id: string, from: unknown): Promise<void> }).play(id, from); window.setTimeout = wait;
    app.paused = false; app.input.active = true; app.input.lockless = true;
  };
  const many = async (id: string, n: number, cap = 9) => {
    const runs: { deaths: string[]; falls: number; time: number; stuck: string }[] = Object.assign([], { done: false }); Object.assign(window, { runs });
    const draw = app.view.render; app.view.render = () => {}; app.instant = true; // Nobody is watching
    for (let i = 0; i < n; i++) {
      const run = { deaths: [] as string[], falls: 0, time: 0, stuck: '' }; let from: unknown = null;
      while (run.deaths.length < cap) {
        await start(id, from); const r = bot(1500), g = app.game!; run.falls += g.falls; run.time += r.time || 0;
        if (r.over !== 'dead') { if (r.over !== 'complete') run.stuck = `${r.log.at(-1)} at ${r.at} shots ${g.stats.shots} hits ${g.stats.hits} ${r.alive}`; break; }
        run.deaths.push(`${g.runner.current!.id}@${Math.round(g.player.pos.x)},${Math.round(g.player.pos.z)}`); from = app.save.data.current;
      }
      runs.push(run);
    }
    app.view.render = draw; app.instant = false; Object.assign(runs, { done: true }); return runs;
  };
  return { start, many };
}
