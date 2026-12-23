/**
 * Decides when a computer needs an easier time of it: fewer pixels first, and Light graphics if that
 * isn't enough. It only listens to how long frames take, so it can be tested without a screen.
 */

/** Seconds of frames to go by before each decision, and the fewest that say anything. */
const WINDOW = 0.8;
const FEWEST = 6;
/** Frames longer than this look jerky; shorter than that, there is room to spare. */
const SLOW = 1 / 54;
const QUICK = 1 / 57;
const VERY_SLOW = 1 / 30;
/** A frame this long was the page being away, not the computer being slow. */
const AWAY = 0.6;
/** How much of the full sharpness is kept, from all of it down. */
const SHARPNESS = [1, 0.5, 0];
const LAST = SHARPNESS.length - 1;
/** Windows of smooth running before trying for more. */
const PATIENCE = 12;
/** Fewer pixels ought to save at least this much of a frame, or they were never the trouble. */
const WORTHWHILE = 0.9;
/** With less to do than this in each frame, it is being held back on purpose, to save battery. */
const IDLE = 0.01;

export type Change = { sharpness: number } | 'light' | null;

/** The usual length of a frame, leaving out the odd long one. */
function usual(frames: number[]) {
  const kept = [...frames].sort((a, b) => a - b).slice(0, Math.max(1, Math.floor(frames.length * 0.85)));
  return kept.reduce((sum, f) => sum + f, 0) / kept.length;
}

export class Pace {
  private frames: number[] = [];
  private work = 0;
  private level = 0;
  private late = 0;
  private smooth = 0;
  /** The first window after a change is spent making it. */
  private settling = true;
  /** How long frames took with every pixel. */
  private full = 0;
  private climbing = false;
  /** More pixels were tried and were too many, or fewer were and made no difference. */
  private settled = false;

  /** Takes the length of a frame and how much of it was spent working, in seconds. Says what to change, if anything. */
  frame(length: number, work: number, canLighten: boolean): Change {
    if (length > AWAY) {
      this.frames = [];
      this.work = 0;
      return null;
    }
    this.frames.push(length);
    this.work += work;
    const { length: count } = this.frames;
    if (count < FEWEST || this.frames.reduce((sum, f) => sum + f, 0) < WINDOW) return null;
    const typical = usual(this.frames);
    const busy = this.work / count;
    this.frames = [];
    this.work = 0;
    if (this.settling) {
      this.settling = false;
      return null;
    }
    this.late = typical > SLOW ? this.late + 1 : 0;
    this.smooth = typical < QUICK ? this.smooth + 1 : 0;
    if (this.late >= 2) return this.ease(typical, busy, canLighten);
    if (this.smooth >= PATIENCE) {
      this.smooth = 0;
      this.climbing = false;
      if (this.level > 0 && !this.settled) {
        this.climbing = true;
        return this.to(this.level - 1);
      }
    }
    return null;
  }

  private ease(typical: number, busy: number, canLighten: boolean): Change {
    this.late = 0;
    if (this.climbing) {
      this.climbing = false;
      this.settled = true;
      return this.to(this.level + 1);
    }
    if (this.level === 0) {
      if (this.settled) return canLighten && busy > IDLE ? 'light' : null;
      this.full = typical;
    }
    if (this.level < LAST) return this.to(typical > VERY_SLOW ? LAST : this.level + 1);
    const helped = typical < this.full * WORTHWHILE;
    if (canLighten && (helped || busy > IDLE)) return 'light';
    if (helped) return null;
    this.settled = true;
    return this.to(0);
  }

  private to(level: number): Change {
    this.level = level;
    this.settling = true;
    return { sharpness: SHARPNESS[level]! };
  }
}
