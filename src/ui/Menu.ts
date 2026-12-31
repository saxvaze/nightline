import { type SaveStore, type Settings } from '../core/Save';
import { MISSION_LIST } from '../missions';
import { el } from './dom';

export interface MenuActions {
  resume(): void; start(mission: string): void; continueSaved(): void; retry(): void; quit(): void;
  settings(s: Settings): void; click(): void;
  /** Is the game played with fingers? */
  touch(): boolean;
  /** Only the home screen gives this phone a full screen. */
  fromHome: boolean;
}
interface Row { time: string; name: string; note?: string; mark?: string; go?: () => void; hot?: boolean }

/** All menus share one idea: the departure board of the last train. */
export class Menu {
  readonly root = el('div', 'menu');
  constructor(host: HTMLElement, private save: SaveStore, private act: MenuActions) { host.append(this.root); }

  get open() { return !this.root.hidden; }
  hide() { this.root.hidden = true; this.root.replaceChildren(); }

  private show(cls: string, ...parts: (Node | null)[]) {
    this.root.hidden = false; this.root.className = `menu ${cls}`;
    this.root.replaceChildren(...parts.filter((p): p is Node => !!p));
    if (!this.act.touch()) this.root.querySelector<HTMLElement>('button.hot, button')?.focus({ preventScroll: true });
  }

  private board(rows: Row[], head = ['Dep.', 'Destination', 'Remarks']): HTMLElement {
    const b = el('div', 'board', el('div', 'head', ...head.map((h) => el('span', '', h))));
    rows.forEach((r, i) => {
      const row = el('button', r.hot ? 'hot' : '', el('span', 't', r.time), el('span', 'n', r.name, r.note ? el('small', '', r.note) : null), el('span', 'm', r.mark ?? ''));
      row.type = 'button'; row.disabled = !r.go; row.style.setProperty('--i', String(i));
      row.onclick = () => { this.act.click(); r.go?.(); };
      b.append(row);
    });
    return b;
  }

  title() {
    const { current } = this.save.data, m = current && MISSION_LIST.find((x) => x.id === current.missionId);
    const step = m?.objectives[Math.min(current!.checkpoint, m.objectives.length - 1)];
    const rows: Row[] = [];
    if (m && step) rows.push({ time: 'Now', name: 'Continue', note: `${m.title}: ${step.text}`, mark: 'Boarding', hot: true, go: () => this.act.continueSaved() });
    rows.push({ time: '23:40', name: 'New game', note: m ? 'Starts the story again from the beginning' : undefined, mark: m ? '' : 'Boarding', hot: !m, go: () => (m ? this.confirmNew(m.title) : this.act.start(MISSION_LIST[0].id)) });
    rows.push({ time: '', name: 'Missions', go: () => this.missions() }, { time: '', name: 'Settings', go: () => this.settings(() => this.title()) }, { time: '', name: 'Controls', go: () => this.controls(() => this.title()) });
    if (this.act.fromHome) rows.push({ time: '', name: 'Full screen', go: () => this.fullScreen() });
    this.show('title', el('header', '', el('h1', '', 'Nightline'), el('p', '', '夜行  Last train north')), this.board(rows),
      this.save.persistent ? null : el('p', 'warn', 'This browser is blocking storage, so progress will be lost when you close the tab.'));
  }

