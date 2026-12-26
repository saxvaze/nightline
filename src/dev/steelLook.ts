import * as THREE from 'three';
import * as army from '../world/army';
import type { Solid } from '../world/forge';
import * as power from '../world/powerStation';
import { neonEnvironment, type Materials } from '../world/materials';
import { Sculpt } from '../world/sculpt';

/** The big things of the valley for `look`: name, how to draw it at 0, 0, its boxes, and how wide a place it needs. */
export interface Exhibit { draw(s: Sculpt): void; solids: Solid[]; wide: number; group: 'army' | 'power'; lamps?: { p: THREE.Vector3; c: string; k?: number }[]; also?: (mats: Materials) => THREE.Object3D }
type P = [string, (s: Sculpt) => void, number, Exhibit['lamps']?, Solid[]?, Exhibit['also']?];
const list = (group: 'army' | 'power', boxes: (name: string) => Solid[], ps: P[]) => ps.map(([name, draw, wide, lamps, solids, also]): [string, Exhibit] => [name, { draw, solids: solids ?? boxes(name), wide, group, lamps: lamps ?? (group === 'army' ? army.LAMPS[name]?.map((l) => ({ p: new THREE.Vector3(...l.at), c: l.color, k: l.power })) : undefined), also }]);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), warm = '#ffc07a';
const POWER: P[] = [
  ['transformer', (s) => power.transformer(s, 0, 0, 0), 5], ['transformerBurnt', (s) => power.transformer(s, 0, 0, 0, { burnt: true }), 5, [], power.solidsOf('transformer', 0, 0, 0)],
  ['turbineSet', (s) => power.turbineSet(s, 0, 0, 0), 6, [{ p: V(-5, 5, -5), c: warm, k: 60 }, { p: V(-5, 5, 4), c: warm, k: 60 }]],
  ['switchboard', (s) => power.switchboard(s, 0, 0, 0), 4, [{ p: V(-1.5, 3.2, -3), c: warm, k: 30 }], undefined, (m) => { const s = new Sculpt(); power.lever(s); const g = s.build(m.model); g.position.set(...power.LEVER.pivot); return g; }],
  ['switchboardOn', (s) => power.switchboard(s, 0, 0, 0), 4, [{ p: V(-1.5, 3.2, -3), c: warm, k: 30 }], power.solidsOf('switchboard', 0, 0, 0), (m) => { const s = new Sculpt(); power.lever(s); const g = s.build(m.model); g.position.set(...power.LEVER.pivot); g.rotation.x = power.LEVER.down; return g; }],
  ['wallRun', (s) => power.wallRun(s, 0, 0, 0, 12), 13, [], power.wallSolids(12)],
  ['gate', (s) => { for (const e of [-1, 1] as const) { power.gatePost(s, e * 3.47, 0, 0, e); power.gateLeaf(s, -e * 3, 0, 0, e); } }, 9, [{ p: V(-3.47, 3.9, 1), c: warm, k: 7 }, { p: V(3.47, 3.9, 1), c: warm, k: 7 }], [...power.solidsOf('gatePost', -3.47, 0, 0), ...power.solidsOf('gatePost', 3.47, 0, 0), ...power.leafSolids(1).map(([x, ...q]): Solid => [x - 3, ...q]), ...power.leafSolids(-1).map(([x, ...q]): Solid => [x + 3, ...q])]],
  ['gateBent', (s) => power.gateBent(s, 0, 0, 0, 1), 5],
  ['hall', (s) => { power.hall(s, 0, 0, 0); power.hallFloor(s, 0, 0, 0); }, 44, [...power.HALL.lamps.map(([x, y, z]) => ({ p: V(x - Math.sign(x) * 0.4, y, z), c: warm, k: 34 })), ...power.HALL.outside.map(([x, y, z]) => ({ p: V(x, y, z + Math.sign(z) * 0.5), c: warm, k: 12 }))], power.hallSolids(), () => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x9fb8c8, transparent: true, opacity: 0.22, roughness: 0.25, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }), power.HALL.panes.length), o = new THREE.Object3D(); power.HALL.panes.forEach(({ p, w, h, along }, i) => { o.position.set(...p); o.rotation.y = along === 'z' ? Math.PI / 2 : 0; o.scale.set(w, h, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.userData.noShadow = true; return m; }],
  ['hallShell', (s) => power.hall(s, 0, 0, 0, { crane: null }), 44, [], power.hallSolids()], ['crane', (s) => power.crane(s, 0, 0, 0), 38, [{ p: V(4, 6, 4), c: warm, k: 60 }], []],
  ['frame', (s) => power.frame(s, 0, 0, 0, 9, 9), 11, [], power.frameSolids(9, 9)], ['breaker', (s) => power.breaker(s, 0, 0, 0), 5],
  ['busbars', (s) => { power.busbars(s, [-6, 3.6, 0], [6, 3.6, 0]); power.cable(s, [-6, 3.6, 0], [-9, 7, 3], 0.6); power.insulator(s, [-9, 7.2, 3], [-9, 8.4, 3]); }, 13, [], power.busSolids([-6, 3.6, 0], [6, 3.6, 0])],
  ['kiosk', (s) => power.kiosk(s, 0, 0, 0), 5, [{ p: V(...power.KIOSK.lamp), c: warm, k: 5 }]], ['pylon', (s) => power.pylon(s, 0, 0, 0, 28), 14, [], power.pylonSolids(28)], ['pylonFar', (s) => power.pylon(s, 0, 0, 0, 28, true), 14, [], []],
  ['coolingFan', (s) => power.coolingFan(s, 0, 0, 0), 4], ['drumRow', (s) => power.drumRow(s, 0, 0, 0), 4], ['cabinetRow', (s) => power.cabinetRow(s, 0, 0, 0), 5, [{ p: V(-1.5, 3, -3), c: warm, k: 22 }]], ['controlDesk', (s) => power.controlDesk(s, 0, 0, 0), 5, [{ p: V(-1.5, 3, -3), c: warm, k: 22 }]],
  ['pipes', (s) => power.pipes(s, 0, 0, 0, 8), 9, [], power.pipeSolids(8)], ['stairs', (s) => power.stairs(s, 0, 0, 0, 1.6), 4, [], power.stairSolids(1.6)],
  ['arcs', (s) => { power.breaker(s, -3, 0, 0); power.transformer(s, 3, 0, 0); }, 12, [], [], () => { const a = new power.Arcs(), t = power.TIPS, eye = new THREE.Vector3(0, 1.7, -9); a.mesh.onBeforeRender = (_r, _s, cam) => { eye.setFromMatrixPosition(cam.matrixWorld); }; const at = (p: [number, number, number], x: number) => V(p[0] + x, p[1], p[2]);
    setInterval(() => { if (Math.random() < 0.2) a.strike(at(t.transformer[0], 3), at(t.breaker[4], -3), 0.5); if (Math.random() < 0.2) a.strike(at(t.transformer[1], 3), at(t.transformer[2], 3), 0.5); if (Math.random() < 0.15) a.strike(at(t.breaker[0], -3), V(-5.5, 0, -2), 0.4); a.update(0.033, eye); a.mesh.visible = true; }, 33); return a.mesh; }],
];
export const EXHIBITS: Record<string, Exhibit> = Object.fromEntries([
  ...list('army', (n) => (army.SOLIDS[n] ? army.solidsOf(n, 0, 0, 0) : []), [['tank', (s) => army.tank(s, 0, 0, 0), 9], ['carrier', (s) => army.carrier(s, 0, 0, 0), 5], ['truckStands', (s) => army.truck(s, 0, 0, 0, 'stands'), 5], ['truckTipped', (s) => army.truck(s, 0, 0, 0, 'tipped'), 6.5], ['scoutCar', (s) => army.scoutCar(s, 0, 0, 0), 4], ...(['sandbags', 'tent', 'watchtower', 'hedgehog', 'lampMast', 'fieldGun', 'wire', 'boom', 'ammoStack', 'fieldDesk', 'brazier'] as const).map((k): P => [k, (s) => army[k](s, 0, 0, 0), { tent: 7, watchtower: 4, boom: 7, sandbags: 4, wire: 4, fieldGun: 4, hedgehog: 3, lampMast: 3, ammoStack: 3.5, fieldDesk: 3, brazier: 2 }[k]]), ['charge', (s) => army.charge(s, 0, 1.2, 0, 0), 2]]),
  ...list('power', (n) => power.solidsOf(n, 0, 0, 0), POWER),
]);

