// The music: two tunes, one after the other. Nothing is downloaded until somebody asks for it.

/** `beat` and `first`, in seconds, were measured from the recordings. */
const TUNES = [
  { file: 'scotland-the-brave', title: 'Scotland the Brave', beat: 0.5, first: 0.018 },
  { file: 'flower-of-scotland', title: 'Flower of Scotland', beat: 0.9188, first: 0.868 },
] as const;

export class Tunes {
  private tune = new Audio();
  /** The page was put away in the middle of one. */
  private cutShort = false;
  /** This one would not load, or broke off. */
  private lost = false;
  /** Told whenever it starts or stops, also when that was a lock screen or a pair of headphones. */
  onchange: (playing: boolean) => void = () => undefined;
  /** Told when one tune runs on into the next. */
  onnext: () => void = () => undefined;

  constructor(public track: number) {
    this.track = track % TUNES.length;
    const { tune } = this;
    tune.preload = 'none';
    tune.volume = 0.38;
    for (const what of ['play', 'pause'] as const)
      tune.addEventListener(what, () => {
        // Started from a lock screen, it is no longer for the page to start again.
        if (what === 'play') this.cutShort = false;
        this.tell(what === 'play');
      });
    tune.onerror = () => {
      this.putAway();
    };
    // One after the other, round and round.
    tune.onended = () => {
      this.track = (this.track + 1) % TUNES.length;
      this.load();
      this.onnext();
      void tune.play().catch(() => undefined);
    };
  }

  private told = false;
  private tell(playing: boolean): void {
    if (playing === this.told) return;
    this.told = playing;
    this.onchange(playing);
  }
  private load(): void {
    const { file, title } = TUNES[this.track]!;
    this.tune.src = `${import.meta.env.BASE_URL}music/${file}.mp3`;
    if ('mediaSession' in navigator)
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'ha.ggis' });
  }
  /** After it has gone wrong. It would never play again as it is, so the next go starts afresh. */
  private putAway(): void {
    this.lost = true;
    this.tune.pause();
    this.tune.removeAttribute('src');
    this.tune.load();
    this.tell(false);
  }
  get playing(): boolean {
    return !this.tune.paused;
  }
  /** Starts or stops it. False if it would not start. */
  async toggle(): Promise<boolean> {
    if (this.playing) {
      this.tune.pause();
      this.tell(false);
      return true;
    }
    if (!this.tune.src) this.load();
    this.lost = false;
    return this.tune.play().then(
      () => {
        this.tell(true);
        return true;
      },
      (e: unknown) => {
        // Told to stop before it had started, which is not the same as not being able to.
        if (!this.lost && e instanceof DOMException && e.name === 'AbortError') return true;
        this.putAway();
        return false;
      }
    );
  }
  /** For good, or until it is asked for again. True if there was something to stop. */
  stop(): boolean {
    const was = this.playing || this.cutShort;
    this.tune.pause();
    this.cutShort = false;
    return was;
  }
  /** The page has gone out of sight. */
  rest(): void {
    this.cutShort = this.playing;
    this.tune.pause();
  }
  /** And come back. With `stopped`, also after `stop`: now, or once the page is looked at. */
  carryOn(stopped = false): void {
    if (stopped) this.cutShort = true;
    if (document.hidden) return;
    if (this.cutShort && this.tune.src) void this.tune.play().catch(() => undefined);
    this.cutShort = false;
  }
  /** 1 on the beat, falling away to 0 before the next. 0 when nothing is playing. */
  get beat(): number {
    if (!this.playing || this.tune.currentTime === 0) return 0;
    const { beat, first } = TUNES[this.track]!,
      k = (this.tune.currentTime - first + beat) / beat;
    return (1 - (k % 1)) ** 2;
  }
}
