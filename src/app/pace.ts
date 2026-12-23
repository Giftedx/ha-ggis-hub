// How finely the room is drawn, and when to settle for less. It only decides: the page does the
// timing and the drawing.

export interface Pace {
  /** 2 is everything, 0 is the least. */
  quality: number;
  /** How many of the screen's dots are drawn, each way, once `quality` can go no lower. */
  scale: number;
  /** Less than this was tried and made no odds, or there is no less. There is no need to try again. */
  stay?: true;
}

/** Slower than this is worth doing something about. */
const SMOOTH = 1 / 42;
/** Slower than this and nothing is holding it back but the drawing. */
const CAPPED = 1 / 25;
/** Pictures to go by, or as many as there are in so many seconds. */
const LOOKS = 50,
  ENOUGH = 4;
/** One picture that takes this long is a hitch. Two in a row are a machine that needs the help most. */
const HITCH = 0.4;
/** Longer than this and the page was put away. */
const PAUSE = 2.5;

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
  /** The last picture was a long time coming. */
  private hitched = false;

  constructor(
    public pace: Pace,
    private trying = true
  ) {
    if (pace.stay) this.trying = false;
  }

  private stop(): false {
    this.trying = false;
    this.pace = { ...this.pace, stay: true };
    return false;
  }

  /** A picture took this many seconds. True when `pace` has just been brought down. */
  took(secs: number): boolean {
    const again = this.hitched;
    this.hitched = secs >= HITCH;
    if (!this.trying || secs >= PAUSE || (this.hitched && !again)) return false;
    this.settled += secs;
    if (this.settled <= 2) return false;
    this.slow += secs;
    if (++this.seen < LOOKS && this.slow < ENOUGH) return false;
    const mean = this.slow / this.seen;
    this.slow = this.seen = 0;
    this.settled = 0.8;
    if (mean < SMOOTH) {
      this.before = Infinity;
      return false;
    }
    // Unless it is far too slow, and has not been asked for fewer dots yet.
    if (mean > this.before * 0.93 && (mean < CAPPED || this.pace.scale < 1)) return this.stop();
    this.before = mean;
    const { quality, scale } = this.pace;
    if (quality > 0) this.pace = { quality: quality - 1, scale };
    else if (scale > 0.6) this.pace = { quality, scale: scale * 0.8 };
    else return this.stop();
    return true;
  }
}

export const writePace = (p: Pace): string => `${p.quality} ${p.scale}${p.stay ? ' stay' : ''}`;
/** What this machine came down to before, or null if there is no knowing. */
export function readPace(text: string | null): Pace | null {
  const stay = text?.endsWith(' stay') === true,
    [quality, scale, ...more] = (text ?? '')
      .replace(/ stay$/, '')
      .split(' ')
      .map(Number);
  if ((quality !== 0 && quality !== 1) || scale === undefined || more.length > 0) return null;
  if (!(scale > 0.4 && scale <= 1)) return null;
  return stay ? { quality, scale, stay } : { quality, scale };
}
