import type { Object3D } from 'three';
import { buildCity } from '../maps/city';
import { disposeMap, type GameMap } from '../maps/GameMap';
import { MISSIONS, MISSION_LIST } from '../missions';
import { Hud } from '../ui/Hud';
import { Menu } from '../ui/Menu';
import { Sound } from './Audio';
import { Game } from './Game';
import { Input } from './Input';
import { SaveStore, type Progress, type Settings } from './Save';
import { View } from './View';

const MAX_STEP = 1 / 20;

/** Title screen, pause, loading, and handing over from one mission to the next. */
export class App {
  readonly view: View;
  readonly input: Input;
  readonly sound = new Sound();
  readonly save: SaveStore;
  readonly hud: Hud;
  readonly menu: Menu;
  game: Game | null = null;
  paused = true;
  private backdrop: GameMap | null = null;
  private mission = '';
  private last = 0;
  private time = 0;

  constructor(viewHost: HTMLElement, uiHost: HTMLElement) {
    // Merely touching localStorage can throw when a browser blocks it.
    let store: Pick<Storage, 'getItem' | 'setItem'>;
    try { store = localStorage; } catch { store = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }; }
    this.save = new SaveStore(store);
    this.view = new View(viewHost);
    this.input = new Input(this.view.renderer.domElement);
    this.hud = new Hud(uiHost);
    this.menu = new Menu(uiHost, this.save, {
      resume: () => void this.resume(), start: (id) => void this.play(id, null), quit: () => this.toTitle(),
      continueSaved: () => { const p = this.save.data.current; if (p) void this.play(p.missionId, p); },
      retry: () => void this.play(this.mission, this.save.data.current),
      settings: (s) => this.applySettings(s), click: () => { this.sound.unlock(); this.sound.ui(); },
    });
    this.input.onLockLost = () => this.pause();
    addEventListener('keydown', (e) => { if (e.code === 'KeyP' || (e.code === 'Escape' && !document.pointerLockElement)) this.pause(); });
    this.view.setQuality(this.save.data.settings.quality);
    this.toTitle();
    requestAnimationFrame(this.loop);
  }

  private applySettings(s: Settings) {
    if (s.quality !== this.save.data.settings.quality) this.view.setQuality(s.quality);
    this.save.saveSettings(s);
    this.sound.levels(s.volume, s.music);
  }

  private toTitle() {
    this.leaveGame();
    this.backdrop = buildCity(this.view.renderer);
    this.view.setScene(this.backdrop.scene, this.backdrop.mirror, this.backdrop.unmirrored as Object3D[]);
    this.view.grade.uniforms.uTint.value.set(...this.backdrop.tint);
    for (const k of ['uHurt', 'uLow', 'uJolt', 'uFade']) this.view.grade.uniforms[k].value = 0;
    this.menu.title();
  }

  private leaveGame() {
    this.input.active = false; this.input.free(); this.paused = true;
    this.hud.show(false);
    this.game?.dispose(); this.game = null;
    if (this.backdrop) disposeMap(this.backdrop, this.view.renderer);
    this.backdrop = null;
  }

  private async play(id: string, from: Progress | null) {
    const make = MISSIONS[id];
    if (!make) { this.toTitle(); return; }
    this.leaveGame();
    this.mission = id;
    const def = make();
    this.menu.loading(def.title, def.brief);
    const { volume, music } = this.save.data.settings;
    this.sound.levels(volume, music);
    // Ask for the mouse now, while the click still counts as permission.
    const captured = this.input.capture();
    await new Promise((r) => setTimeout(r, 60));
    this.game = new Game(this.view, this.input, this.sound, this.save, this.hud, def, from);
    this.view.render(0.016);
    await new Promise((r) => setTimeout(r, from ? 500 : 1500));
    this.input.lockless = !(await captured);
    this.hud.show(true);
    this.begin();
  }

  private begin() {
    this.menu.hide(); this.input.clear(); this.input.active = true; this.paused = false;
    // Esc during loading gives the mouse back to the browser, so do not start a fight without it.
    if (!this.input.lockless && !this.input.captured) this.pause();
  }

  private pause() {
    if (!this.game || this.paused || this.game.over) return;
    this.paused = true; this.input.active = false; this.input.free();
    this.sound.quiet();
    this.menu.pause(this.game.runner.current?.text ?? '');
  }

  private async resume() {
    const g = this.game;
    // Capture can take a second. Hide the menu first, so nothing else can be chosen meanwhile.
    this.menu.hide();
    const captured = await this.input.capture();
    if (!g || this.game !== g) return;
    this.input.lockless = !captured;
    this.begin();
  }

  private finish(g: Game) {
    this.paused = true; this.input.active = false; this.input.free(); this.sound.quiet(); this.hud.show(false);
    if (g.over === 'dead') { this.menu.dead(g.runner.current?.text ?? ''); return; }
    const next = g.runner.def.next, n = MISSION_LIST.find((m) => m.id === next);
    this.save.completeMission(g.runner.def.id, next, g.player.save());
    this.menu.complete(g.runner.def.title, n ? { title: n.title } : null, { time: g.time, ...g.stats });
  }

  /** One frame. Kept public so tests can drive the game without a visible window. */
  step(dt: number) {
    this.time += dt;
    const g = this.game;
    if (g && !this.paused) {
      g.update(dt);
      this.input.endFrame();
      if (g.over) this.finish(g);
    } else if (!g && this.backdrop) {
      const cam = this.view.camera, t = this.time;
      cam.position.set(1.4 + Math.sin(t * 0.07) * 1.6, 1.75 + Math.sin(t * 0.11) * 0.25, 44 - ((t * 0.55) % 26));
      cam.rotation.set(0.07, 0.16 + Math.sin(t * 0.09) * 0.07, 0, 'YXZ');
      if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
      this.backdrop.update(dt, t, cam.position);
    }
    if (g || this.backdrop) this.view.render(dt);
  }

  private loop = (now: number) => {
    requestAnimationFrame(this.loop);
    if (this.game && !this.paused && this.game.time > 2) this.view.keepPace(now - this.last); // The first seconds are spent preparing shaders
    const dt = Math.min(MAX_STEP, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.step(dt);
  };
}
