import { pageSize } from '../core/device';
import type { StormPhase } from '../maps/storm';
import type { ThunderPhase } from '../maps/thunder';
import type { TidePhase } from '../maps/tide';
import type { Surface } from '../maps/trainRoute';
import { el } from './dom';
import type { TouchPad } from './TouchPad';

export interface HudState {
  health: number; stims: number; mag: number; magSize: number; reserve: number | null; weapon: string;
  /** `mag` is null for a gun that never runs dry. */
  owned: { on: boolean; now: boolean; name: string; mag: number | null; reserve: number | null }[];
  /** Where a heavy weapon points besides the middle, in radians, and whether this one is fed from a belt. */
  drift: { x: number; y: number }; belt: boolean;
  spread: number; aim: number; fov: number; reloading: boolean; detail: string; braced: boolean;
  mark: { x: number; y: number; dist: number; behind: boolean } | null;
  /** The eye is behind a telescope: magnification, metres to what is in the middle, breath left from 0 to 1. */
  glass: { times: number; metres: number | null; air: number; spent: boolean } | null;
}
const SURFACE: Record<Surface, [string, string]> = { snow: ['Open snow', '雪原'], bridge: ['Bridge', '鉄橋'], tunnel: ['Tunnel', '隧道'] };

/** What is etched into the glass of the telescope. The very middle stays open: a dot no larger than a head at 200 m. */
const RETICLE = `<svg viewBox="-100 -100 200 200"><path d="M-99 0H-9M9 0H99M0 9V99M0 -99V-9" class="thin"/><path d="M-99 0H-52M52 0H99M0 52V99" class="thick"/><path d="${[1, 2, 3, 4].map((i) => `M${-1.6 - (i % 2)} ${i * 10}h${3.2 + 2 * (i % 2)}M${i * 10} ${-1.6}v3.2M${-i * 10} ${-1.6}v3.2`).join('')}" class="thin"/><circle r="0.55"/></svg>`;

export class Hud {
  readonly root = el('div', 'hud');
  /** The buttons on the screen, when the game is played with fingers. */
  pad: TouchPad | null = null;
  private cross = el('div', 'cross', el('i'), el('i'), el('i'), el('i'), el('b'));
  private hitEl = el('div', 'hitmark', el('i'), el('i'), el('i'), el('i'));
  private hurtEl = el('div', 'hurt');
  private objText = el('span');
  private objDetail = el('em');
  private obj = el('div', 'objective', el('small', '', 'Objective'), this.objText, this.objDetail);
  private bar = el('i');
  private hp = el('b');
  private stims = el('div', 'stims');
  private mag = el('b');
  private reserve = el('span');
  private gun = el('small');
  private slots = el('div', 'slots');
  private ammo = el('div', 'ammo', this.slots, el('div', 'count', this.mag, this.reserve), this.gun);
  private sub = el('div', 'subtitle');
  private promptText = el('span');
  private promptHow = el('small');
  private promptEl = el('div', 'prompt', el('i', '', el('b', '', 'E')), el('div', '', this.promptText, this.promptHow));
  private toasts = el('div', 'toasts');
  private markText = el('span');
  private markEl = el('div', 'mark', el('i'), this.markText);
  private lineEl = el('div', 'line');
  private cutEl = el('div', 'cuts');
  private glassText = el('span');
  private glassFar = el('b');
  private glassAir = el('i');
  private glassEl = el('div', 'glass');
  private hitLeft = 0;
  private last = '';

  /** What is seen around a great shot: two black bars, and what it was. */
  private reelText = el('div', 'called');
  private reel = el('div', 'reel', el('i'), el('i'), this.reelText);

  constructor(private host: HTMLElement) {
    this.glassEl.innerHTML = RETICLE; this.glassEl.append(this.glassFar, this.glassText, el('div', 'air', this.glassAir));
    this.root.append(this.glassEl, this.cutEl, this.markEl, this.hurtEl, this.cross, this.hitEl, this.obj, this.lineEl, el('div', 'vitals', el('div', 'hp', this.hp, el('div', 'bar', this.bar)), this.stims), this.ammo, this.promptEl, this.sub, this.toasts);
    host.append(this.root, this.reel);
    this.show(false);
  }

  show(on: boolean) { this.root.hidden = !on; this.root.classList.toggle('touch', !!this.pad); this.pad?.show(on); }
  clear() { this.subtitle(null); this.prompt('', 0); this.toasts.replaceChildren(); this.hurtEl.replaceChildren(); this.cutEl.replaceChildren(); this.lineEl.textContent = ''; this.lineEl.className = 'line'; this.last = ''; this.markEl.hidden = true; }

  /** Everything else on the screen steps aside, but stays under the fingers. */
  film(on: boolean) { this.host.classList.toggle('filming', on); this.reelText.replaceChildren(); }
  called(what: string, metres: number) { this.reelText.replaceChildren(el('b', '', what), el('span', '', `${Math.round(metres)} m`)); }

