// How finely the room is drawn, and when to settle for less. It only decides: the page does the
// timing and the drawing.

export interface Pace {
  /** 2 is everything, 0 is the least. */
  quality: number;
  /** How many of the screen's dots are drawn, each way, once `quality` can go no lower. */
  scale: number;
}

/** Slower than this is worth doing something about. */
const SMOOTH = 1 / 42;
/** Pictures to go by. */
const LOOKS = 50;

/**
 * Steps down while that helps. Never back up: flicker is worse than softness. And it stops once
 * it makes no odds: a phone saving its battery holds everything to 30 pictures a second.
 */
export class Pacer {
  private slow = 0;
  private seen = 0;
  /** Seconds it has been going since the last change. The first few pictures are always slow. */
  private settled = 0;
  private before = Infinity;

  constructor(
    public pace: Pace,
    private trying = true
  ) {}

  /** A picture took this many seconds. True when `pace` has just been brought down. */
  took(secs: number): boolean {
    if (!this.trying || secs >= 0.4) return false;
    this.settled += secs;
    if (this.settled <= 2) return false;
    this.slow += secs;
    if (++this.seen < LOOKS) return false;
    const mean = this.slow / this.seen;
    this.slow = this.seen = 0;
    this.settled = 0.8;
    if (mean < SMOOTH) {
      this.before = Infinity;
      return false;
    }
    if (mean > this.before * 0.93) {
      this.trying = false;
      return false;
    }
    this.before = mean;
    const { quality, scale } = this.pace;
    if (quality > 0) this.pace = { quality: quality - 1, scale };
    else if (scale > 0.6) this.pace = { quality, scale: scale * 0.8 };
    else {
      this.trying = false;
      return false;
    }
    return true;
  }
}

export const writePace = (p: Pace): string => `${p.quality} ${p.scale}`;
/** What this machine came down to before, or null if there is no knowing. */
export function readPace(text: string | null): Pace | null {
  const [quality, scale, ...more] = (text ?? '').split(' ').map(Number);
  if ((quality !== 0 && quality !== 1) || scale === undefined || more.length > 0) return null;
  return scale > 0.4 && scale <= 1 ? { quality, scale } : null;
}
