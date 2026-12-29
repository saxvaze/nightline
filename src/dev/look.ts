import * as THREE from 'three';
import type { App } from '../core/App';
import type { WeaponId } from '../core/Save';
import type { Act } from '../entities/acting';
import { GUARDS, HEAVY, humanoid } from '../entities/figures';
import { PROWL, RAISE_A, RAISE_B, RUNNER, SPRINT, STAND, slash } from '../entities/runnerLook';
import { Mako } from '../entities/mako';
import { droneModel } from '../entities/drone';
import { STILL } from '../entities/Player';
import { WEAPONS, WEAPON_ORDER, weaponModel } from '../entities/weapons';
import { carModel, motorbike, type CarKind } from '../world/cars';
import { makeMaterials, neonEnvironment } from '../world/materials';
import { flyerModel, type FlyerKind } from '../world/flyers';
import { foliageMaterial } from '../world/foliage';
import { crate, planter, roadBarrier, shieldBarrier, vendingMachine } from '../world/props';
import { Sculpt } from '../world/sculpt';
import { EXHIBITS, nightScene } from './steelLook';

type V = [number, number, number];

/**
 * Development only: a still camera, for looking closely at what was changed.
 * `look.at([x, y, z], [tx, ty, tz])` freezes the picture there; `look.show('cars')` puts models on a
 * lit table; `look.off()` gives the game back.
 */