  objective(text: string) {
    this.objText.textContent = text;
    this.obj.classList.remove('fresh'); void this.obj.offsetWidth; this.obj.classList.add('fresh');
  }
  subtitle(l: { who: string; text: string } | null) { this.sub.replaceChildren(...(l ? [el('b', '', l.who), el('span', '', l.text)] : [])); }
  /** Something to do right here. `hold`: the key has to stay down until `k` gets to 1. */
  prompt(text: string, k: number, hold = false) {
    if (this.pad) { this.promptEl.classList.remove('on'); this.pad.prompt(text, hold, k); return; }
    const { classList, style } = this.promptEl; classList.toggle('on', !!text); classList.toggle('busy', k > 0); if (!text) return;
    if (this.promptText.textContent !== text) { this.promptText.textContent = text; this.promptHow.textContent = hold ? 'Hold' : ''; } style.setProperty('--k', k.toFixed(3));
  }
  /** Where the prompt hangs: -1 to 1 across and up the screen. Null: nothing to hang it on, so low in the middle. */
  pin(x: number | null, y: number) { const { style } = this.promptEl; style.left = `${x === null ? 50 : 50 + x * 50}%`; style.top = `${x === null ? 66 : 50 - y * 50}%`; }
  private get brace() { return this.pad ? 'Crouch to brace' : 'Hold C to brace'; }
  toast(text: string) { const t = el('div', '', text); this.toasts.append(t); setTimeout(() => t.remove(), 2600); while (this.toasts.childElementCount > 3) this.toasts.firstElementChild!.remove(); }
  hit(head: boolean, kill: boolean) { this.hitLeft = kill ? 0.3 : 0.14; this.hitEl.className = `hitmark on${head ? ' head' : ''}${kill ? ' kill' : ''}`; }
  /** A knife went across the visor: three long scratches that heal in a moment. They pass beside the middle, never over it. */
  slash() {
    const side = Math.random() < 0.5 ? -1 : 1, cut = (at: number, long: number, wide: number) => { const x = side * (190 + at), y = -30 + at * 0.4, dx = -side * long * 0.42, dy = long; return `M${x} ${y - dy / 2}Q${x + dx * 0.45 + wide} ${y} ${x + dx} ${y + dy / 2}Q${x + dx * 0.45 - wide} ${y} ${x} ${y - dy / 2}Z`; };
    const box = el('i'); box.innerHTML = `<svg viewBox="-500 -280 1000 560" preserveAspectRatio="xMidYMid slice">${[[0, 330, 5], [62, 430, 8], [120, 300, 4]].map(([a, l, w]) => `<path d="${cut(a, l, w + 5)}" class="glow"/><path d="${cut(a, l, w)}"/>`).join('')}</svg>`;
    this.cutEl.append(box); setTimeout(() => box.remove(), 1500); while (this.cutEl.childElementCount > 3) this.cutEl.firstElementChild!.remove();
  }
  hurtFrom(angle: number) { const a = el('i'); a.style.transform = `rotate(${-angle}rad)`; this.hurtEl.append(a); setTimeout(() => a.remove(), 900); while (this.hurtEl.childElementCount > 5) this.hurtEl.firstElementChild!.remove(); }

  /** Train only: what is under the wheels, and what is about to be. */
  line(now: Surface, next: { next: Surface; secs: number } | null) {
    const [en, jp] = SURFACE[next?.next ?? now];
    this.notice(jp, en, next?.secs ?? null);
  }

  /** The departure-board line at the top. With `secs` it counts down to something worth bracing for. */
  notice(jp: string, en: string, secs: number | null) {
    const key = jp + en + (secs === null ? '' : Math.ceil(secs));
    if (key === this.last) return;
    this.last = key;
    this.lineEl.className = `line on${secs !== null ? ' soon' : ''}`;
    this.lineEl.replaceChildren(el('b', '', jp), el('span', '', secs !== null ? `${en} in ${Math.max(1, Math.ceil(secs))}` : en), ...(secs !== null ? [el('em', '', this.brace)] : []));
  }

