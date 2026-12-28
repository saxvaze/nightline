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

  /** What counts as late. Longer once the phone turns out to show no more than 30 pictures a second. */
  private limit = LATE;
  private steady = 0;
  /** Even the plainest level is too slow here: seconds of late frames there. */
  private spent = 0;
  /** No loss of sharpness helps this computer. It needs a plainer picture altogether. */
  get beaten() { return this.spent > 4; }

  /** `saver`: this may be a phone that holds itself to 30 a second to save its battery. No loss of sharpness helps there. */
  constructor(readonly levels: number, private saver = false) {}

  reset() { this.spent = 0; this.limit = LATE; this.steady = 0; this.level = 0; this.late = this.calm = 0; this.wait = 12; this.sinceUp = 99; }

  /** Takes the time since the last frame. True when the level has changed. */
  note(ms: number): boolean {
    if (ms > 120) return false; // Loading, or the window was hidden
    const secs = ms / 1000; this.sinceUp += secs;
    // Late frames weigh more than good ones make up for, but a single one is soon forgotten
    if (ms > this.limit) { this.late += secs; this.calm = 0; } else { this.late = Math.max(0, this.late - secs * 0.5); this.calm += secs; }
    if (this.saver && this.limit === LATE && this.level === this.levels - 1) {
      this.steady = ms > 31 && ms < 36 ? this.steady + secs : Math.max(0, this.steady - secs * 4);
      if (this.steady > 3) { this.limit = 40; this.level = 0; this.late = this.calm = 0; return true; } // Even the plainest picture comes at exactly this rate
    }
    if (this.level === this.levels - 1) this.spent = ms > this.limit ? this.spent + secs : Math.max(0, this.spent - secs * 0.5);
    if (this.late > 0.8 && this.level < this.levels - 1) {
      if (this.sinceUp < 6) this.wait = Math.min(240, this.wait * 2);
      this.level++; this.late = this.calm = 0; return true;
    }
    if (this.level > 0 && this.calm > this.wait) { this.level--; this.late = this.calm = 0; this.sinceUp = 0; return true; }
    return false;
  }
}
