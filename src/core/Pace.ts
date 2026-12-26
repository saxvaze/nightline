/** A frame later than this is too late for 60 a second. */
const LATE = 19.5;

/**
 * Keeps the game smooth by giving up sharpness, one level at a time, when frames keep coming late.
 * A screen never shows how much time was left over, so going back up is a guess: it is tried after a calm
 * while, and after every wrong guess the next try waits twice as long.
 */
export class Pace {
  /** 0 is full sharpness. */
  level = 0;
  private late = 0;
  private calm = 0;
  private wait = 12;
  private sinceUp = 99;

  constructor(readonly levels: number) {}

  reset() { this.level = 0; this.late = this.calm = 0; this.wait = 12; this.sinceUp = 99; }

  /** Takes the time since the last frame. True when the level has changed. */
  note(ms: number): boolean {
    if (ms > 120) return false; // Loading, or the window was hidden
    const secs = ms / 1000; this.sinceUp += secs;
    // Late frames weigh more than good ones make up for, but a single one is soon forgotten
    if (ms > LATE) { this.late += secs; this.calm = 0; } else { this.late = Math.max(0, this.late - secs * 0.5); this.calm += secs; }
    if (this.late > 0.8 && this.level < this.levels - 1) {
      if (this.sinceUp < 6) this.wait = Math.min(240, this.wait * 2);
      this.level++; this.late = this.calm = 0; return true;
    }
    if (this.level > 0 && this.calm > this.wait) { this.level--; this.late = this.calm = 0; this.sinceUp = 0; return true; }
    return false;
  }
}