/** Moonlit snow with a dark wood behind it, lit like the mountain. */
export function nightScene(renderer: THREE.WebGLRenderer, mats: Materials, names: string[], o: { boxes?: boolean; indoor?: boolean } = {}): { scene: THREE.Scene; tris: number } {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1c3154); scene.fog = new THREE.FogExp2(0x1c3154, 0.012); scene.environment = neonEnvironment(renderer, 'snow'); scene.environmentIntensity = 0.3;
  const moon = new THREE.DirectionalLight(0xdfe6ff, o.indoor ? 0.35 : 1.5); moon.position.set(-38, 62, 30); moon.castShadow = true; moon.shadow.mapSize.set(4096, 4096); const c = moon.shadow.camera; c.left = c.bottom = -26; c.right = c.top = 26; c.near = 1; c.far = 160; moon.shadow.normalBias = 0.03; moon.shadow.bias = -0.0004;
  scene.add(moon, moon.target, new THREE.HemisphereLight(0x4f74bd, 0x50648c, o.indoor ? 0.4 : 0.72));
  const s = new Sculpt(); const ground = new THREE.PlaneGeometry(240, 240, 80, 80).rotateX(-Math.PI / 2); ground.deleteAttribute('uv'); if (o.indoor) s.add(ground, [0.4, 0, 0, 0.8], 0x34383a); else s.add(ground, [0.76, 0, 0, 0.5], 0xdde6f5);
  const floor = new THREE.Mesh(s.merge(), mats.model); floor.userData.noShadow = true; scene.add(floor);
  if (!o.indoor) for (let i = 0; i < 60; i++) { const a = i * 2.399, d = 34 + ((i * 37) % 30), h = 9 + ((i * 53) % 9), t = new THREE.Mesh(new THREE.ConeGeometry(2.2, h, 7), new THREE.MeshStandardMaterial({ color: 0x16242c, roughness: 1 })); t.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d); t.userData.noShadow = true; scene.add(t); }
  let tris = 0, at = 0; const total = names.reduce((n, k) => n + EXHIBITS[k].wide, 0);
  for (const name of names) {
    const e = EXHIBITS[name], q = new Sculpt(); e.draw(q); const g = q.build(mats.model), x = names.length > 1 ? at + e.wide / 2 - total / 2 : 0; at += e.wide; g.position.x = x; scene.add(g); tris += (g.children[0] as THREE.Mesh).geometry.attributes.position.count / 3;
    for (const l of e.lamps ?? []) { const p = new THREE.PointLight(l.c, l.k ?? 26, 13, 1.7); p.position.copy(l.p).add(new THREE.Vector3(x, 0, 0)); scene.add(p); }
    if (e.also) { const a = e.also(mats); a.position.x += x; scene.add(a); }
    if (o.boxes) for (const [bx, by, bz, w, h, d] of e.solids) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: 0xff2fa0, transparent: true, opacity: 0.28, depthWrite: false })); b.position.set(bx + x, by + h / 2, bz); b.userData.noShadow = true; scene.add(b); const l = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), new THREE.LineBasicMaterial({ color: 0xff70c0 })); l.position.copy(b.position); scene.add(l); }
  }
  return { scene, tris: Math.round(tris) };
}