export function makeLook(app: App) {
  const step = app.step.bind(app), ui = document.getElementById('ui')!;
  let time = 0;
  const hold = (draw: (dt: number) => void) => { ui.style.visibility = 'hidden'; app.step = (dt) => { time += dt; draw(dt); app.view.render(dt); }; };
  const aim = (from: V, to: V, fov: number) => {
    const cam = app.view.camera;
    cam.position.set(...from); cam.rotation.order = 'YXZ'; cam.up.set(0, 1, 0); cam.lookAt(...to); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  };
  let paper: HTMLCanvasElement | null = null;
  return {
    /** Several pictures on one page: `look.sheet([() => look.hands('smg', { reload: 0.3 }), ...], 3)`. */
    sheet(shots: (() => void)[], cols = 3, warm = 3) {
      const gl = app.view.renderer.domElement, w = innerWidth / cols, h = (w * gl.height) / gl.width;
      paper?.remove(); paper = document.createElement('canvas'); paper.width = innerWidth * 2; paper.height = innerHeight * 2; paper.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99;background:#000';
      const g = paper.getContext('2d')!; g.scale(2, 2);
      shots.forEach((f, i) => { f(); for (let k = 0; k < warm; k++) app.step(0.033); g.drawImage(gl, (i % cols) * w, Math.floor(i / cols) * h, w - 2, h - 2); });
      app.step = () => {}; document.body.append(paper);
    },
    /** Starts a mission without waiting for its title card. */
    async start(id: string) {
      const wait = window.setTimeout; window.setTimeout = ((f: TimerHandler, t?: number) => wait(f, Math.min(t ?? 0, 20))) as typeof window.setTimeout;
      await (app as unknown as { play(id: string, from: null): Promise<void> }).play(id, null); window.setTimeout = wait;
    },
    /** Works in a mission and on the title screen (which shows the city). */
    at(from: V, to: V, fov = 60, o: { gun?: boolean; live?: boolean } = {}) {
      const map = app.game?.map ?? (app as unknown as { backdrop: { update(dt: number, t: number, eye: THREE.Vector3): void } }).backdrop;
      if (app.game) app.game.player.rig.visible = !!o.gun;
      hold((dt) => { aim(from, to, fov); map.update(o.live === false ? 0 : dt, time, app.view.camera.position); });
    },
    show(what: 'cars' | 'guns' | 'people' | 'props' | 'drone' | 'flyers' | 'runner' | CarKind | WeaponId | keyof typeof EXHIBITS, turn = 0.6, zoom = 1, height = 0.35) {
      const scene = new THREE.Scene(), mats = makeMaterials({ wet: 1, rim: 0x1c2a4c }), row: THREE.Object3D[] = [];
      scene.background = new THREE.Color(0x14171f); scene.environment = neonEnvironment(app.view.renderer, 'city'); scene.environmentIntensity = 0.42;
      const key = new THREE.PointLight('#ffd9a8', 60, 30, 1.7), rim = new THREE.PointLight('#58c8ff', 50, 30, 1.7);
      key.position.set(-3, 4, 4); rim.position.set(4, 3, -3.5); scene.add(key, rim, new THREE.HemisphereLight(0x4a62a0, 0x1a0f1c, 1.1));
      // A floor to stand on and one hard light, so shape and shadow can be judged. Guns float.
      const flat = what === 'guns' || what === 'drone' || what === 'pistol' || what === 'smg' || what === 'shotgun' || what === 'rifle' || what === 'mg' || what === 'launcher' || what === 'flyers', sun = new THREE.SpotLight('#fff1de', 420, 40, 0.7, 0.5, 1.8);
      sun.position.set(-5, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; sun.shadow.bias = -0.0004; scene.add(sun, sun.target); if (flat) sun.intensity = 160;
      if (!flat) { const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0x3c424d, roughness: 0.55, metalness: 0 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; scene.add(floor); }
      scene.background = new THREE.Color(0x2a303b);
      let gap = 3, eye = 0.7, size = 1.6;
      const car = (k: CarKind) => carModel(mats, k, { paint: { coupe: 0xc01b24, sedan: 0x18307e, hatch: 0xf0efe9, wedge: 0x20242e, van: 0x8f979f }[k], under: k === 'wedge' ? '#ff2f7d' : k === 'coupe' ? '#35e0ff' : undefined, taxi: k === 'sedan', stripe: k === 'coupe' ? 0xf0f0f0 : undefined });
      const prop = (f: (s: Sculpt) => void) => { const s = new Sculpt(); f(s); return s.build(mats.model); };
      if (what === 'cars') { row.push(...(['coupe', 'sedan', 'hatch', 'wedge', 'van'] as const).map(car)); gap = 3.4; size = 2.4; }
      else if (what === 'people') { row.push(...GUARDS.map((l) => humanoid(mats, l)), humanoid(mats, HEAVY), humanoid(mats, RUNNER), (() => { const m = new Mako(mats, 0, 0, 0, 0); m.update(0.03, { eye: new THREE.Vector3(0, 1.6, -4), line: null, threat: null }); return m.root; })()); gap = 1.05; eye = 0.95; size = 1.05; }
      else if (what === 'runner') { row.push(...[STAND, PROWL, SPRINT, RAISE_A, slash(0, 0.5), slash(0, 1), RAISE_B, slash(1, 0.5)].map((p) => humanoid(mats, RUNNER, p))); gap = 1.15; eye = 0.95; size = 1.05; }
      else if (what === 'guns') { row.push(...WEAPON_ORDER.map((w) => weaponModel(w, mats, false).root)); gap = 0.7; eye = 0; size = 0.3; }
      else if (what === 'props') { row.push(prop((s) => roadBarrier(s, 0, 0, false, 3)), prop((s) => shieldBarrier(s, 0, 0, false)), prop((s) => crate(s, 'case', 0, 0, 0, 1.6, 1.1, 1.2, 0x2f5a4c)), prop((s) => crate(s, 'wood', 0, 0, 0, 1.4, 1.3, 1.4, 0x7a5230)), prop((s) => vendingMachine(s, 0, 0, 0, '#35e0ff', 2)), (() => { let g!: THREE.BufferGeometry; const o = prop((s) => planter(s, 0, 0, 5, (q) => { g = q; })); o.add(new THREE.Mesh(g, foliageMaterial())); return o; })(), prop((s) => motorbike(s, 0, 0, 0, 0.5, 0x8f1420, '#35e0ff'))); gap = 3; size = 2.4; }
      else if (what === 'flyers') { row.push(...(['courier', 'taxi', 'police', 'racer', 'sedan', 'bus', 'hauler'] as FlyerKind[]).map((k) => { const g = new THREE.Group(); g.add(new THREE.Mesh(flyerModel(k), mats.model)); return g; })); gap = 5; eye = 1; size = 4; }
      else if (what === 'drone') { row.push(droneModel(mats)); eye = 0; size = 0.5; }
      else if (what === 'pistol' || what === 'smg' || what === 'shotgun' || what === 'rifle' || what === 'mg' || what === 'launcher') { row.push(weaponModel(what as WeaponId, mats, true).root); eye = 0; size = what === 'mg' || what === 'launcher' ? 0.4 : 0.25; }
      else if (what === 'army' || what === 'power' || EXHIBITS[what]) { const names = EXHIBITS[what] ? [what] : Object.keys(EXHIBITS).filter((k) => EXHIBITS[k].group === what); gap = Math.max(...names.map((k) => EXHIBITS[k].wide)) * 0.8; row.push(...names.map((k) => prop((s) => EXHIBITS[k].draw(s)))); size = gap * 0.55; eye = 1.1; }
      else { row.push(car(what as CarKind)); size = 1.4; }
      row.forEach((o, i) => { o.position.x += (i - (row.length - 1) / 2) * gap; o.rotation.y = turn; scene.add(o); });
      const wide = ((row.length - 1) * gap) / 2 + size, d = (Math.max(wide / app.view.camera.aspect, size) * 2.4) / zoom;
      if (app.game) app.game.player.rig.visible = false;
      app.view.setScene(scene, null, []);
      hold(() => aim([0, eye + d * height, d], [0, eye, 0], 45));
    },
    /** Big things of the valley under the moon: one by name, or all of 'army' or 'power' in a row. From, to; `boxes` shows what is solid. Returns the triangles. */
    night(what: string, from: V = [-7, 1.7, -8], to: V = [0, 1.1, 0], o: { fov?: number; boxes?: boolean; indoor?: boolean } = {}) {
      const names = what === 'army' || what === 'power' ? Object.keys(EXHIBITS).filter((k) => EXHIBITS[k].group === what) : [what], { scene, tris } = nightScene(app.view.renderer, makeMaterials({ wet: 0, rim: 0x1a2c44 }), names, o);
      if (app.game) app.game.player.rig.visible = false; app.view.setScene(scene, null, []); hold(() => aim(from, to, o.fov ?? 50)); return tris;
    },
    /** Your own hands during a mission: `reload` from 0 to 1, `aim` from 0 to 1, or a sprint at some point of a stride. */
    hands(id: WeaponId, o: { reload?: number; aim?: number; sprint?: number; stride?: number; at?: V; yaw?: number; pitch?: number } = {}) {
      const g = app.game!, p = g.player as unknown as Record<string, number>, kit = g.player;
      kit.ammo[id] ??= { mag: id === 'rifle' ? 17 : 6, reserve: 40 }; kit.weapon = id; kit.rig.visible = true;
      if (o.at) kit.pos.set(...o.at);
      kit.yaw = o.yaw ?? kit.yaw; kit.pitch = o.pitch ?? 0;
      hold((dt) => {
        p.swap = p.kickBack = p.recoil = p.thud = 0; p.aim = o.aim ?? 0; p.sprint = o.sprint ?? 0; p.stride = o.stride ?? 0; kit.grounded = true; kit.vel.set(0, 0, o.sprint ? 7 : 0);
        p.reloadLeft = o.reload ? kit.spec.reload * (1 - o.reload) : 0;
        g.map.update(dt, time, kit.eye()); kit.pose(0, app.view.camera, app.save.data.settings, STILL); app.view.camera.updateMatrixWorld(true);
      });
    },
    /** Mako in the city, `share` of the way through a gesture, or saying `text`. `from` is metres in front, to the side, and the height of the camera. */
    mako(o: { act?: Act; share?: number; text?: string; t?: number; from?: V; fov?: number; y?: number; secs?: number } = {}) {
      const g = app.game!, m = g.mako!, [far, side, high] = o.from ?? [1.6, 0, 1.75], yaw = 2.3, p = m.pos, eye = new THREE.Vector3(p.x - Math.sin(yaw) * far + Math.cos(yaw) * side, high, p.z - Math.cos(yaw) * far - Math.sin(yaw) * side);
      g.player.rig.visible = false; m.hold = o.act ? { act: o.act, k: o.share ?? 0.5 } : null; let t = o.t ?? 0;
      hold((dt) => { m.update(dt, { eye, line: o.text ? { text: o.text, t: o.secs === undefined ? t : (t += dt), secs: o.secs ?? 4 } : null, threat: null }); g.map.update(dt, time, eye); aim(eye.toArray() as V, [p.x, o.y ?? 1.5, p.z], o.fov ?? 40); });
    },
    /** The death scene, `t` seconds in and frozen there. The nearest enemy fires, unless `from` says where the shot came from. */
    death(t = 3, o: { at?: V; yaw?: number; from?: V; menu?: boolean } = {}) {
      const g = app.game!, p = g.player; app.step = step;
      if (o.at) p.pos.set(...o.at); if (o.yaw !== undefined) p.yaw = o.yaw;
      app.input.clear(); app.paused = false; for (let i = 0; i < 6; i++) { p.health = 100; step(1 / 60); }
      const e = g.enemies.filter((q) => !q.dead).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0], from = o.from ? { x: o.from[0], y: o.from[1], z: o.from[2] } : e?.pos ?? { x: p.pos.x, y: 0, z: p.pos.z - 9 }; for (const q of g.enemies) if (q.pos.distanceTo(p.pos) < 30) q.alert = true;
      (g as unknown as { wound(n: number, from: unknown, by: string): void }).wound(999, from, e?.kind ?? 'guard');
      const draw = app.view.render; app.view.render = () => {}; for (let k = 0; k < t - 1e-6; k += 1 / 60) step(1 / 60); app.view.render = draw; ui.style.visibility = o.menu === false ? 'hidden' : '';
      app.step = (dt) => app.view.render(dt * 0.001);
    },
    /** A great shot at the nearest guard from `dist` metres, `t` seconds in and frozen there. `from` and `to` say where the player and the guard stand. */
    shot(t = 0.6, o: { from?: V; to?: V; weapon?: 'pistol' | 'smg' | 'rifle'; text?: boolean } = {}) {
      const g = app.game!, p = g.player, k = g as unknown as { featAt: number; showcase(...a: unknown[]): boolean; feat: { t: number } | null }; app.step = step;
      if (o.from) p.pos.set(...o.from); const e = g.enemies.find((q) => !q.dead && q.kind !== 'drone' && o.to) ?? g.enemies.filter((q) => !q.dead && q.kind !== 'drone').sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0] ?? g.spawn('guard', 0, 0);
      if (o.to) e.pos.set(...o.to); const at = e.eye(), eye = p.eye(); e.yaw = Math.atan2(at.x - eye.x, at.z - eye.z) + Math.PI; e.yaw = Math.atan2(-(eye.x - at.x), -(eye.z - at.z)); e.alert = true;
      p.yaw = Math.atan2(-(at.x - eye.x), -(at.z - eye.z)); p.pitch = Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z));
      app.input.clear(); app.paused = false; for (let i = 0; i < 8; i++) { p.health = 100; if (o.to) e.pos.set(...o.to); step(1 / 60); } e.health = 10;
      const from = p.eye(), to = e.eye().add(from.clone().sub(e.eye()).normalize().multiplyScalar(0.12)); k.featAt = -1e9; const ok = k.showcase(e, WEAPONS[o.weapon ?? 'pistol'], from, to, 99); if (!ok) return `no place to see it from, or nearer than it has to be: ${from.distanceTo(to).toFixed(1)} m`;
      const draw = app.view.render; app.view.render = () => {}; for (let i = 0; i < t - 1e-6; i += 1 / 60) step(1 / 60); app.view.render = draw; ui.style.visibility = o.text === false ? 'hidden' : '';
      app.step = (dt) => app.view.render(dt * 0.001); return `${from.distanceTo(to).toFixed(1)} m`;
    },
    off() { if (app.game?.mako) app.game.mako.hold = null; paper?.remove(); ui.style.visibility = ''; app.step = step; },
  };
}