  /** An iPhone shows a page without its address bar only when it was started from the home screen. */
  private fullScreen() {
    const steps: [string, string][] = [['1', 'Tap Share. In Chrome it is in the address bar, in Safari in the toolbar or behind the three dots'], ['2', 'Choose Add to Home Screen. It may be further down, or under More'], ['3', 'Start Nightline from its new icon'], ['Note', 'Your place does not move there. Every mission can be started from the list']];
    this.show('title', el('header', '', el('h2', '', 'Full screen'), el('p', '', 'iPhones allow it from the home screen only.')), el('dl', 'keys steps', ...steps.map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v)))), this.board([{ time: '', name: 'Back', hot: true, go: () => this.title() }], ['', '', '']));
  }

  private confirmNew(title: string) {
    this.show('title', el('header', '', el('h2', '', 'Start again?'), el('p', '', `Your place in ${title} will be replaced.`)),
      this.board([{ time: '', name: 'Keep my place', hot: true, go: () => this.title() }, { time: '', name: 'Start again', go: () => this.act.start(MISSION_LIST[0].id) }], ['', 'Choose', '']));
  }

  private missions() {
    const { completed } = this.save.data;
    this.show('title', el('header', '', el('h2', '', 'Missions'), el('p', '', 'Starting a mission replaces your current checkpoint.')), this.board([
      ...MISSION_LIST.map((m, i) => ({ time: `${i + 1}`, name: m.title, note: m.brief, mark: completed.includes(m.id) ? 'Complete' : { city: 'City', skyline: 'Roofs', train: 'Train', mountain: 'Mountain', valley: 'Forest', range: 'Range', breakwater: 'Sea', cedar: 'Wood' }[m.map], go: () => this.act.start(m.id) })),
      { time: '', name: 'Back', go: () => this.title() }], ['No.', 'Mission', 'Status']));
  }

  pause(objective: string) {
    this.show('pause', el('header', '', el('h2', '', 'Paused'), el('p', '', objective)), this.board([
      { time: '', name: 'Resume', hot: true, go: () => this.act.resume() },
      { time: '', name: 'Restart from checkpoint', go: () => this.act.retry() },
      { time: '', name: 'Settings', go: () => this.settings(() => this.pause(objective)) },
      { time: '', name: 'Controls', go: () => this.controls(() => this.pause(objective)) },
      { time: '', name: 'Quit to title', note: 'Your last checkpoint is saved', go: () => this.act.quit() }], ['', 'Choose', '']));
  }

  dead(objective: string, how: string) {
    this.show('dead', el('header', '', el('h2', '', 'You missed the train'), el('p', 'how', how), el('p', '', objective)), this.board([
      { time: '', name: 'Try again', note: 'From the last checkpoint', hot: true, go: () => this.act.retry() }, { time: '', name: 'Quit to title', go: () => this.act.quit() }], ['', 'Choose', '']));
  }

  complete(title: string, next: { title: string } | null, s: { time: number; kills: number; shots: number; hits: number }) {
    const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0, mins = `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`;
    this.show('complete', el('header', '', el('h2', '', `${title} complete`), el('p', '', next ? 'Progress saved.' : 'That is the end of the line for now. Progress saved.')),
      el('dl', 'stats', ...[['Time', mins], ['Enemies', String(s.kills)], ['Accuracy', `${acc}%`]].map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v)))),
      this.board([...(next ? [{ time: '23:40', name: next.title, note: 'Next mission', mark: 'Boarding', hot: true, go: () => this.act.continueSaved() }] : []), { time: '', name: 'Quit to title', hot: !next, go: () => this.act.quit() }]));
  }

  loading(title: string, brief: string) { this.bar = el('b'); this.show('loading', el('header', '', el('h2', '', title), el('p', '', brief), el('i', 'line', this.bar))); this.loaded(0); }
  /** How much of the place is ready, 0 to 1. */
  loaded(share: number) { this.bar?.style.setProperty('scale', `${share} 1`); }
  private bar: HTMLElement | null = null;

  private controls(back: () => void) {
    const space = this.save.data.settings.spaceFires;
    const keys: [string, string][] = [['W A S D', 'Move'], ['Mouse', 'Look'], ['Left click', space ? 'Fire. The spacebar fires too' : 'Fire'], ['Right click', 'Aim'], ['Shift', 'Sprint'], ['C', 'Crouch, and brace on the train or in wind'], [space ? 'V' : 'Space or V', 'Jump'], ['R', 'Reload'], ['E', 'Use'], ['Q', 'Med stim'], ['1 2 3 4, wheel', 'Change weapon'], ['Through a scope', 'Wheel: zoom. Shift: hold your breath'], ['Esc', 'Pause']];
    const touch: [string, string][] = [['Left thumb', 'Drag to walk. All the way up to run'], ['Keep running', 'Drag up to the arrows, let go'], ['Right thumb', 'Swipe to look'], ['Fire', 'Hold. Keep swiping to aim'], ['Aim', 'Tap on, tap off'], ['Crouch', 'Tap on, tap off. Braces on the train or in wind'], ['Jump', 'Tap. Also gets you up from a crouch'], ['Bottom row', 'Change weapon']];
    this.show('title', el('header', '', el('h2', '', 'Controls')), el('dl', 'keys', ...(this.act.touch() ? touch : keys).map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v)))), this.board([{ time: '', name: 'Back', hot: true, go: back }], ['', '', '']));
  }

  private settings(back: () => void) {
    const s = { ...this.save.data.settings }, apply = () => this.act.settings(s);
    const slider = (label: string, key: 'sensitivity' | 'touchSpeed' | 'buttons' | 'fov' | 'volume' | 'music' | 'shake', min: number, max: number, step: number, show: (v: number) => string, note?: string) => {
      const out = el('output', '', show(s[key])), input = el('input');
      input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(s[key]);
      input.oninput = () => { s[key] = Number(input.value); out.textContent = show(s[key]); apply(); };
      return el('label', '', el('span', '', label, note ? el('small', '', note) : null), input, out);
    };
    const toggle = (label: string, key: 'invertY' | 'easy' | 'aimHelp' | 'autoFire' | 'showShots' | 'spaceFires', note?: string) => {
      const input = el('input'); input.type = 'checkbox'; input.checked = s[key]; input.onchange = () => { s[key] = input.checked; apply(); };
      return el('label', '', el('span', '', label, note ? el('small', '', note) : null), input, el('output'));
    };
    const thumbs = this.act.touch(), pct = (v: number) => `${Math.round(v * 100)}%`;
    const quality = el('select'); for (const q of ['automatic', 'low', 'medium', 'high'] as const) { const o = el('option', '', q[0].toUpperCase() + q.slice(1)); o.value = q; quality.append(o); }
    quality.value = s.auto ? 'automatic' : s.quality; quality.onchange = () => { s.auto = quality.value === 'automatic'; if (!s.auto) s.quality = quality.value as Settings['quality']; apply(); };
    this.show('title', el('header', '', el('h2', '', 'Settings')), el('form', 'settings',
      ...(thumbs ? [slider('Look speed', 'touchSpeed', 0.3, 2.5, 0.05, (v) => v.toFixed(2)), toggle('Aim help', 'aimHelp', 'Slows the swipe on an enemy and leans towards them'), toggle('Fire by itself', 'autoFire', 'Shoots while an enemy is in your sight'), slider('Button size', 'buttons', 0.8, 1.3, 0.05, pct)] : [slider('Mouse speed', 'sensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2)), toggle('Use spacebar for shooting', 'spaceFires', 'For a trackpad: aim with two fingers, fire with the spacebar. Jump is then V')]),
      slider('Field of view', 'fov', 50, 105, 1, (v) => `${v}°`),
      slider('Shake', 'shake', 0, 1, 0.05, pct, 'Running, the train and wind. Turn down if it makes you feel sick'), slider('Volume', 'volume', 0, 1, 0.05, pct), slider('Music', 'music', 0, 1, 0.05, pct),
      el('label', '', el('span', '', 'Picture quality'), quality, el('output')), toggle('Headshot animation', 'showShots', 'Now and then, a long headshot in slow motion. Untick it and the game never stops for one'), toggle('Easier fights', 'easy', 'Enemies miss more and hurt less'), toggle(thumbs ? 'Invert up and down' : 'Invert mouse', 'invertY')),
      this.board([{ time: '', name: 'Back', hot: true, go: back }, { time: '', name: 'Reset settings', go: () => { this.act.settings({ ...this.save.defaults }); this.settings(back); } }], ['', '', '']));
  }
}