  /** Takes the line away again. */
  quietLine() { if (!this.last) return; this.last = ''; this.lineEl.className = 'line'; }
  /** Forest only: how far off the player is heard, and whether anybody has pricked up their ears. */
  ear(metres: number, suspected: number, found: boolean) {
    const [jp, en] = found ? ['発見', 'They have found you'] : suspected > 0.05 ? ['気配', 'Somebody heard you'] : metres < 3 ? ['静か', metres < 0.5 ? 'Silent' : 'Quiet'] : metres < 12 ? ['足音', 'Heard close by'] : ['騒音', 'Heard far off'], key = jp + en;
    if (key === this.last) return;
    this.last = key; this.lineEl.className = `line on${!found && suspected > 0.05 ? ' soon' : ''}`; this.lineEl.replaceChildren(el('b', '', jp), el('span', '', en));
  }
  /** Barrier only: the sea. Counts down to a wave. `dry` is how the player stands. */
  tide(phase: TidePhase, left: number, dry: boolean) {
    const secs = Math.max(1, Math.ceil(left)), key = `${phase}${phase === 'soon' ? secs : ''}${dry}`; if (key === this.last) return;
    this.last = key; this.lineEl.className = `line on${phase === 'calm' ? '' : ' soon'}`;
    this.lineEl.replaceChildren(...(phase === 'calm' ? [el('b', '', '荒海'), el('span', '', 'Rough sea')] : [el('b', '', '高波'), el('span', '', phase === 'soon' ? `Wave in ${secs}` : 'Wave'), el('em', '', dry ? 'You are safe here' : 'Get behind a wall')]));
  }
  /** Cedar wood only: when thunder will cover a shot. */
  thunder(phase: ThunderPhase, left: number) {
    const secs = Math.max(1, Math.ceil(left)), key = phase === 'coming' ? phase + secs : phase; if (key === this.last) return;
    this.last = key; this.lineEl.className = `line on${phase === 'quiet' ? '' : ' soon'}`;
    this.lineEl.replaceChildren(...(phase === 'quiet' ? [el('b', '', '静寂'), el('span', '', 'Quiet'), el('em', '', 'They will hear a shot')] : phase === 'coming' ? [el('b', '', '稲光'), el('span', '', `Thunder in ${secs}`), el('em', '', 'Hold your fire')] : [el('b', '', '雷鳴'), el('span', '', 'Fire now'), el('em', '', 'Nobody hears it')]));
  }
  /** Mountain only: the weather. Counts down to a gust, and then to the end of it. */
  storm(phase: StormPhase, left: number) {
    const secs = Math.max(1, Math.ceil(left)), key = phase === 'clear' ? phase : phase + secs;
    if (key === this.last) return;
    this.last = key;
    this.lineEl.className = `line on${phase === 'clear' ? '' : ' soon'}`;
    this.lineEl.replaceChildren(...(phase === 'clear' ? [el('b', '', '晴れ間'), el('span', '', 'Clear')] : phase === 'soon' ? [el('b', '', '吹雪'), el('span', '', `Whiteout in ${secs}`), el('em', '', this.brace)] : [el('b', '', '吹雪'), el('span', '', `Whiteout ${secs}`), el('em', '', 'They see 8 m')]));
  }

  update(dt: number, s: HudState) {
    this.pad?.update(s);
    if (this.hitLeft > 0 && (this.hitLeft -= dt) <= 0) this.hitEl.className = 'hitmark';
    const h = Math.ceil(s.health);
    this.hp.textContent = String(h); this.bar.style.transform = `scaleX(${s.health / 100})`;
    this.root.classList.toggle('low', h <= 35);
    if (this.stims.childElementCount !== s.stims + 1) this.stims.replaceChildren(el('small', '', 'Q'), ...Array.from({ length: s.stims }, () => el('i')));
    this.mag.textContent = s.belt ? '∞' : String(s.mag); this.reserve.textContent = s.belt ? '' : s.reserve === null ? '∞' : String(s.reserve);
    this.gun.textContent = s.reloading ? 'Reloading' : s.weapon;
    this.ammo.classList.toggle('dry', s.mag <= s.magSize * 0.25);
    this.slots.replaceChildren(...s.owned.map((o, i) => (o.on ? el('i', o.now ? 'now' : '', String(i + 1)) : null)).filter((x): x is HTMLElement => !!x));
    const gap = 3 + (Math.tan(s.spread) / Math.tan((s.fov * Math.PI) / 360)) * (pageSize().h / 2);
    const per = pageSize().h / 2 / Math.tan((s.fov * Math.PI) / 360); this.cross.style.translate = s.drift.x || s.drift.y ? `${(Math.tan(s.drift.x) * per).toFixed(1)}px ${(-Math.tan(s.drift.y) * per).toFixed(1)}px` : '';
    this.cross.style.setProperty('--gap', `${gap.toFixed(1)}px`); this.cross.style.opacity = String(1 - s.aim * 0.9);
    const q = s.glass; this.glassEl.classList.toggle('on', !!q); if (q) { this.cross.style.opacity = '0'; this.glassText.textContent = `${q.times}x`; this.glassFar.textContent = q.metres === null ? '--- m' : `${Math.round(q.metres)} m`; this.glassAir.style.transform = `scaleX(${q.air.toFixed(3)})`; this.glassEl.classList.toggle('spent', q.spent); }
    if (this.objDetail.textContent !== s.detail) this.objDetail.textContent = s.detail;
    this.markEl.hidden = !s.mark;
    if (s.mark) {
      const { w, h: y0 } = pageSize(), cx = Math.min(w * 0.93, Math.max(w * 0.07, (s.mark.x * 0.5 + 0.5) * w)), cy = Math.min(y0 * 0.82, Math.max(y0 * 0.14, (0.5 - s.mark.y * 0.5) * y0));
      this.markEl.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`; this.markText.textContent = `${Math.round(s.mark.dist)} m`;
      this.markEl.style.opacity = String(q ? 0 : 1 - s.aim * 0.7);
    }
  }
}
