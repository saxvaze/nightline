import type { Object3D } from 'three';
import { buildCity } from '../maps/city';
import { disposeMap, type GameMap } from '../maps/GameMap';
import { MISSIONS, MISSION_LIST } from '../missions';
import { Hud } from '../ui/Hud';
import { el } from '../ui/dom';
import { Menu } from '../ui/Menu';
import { TouchPad } from '../ui/TouchPad';
import { Sound } from './Audio';
import { guess, lower, plainer } from './tuning';
import { FROM_HOME, HANDHELD, fillScreen } from './device';
import { Game } from './Game';
import { Input } from './Input';
import { DEFAULT_SETTINGS, PHONE_SETTINGS, SaveStore, type Progress, type Settings } from './Save';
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
  private pad: TouchPad;
  /** What was used last: a finger or a mouse. */
  private pointer = '';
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
    this.save = new SaveStore(store, HANDHELD ? PHONE_SETTINGS : DEFAULT_SETTINGS);
    this.view = new View(viewHost);
    this.input = new Input(this.view.renderer.domElement);
    this.hud = new Hud(uiHost);
    this.pad = new TouchPad(uiHost, this.input, { pause: () => this.pause() });
    this.menu = new Menu(uiHost, this.save, { touch: () => (this.pointer ? this.pointer !== 'mouse' : HANDHELD), fromHome: FROM_HOME,
      resume: () => void this.resume(), start: (id) => void this.play(id, null), quit: () => this.toTitle(),
      continueSaved: () => { const p = this.save.data.current; if (p) void this.play(p.missionId, p); },
      retry: () => void this.play(this.mission, this.save.data.current),
      settings: (s) => this.applySettings(s), click: () => { this.sound.unlock(); this.sound.ui(); if (HANDHELD && this.pointer !== 'mouse') void fillScreen(); }, // From the first tap in a menu, not only once a mission starts
    });
    this.input.onLockLost = () => this.pause();
    addEventListener('pointerdown', (e) => { this.pointer = e.pointerType; }, true);
    if (HANDHELD) this.forHands(uiHost);
    // Whoever has seen enough gets the menu at once. Not with a click: in a lost fight people are still firing.
    addEventListener('keydown', (e) => { if (e.code === 'Space' && this.input.spaceFires && this.game?.feat) return; /* The next shot must not cut the scene of this one short */ if ((this.game?.last || this.game?.feat || this.game?.scene) && !this.paused && ['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(e.code)) { e.preventDefault(); if (!e.repeat) this.game.hurry(); } });
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && !this.paused) this.game?.hurry(true); });
    addEventListener('keydown', (e) => { if (e.code === 'KeyP' || (e.code === 'Escape' && !document.pointerLockElement)) this.pause(); });
    if (!HANDHELD && this.save.data.settings.auto) this.tune(plainer(this.save.data.settings.quality, guess(this.view.card)));
    this.view.setQuality(this.save.data.settings.quality);
    this.toTitle();
    requestAnimationFrame(this.loop);
  }

  /** What only a phone or tablet needs: the note about turning it, and a way back when it takes the graphics memory away. */
  private forHands(host: HTMLElement) {
    document.documentElement.classList.add('handheld');
    const upright = matchMedia('(orientation: portrait)'), note = el('div', 'turn', el('i'), el('b', '', 'Turn your phone sideways'), el('span', '', 'If nothing happens, switch off its rotation lock.'));
    note.onclick = () => void fillScreen(); host.append(note);
    upright.addEventListener('change', () => { if (upright.matches) this.pause(); });
    // Phones do this to a page in the background. The checkpoint is saved, so loading again loses nothing; but never twice in a row
    this.view.renderer.domElement.addEventListener('webglcontextlost', () => {
      this.pause(); let before = 0; try { before = Number(sessionStorage.getItem('nightline.lost')); sessionStorage.setItem('nightline.lost', String(Date.now())); } catch { return; }
      const again = () => { if (!document.hidden) location.reload(); };
      if (Date.now() - before > 60_000) { again(); document.addEventListener('visibilitychange', again); }
    });
  }

  /** Decides what the game is played with, by what it was started with. */
  private async takeOver(): Promise<boolean> {
    const touch = this.pointer ? this.pointer !== 'mouse' : HANDHELD;
    this.input.touch = touch; this.hud.pad = touch ? this.pad : null; this.pad.show(false);
    if (!touch) return this.input.capture();
    this.input.spaceFires = this.save.data.settings.spaceFires; this.pad.scale(this.save.data.settings.buttons);
    if (HANDHELD) void fillScreen(); // Never waited for: a browser may not answer
    return true;
  }

  /** Sets the picture quality for a player who leaves it to the game. */
  private tune(quality: Settings['quality']) { const s = this.save.data.settings; if (s.quality !== quality) this.save.saveSettings({ ...s, quality }); }

  private applySettings(s: Settings) {
    if (s.auto && !this.save.data.settings.auto) s.quality = HANDHELD ? PHONE_SETTINGS.quality : guess(this.view.card);
    if (s.quality !== this.save.data.settings.quality) this.view.setQuality(s.quality);
    this.save.saveSettings(s);
    this.input.spaceFires = s.spaceFires; this.sound.levels(s.volume, s.music); this.pad.scale(s.buttons);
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
    // Found too slow in the last mission. Changed only here: new shaders in play would stop the picture
    if (this.save.data.settings.auto && this.view.beaten) { this.tune(lower(this.save.data.settings.quality)); this.view.setQuality(this.save.data.settings.quality); }
    const def = make();
    this.menu.loading(def.title, def.brief);
    const { volume, music } = this.save.data.settings;
    this.sound.levels(volume, music);
    // Ask for the mouse now, while the click still counts as permission.
    const captured = this.takeOver();
    await new Promise((r) => setTimeout(r, 60));
    this.game = new Game(this.view, this.input, this.sound, this.save, this.hud, def, from);
    const since = performance.now();
    await this.prepare(this.game);
    // The title and the briefing stay long enough to be read, and the time spent on the shaders counts
    await new Promise((r) => setTimeout(r, Math.max(120, (from ? 500 : 1500) - (performance.now() - since))));
    this.input.lockless = !(await captured);
    this.begin();
  }

  /** Nothing is drawn meanwhile: it would have to wait for every shader in turn. */
  private async prepare(g: Game) { if (this.instant) return; this.busy = true; try { await g.prepare((k) => this.menu.loaded(k)); } finally { this.busy = false; } if (this.game === g) this.view.render(0.016); }
  private busy = false;
  /** For the test bot, which plays without a picture and cannot wait: nothing is prepared for the graphics card. */
  instant = false;

  /** The next step is somewhere else. It is black already, and stays black until the player opens their eyes there. */
  private async travel(g: Game) {
    const { stats, before, time, falls } = g, def = MISSIONS[this.mission](); g.dispose(); this.game = null; this.input.clear();
    this.view.grade.uniforms.uFade.value = 1; this.sound.muffle(true);
    const n = (this.game = new Game(this.view, this.input, this.sound, this.save, this.hud, def, this.save.data.current)); n.stats = stats; n.falls = falls; n.before = before + time;
    if (this.instant) { n.awaken(); return; }
    this.paused = true; await this.prepare(n); if (this.game !== n) return; this.paused = false; n.awaken();
  }

  private begin() {
    this.menu.hide(); this.hud.show(true); this.input.clear(); this.input.active = true; this.paused = false;
    // Esc during loading gives the mouse back to the browser, so do not start a fight without it.
    if (this.input.touch ? HANDHELD && innerHeight > innerWidth : !this.input.lockless && !this.input.captured) this.pause();
  }

  private pause() {
    if (!this.game || this.paused || this.game.over) return;
    if (this.game.last) { this.game.hurry(); return; }
    this.paused = true; this.input.active = false; this.input.free();
    this.sound.quiet(); this.pad.show(false);
    this.menu.pause(this.game.runner.current?.text ?? '');
  }

  private async resume() {
    const g = this.game;
    // Capture can take a second. Hide the menu first, so nothing else can be chosen meanwhile.
    this.menu.hide();
    const captured = await this.takeOver();
    if (!g || this.game !== g) return;
    this.input.lockless = !captured;
    this.begin();
  }

  private finish(g: Game) {
    this.paused = true; this.input.active = false; this.input.free(); this.hud.show(false);
    if (g.over === 'dead') { this.menu.dead(g.runner.current?.text ?? '', g.ending); return; } // The place stays alive behind the menu
    this.sound.quiet();
    const next = g.runner.def.next, n = MISSION_LIST.find((m) => m.id === next);
    this.save.completeMission(g.runner.def.id, next, g.player.save());
    this.menu.complete(g.runner.def.title, n ? { title: n.title } : null, { time: g.before + g.time, ...g.stats });
  }

  /** One frame. Kept public so tests can drive the game without a visible window. */
  step(dt: number) {
    this.time += dt;
    const g = this.game;
    if (g && (!this.paused || g.over === 'dead')) {
      g.update(dt);
      this.input.endFrame();
      if (g.over === 'away') void this.travel(g); else if (g.over && !this.paused) this.finish(g);
    } else if (!g && this.backdrop) {
      const cam = this.view.camera, t = this.time;
      cam.position.set(1.4 + Math.sin(t * 0.07) * 1.6, 1.75 + Math.sin(t * 0.11) * 0.25, 44 - ((t * 0.55) % 26));
      cam.rotation.set(0.07, 0.16 + Math.sin(t * 0.09) * 0.07, 0, 'YXZ');
      if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
      this.backdrop.update(dt, t, cam.position);
    }
    if ((this.game || this.backdrop) && !this.busy) this.view.render(dt);
  }

  private loop = (now: number) => {
    requestAnimationFrame(this.loop);
    if (HANDHELD && now - this.last < 10) return; // A 120 Hz phone would only get hot
    if (this.game && !this.paused && this.game.time > 2) this.view.keepPace(now - this.last); // The first seconds are spent preparing shaders
    // Behind the pause menu nothing moves: four pictures a second are enough to follow the settings, and the computer rests
    if (this.game && this.paused && this.game.over !== 'dead' && now - this.last < 250) return;
    const dt = Math.min(MAX_STEP, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.step(dt);
  };
}
