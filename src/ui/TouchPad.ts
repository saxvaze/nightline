import type { Action, Input } from '../core/Input';
import { STICK, lookGain, past, stickOf } from '../core/touch';
import { el } from './dom';
import type { HudState } from './Hud';

/** Line drawings, 24 by 24. */
const ICONS = {
  fire: '<path d="M8.5 21.5v-10c0-4 1.6-7 3.5-9 1.9 2 3.5 5 3.5 9v10z" fill="currentColor"/><path d="M8 17.5h8" stroke="#14100a"/>',
  aim: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  jump: '<path d="M5 13l7-7 7 7M5 20l7-7 7 7"/>',
  crouch: '<path d="M5 5l7 7 7-7"/><path d="M4 19h16"/>',
  reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path d="M20 2.6v4.6h-4.6"/>',
  stim: '<path d="M12 4v16M4 12h16"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  run: '<path d="M6 15l6-6 6 6"/><path d="M6 21l6-6 6 6"/><path d="M6 9l6-6 6 6"/>',
};
type Icon = keyof typeof ICONS;
const icon = (n: Icon) => { const s = el('i'); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`; return s; };

type Key = 'fire' | 'aim' | 'jump' | 'crouch' | 'reload' | 'stim' | 'use' | 'pause' | 'weapon1' | 'weapon2' | 'weapon3' | 'weapon4';
/** Share of the width that belongs to the left thumb, and how high up the stick may be taken. */
const LEFT = 0.42, TOP = 0.2;
interface Finger { key: Key | null; stick: boolean; x0: number; y0: number; x: number; y: number; t: number; out: [number, number] }

/**
 * Two thumbs: the left one walks with a stick that appears where it comes down, the right one turns the view by
 * swiping. A finger that comes down on a button on the right goes on turning the view, so one thumb aims and fires.
 */
export class TouchPad {
  readonly root = el('div', 'pad');
  private fingers = new Map<number, Finger>();
  private base = el('div', 'stick', el('b'), el('span', '', icon('run')));
  private keys = {} as Record<Key, HTMLElement>;
  private useText = el('span');
  private useBar = el('u');
  private stims = el('em');
  private row!: HTMLElement;
  private cards: { root: HTMLElement; name: HTMLElement; count: HTMLElement }[] = [];
  private hintMove = el('p', 'hint move', 'Drag to walk');
  private hintLook = el('p', 'hint look', 'Swipe to look');
  private locked = false;
  private crouched = false;
  private aiming = false;
  private moved = { walk: 0, look: 0 };

  constructor(host: HTMLElement, private input: Input, private act: { pause(): void }) {
    const key = (k: Key, label: string, ...inside: Node[]) => { const b = el('div', `key ${k}`, ...inside); b.dataset.key = k; b.setAttribute('role', 'button'); b.setAttribute('aria-label', label); this.keys[k] = b; return b; };
    const cards = (this.row = el('div', 'cards')); for (const k of ['weapon1', 'weapon2', 'weapon3', 'weapon4'] as const) { const name = el('small'), count = el('b'), root = key(k, 'Weapon', name, count); this.cards.push({ root, name, count }); cards.append(root); }
    this.root.append(this.base, this.hintMove, this.hintLook, cards, key('fire', 'Fire', icon('fire')), key('aim', 'Aim', icon('aim')), key('jump', 'Jump', icon('jump')), key('crouch', 'Crouch', icon('crouch')), key('reload', 'Reload', icon('reload')), key('stim', 'Med stim', icon('stim'), this.stims), key('use', 'Use', this.useText, this.useBar), key('pause', 'Pause', icon('pause')));
    this.keys.use.hidden = true; host.append(this.root); this.show(false);
    const on = (n: string, f: (e: TouchEvent) => void) => this.root.addEventListener(n, (e) => { e.preventDefault(); f(e as TouchEvent); }, { passive: false });
    on('touchstart', (e) => { for (const t of e.changedTouches) this.down(t, e.timeStamp); });
    on('touchmove', (e) => { for (const t of e.changedTouches) this.move(t, e.timeStamp); });
    on('touchend', (e) => { for (const t of e.changedTouches) this.up(t.identifier, true); });
    on('touchcancel', (e) => { for (const t of e.changedTouches) this.up(t.identifier, false); });
  }

  show(on: boolean) { this.root.hidden = !on; this.clear(); }
  scale(k: number) { this.root.style.setProperty('--size', String(k)); }

  /** Forgets every finger, for example when the game is paused. */
  clear() {
    this.fingers.clear(); this.locked = this.crouched = this.aiming = false; this.walk(0, 0, false); this.rest();
    for (const k of Object.values(this.keys)) k.classList.remove('on');
  }

  private rest() { this.base.className = 'stick'; this.base.style.transform = ''; (this.base.firstElementChild as HTMLElement).style.transform = ''; }
  private walk(x: number, y: number, run: boolean) { this.input.moveX = x; this.input.moveY = y; if (run !== this.input.is('sprint')) if (run) this.input.press('sprint'); else this.input.release('sprint'); }

  private down(t: Touch, time: number) {
    const key = ((t.target as Element).closest?.('[data-key]') as HTMLElement | null)?.dataset.key as Key | undefined ?? null, f: Finger = { key, stick: false, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, t: time, out: [0, 0] };
    const taken = [...this.fingers.values()].some((q) => q.stick);
    if (!key && t.clientX < innerWidth * LEFT) {
      if (taken || t.clientY < innerHeight * TOP) return;
      f.stick = true; this.locked = false; this.walk(0, 0, false);
      this.base.className = 'stick held'; this.base.style.transform = `translate(${t.clientX}px, ${t.clientY}px)`;
    }
    this.fingers.set(t.identifier, f);
    if (key) this.tap(key);
  }

  private tap(key: Key) {
    const { input } = this, set = (a: Action, on: boolean) => { if (on) input.press(a); else input.release(a); };
    if (key === 'pause') { this.act.pause(); return; }
    this.keys[key].classList.add('on');
    if (key === 'aim') { this.aiming = !this.aiming; set('aim', this.aiming); if (this.aiming) this.unlock(); }
    else if (key === 'crouch') { this.crouched = !this.crouched; set('crouch', this.crouched); if (this.crouched) this.unlock(); }
    else if (key === 'jump' && this.crouched) { this.crouched = false; input.release('crouch'); } // Up first, as from any crouch
    else input.press(key);
  }
  private unlock() { if (this.locked) { this.locked = false; this.walk(0, 0, false); this.rest(); } }

  private move(t: Touch, time: number) {
    const f = this.fingers.get(t.identifier); if (!f) return;
    const dx = t.clientX - f.x, dy = t.clientY - f.y, secs = Math.max(0.004, (time - f.t) / 1000); f.x = t.clientX; f.y = t.clientY; f.t = time;
    if (f.stick) {
      const s = stickOf(f.x - f.x0, f.y - f.y0), far = Math.hypot(f.x - f.x0, f.y - f.y0), k = Math.min(1, STICK / (far || 1));
      this.walk(s.x, s.y, s.run); this.base.classList.toggle('run', s.run); this.base.classList.toggle('lock', s.lock);
      (this.base.firstElementChild as HTMLElement).style.transform = `translate(${(f.x - f.x0) * k}px, ${(f.y - f.y0) * k}px)`;
      if ((this.moved.walk += Math.hypot(dx, dy)) > 20) this.hintMove.classList.add('done');
      return;
    }
    if (f.key?.startsWith('weapon') || f.key === 'pause') return;
    // Only what goes beyond a little slack counts on a button, and it counts from there on without a jump
    const out = past(f.x - f.x0, f.y - f.y0, f.key === null ? 0 : f.key === 'fire' ? 3 : 10), gain = lookGain(Math.hypot(dx, dy) / secs);
    this.input.lookX += (out[0] - f.out[0]) * gain; this.input.lookY += (out[1] - f.out[1]) * gain; f.out = out;
    if ((this.moved.look += Math.hypot(dx, dy)) > 60) this.hintLook.classList.add('done');
  }

  private up(id: number, meant: boolean) {
    const f = this.fingers.get(id); if (!f) return; this.fingers.delete(id);
    if (f.stick) {
      if (meant && stickOf(f.x - f.x0, f.y - f.y0).lock) { this.locked = true; this.aiming = this.crouched = false; this.input.release('aim'); this.input.release('crouch'); this.walk(0, 1, true); this.rest(); this.base.classList.add('locked'); } else { this.walk(0, 0, false); this.rest(); }
      return;
    }
    if (!f.key || f.key === 'pause') return;
    this.keys[f.key].classList.remove('on');
    if (f.key !== 'aim' && f.key !== 'crouch' && ![...this.fingers.values()].some((q) => q.key === f.key)) this.input.release(f.key);
  }

  /** What can be used here, or an empty text. `k` is how far along it is. */
  prompt(text: string, hold: boolean, k: number) {
    this.keys.use.hidden = !text; if (!text) { this.input.release('use'); return; }
    const all = hold ? `Hold: ${text}` : text; if (this.useText.textContent !== all) this.useText.textContent = all;
    this.useBar.style.transform = `scaleX(${k})`;
  }

  update(s: HudState) {
    const text = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
    this.keys.aim.classList.toggle('set', this.aiming); this.keys.crouch.classList.toggle('set', this.crouched);
    this.keys.reload.classList.toggle('off', s.mag >= s.magSize || s.reserve === 0); this.keys.reload.classList.toggle('want', s.mag <= s.magSize * 0.25 && !s.reloading && s.reserve !== 0);
    this.keys.stim.classList.toggle('off', !s.stims); this.keys.stim.classList.toggle('want', s.stims > 0 && s.health <= 35); text(this.stims, String(s.stims));
    this.row.classList.toggle('four', s.owned.length > 3 && s.owned.every((o) => o.on)); // Four have to fit between the thumbs
    this.cards.forEach((c, i) => { if (i >= s.owned.length) c.root.hidden = true; });
    s.owned.forEach((o, i) => {
      const c = this.cards[i]; c.root.hidden = !o.on; if (!o.on) return;
      c.root.classList.toggle('set', o.now); c.root.classList.toggle('dry', o.now && s.mag <= s.magSize * 0.25);
      text(c.name, o.now && s.reloading ? 'Reloading' : o.name); text(c.count, o.mag === null ? '∞' : `${o.mag} / ${o.reserve === null ? '∞' : o.reserve}`);
    });
  }
}
