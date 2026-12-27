/** What the browser says about the thing it runs on. */
export interface Facts { coarse: boolean; touches: number; agent: string; ask: string | null }

/**
 * A phone or a tablet, as opposed to a computer that happens to have a touch screen: its main pointer is a finger.
 * An iPad calls itself a Mac, and with a keyboard case it even claims a fine pointer, but no Mac has a touch screen.
 */
export function isHandheld(f: Facts): boolean {
  if (f.ask === 'phone') return true;
  if (f.ask === 'computer') return false;
  return f.touches > 0 && (f.coarse || (f.touches > 1 && /Macintosh/.test(f.agent)));
}

const facts = (): Facts => ({ coarse: matchMedia('(pointer: coarse)').matches, touches: navigator.maxTouchPoints ?? 0, agent: navigator.userAgent, ask: new URLSearchParams(location.search).get('device') });

/** Decided once, before anything is built. `?device=phone` or `?device=computer` in the address overrules it. */
export const HANDHELD = typeof matchMedia === 'function' && typeof location === 'object' && isHandheld(facts());

/** Fills the screen and keeps it sideways, where the browser can. An iPhone can do neither, except from the home screen. */
export async function fillScreen() {
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try { if (!document.fullscreenElement) await (root.requestFullscreen?.({ navigationUI: 'hide' }) ?? root.webkitRequestFullscreen?.()); } catch { /* Refused: play in the window */ }
  try { await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'); } catch { /* The note on turning the phone does it instead */ }
}
/** An iPhone, in Safari and in Chrome alike: the only way to a full screen is the home screen. */
export const FROM_HOME = typeof navigator === 'object' && HANDHELD && !document.documentElement.requestFullscreen && !('webkitRequestFullscreen' in document.documentElement) && !(navigator as Navigator & { standalone?: boolean }).standalone;

/** Started from the home screen of an iPhone or iPad. */
const ON_ITS_OWN = typeof navigator === 'object' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
/** Turned sideways there, iOS goes on reporting a page that is a status bar too low. Only `100lvh` tells the truth, so the style sheet uses it and this measures the result. */
if (ON_ITS_OWN) document.documentElement.classList.add('alone');
export function pageSize(): { w: number; h: number } {
  const page = ON_ITS_OWN ? document.getElementById('view') : null;
  return page ? { w: page.clientWidth, h: page.clientHeight } : { w: innerWidth, h: innerHeight };
}
