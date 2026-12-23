// Everything you hear is made here: crackle, thumps, a curling stone, one coo, and what comes
// through the doors.
// Nothing plays until you touch something, and nothing hums.
/** How loud the place behind a door is from here, and to which side. */
export interface Through {
  id: string;
  loud: number;
  side: number;
}
/** The wind on the other side: how high it is, how narrow, and how much of it. None in a bedroom. */
const WIND: Record<string, readonly [freq: number, q: number, vol: number]> = {
  'roll-n-haggis': [620, 1.1, 0.085],
  'wild-haggis-survivors': [300, 0.7, 0.075],
};

export class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  /** Where he is, where the fire is, and where the coo is, from left to right. */
  private him: StereoPannerNode | null = null;
  private hearth: StereoPannerNode | null = null;
  private window: StereoPannerNode | null = null;
  private dog: StereoPannerNode | null = null;
  private hiss: AudioBuffer | null = null;
  private slide: GainNode | null = null;
  private rumble: GainNode | null = null;
  private next = 0;
  /** How far he has rolled since the last joint in the floor. */
  private rolled = 0;
  private places = new Map<
    string,
    { pan: StereoPannerNode; wind: GainNode | null; loud: number; next: number }
  >();
  /** When it was last asked to start. */
  private asked = 0;
  private _on = true;

  get on(): boolean {
    return this._on;
  }
  set on(v: boolean) {
    this._on = v;
    if (this.ctx && this.out)
      this.out.gain.setTargetAtTime(v ? 0.85 : 0, this.ctx.currentTime, 0.05);
  }

  /** Must be called from a click, tap or key press, unless it is only to carry on (`first` false). */
  wake(first = true): void {
    if (!this.ctx && !first) return;
    if (this.ctx) {
      // Asked even if it is running: it may be on its way to a stop.
      void this.ctx.resume().catch(() => undefined);
      this.asked = performance.now();
      return;
    }
    try {
      const c = (this.ctx = new AudioContext());
      this.asked = performance.now();
      this.out = c.createGain();
      this.out.gain.value = this._on ? 0.85 : 0;
      const squash = c.createDynamicsCompressor();
      this.out.connect(squash).connect(c.destination);
      // A small stone room answers, quietly.
      const room = c.createConvolver(),
        wet = c.createGain();
      room.buffer = this.echo(c);
      wet.gain.value = 0.22;
      this.out.connect(room).connect(wet).connect(squash);
      [this.him, this.hearth, this.window, this.dog] = [0, 1, 2, 3].map(() => {
        const p = c.createStereoPanner();
        p.connect(this.out!);
        return p;
      }) as [StereoPannerNode, StereoPannerNode, StereoPannerNode, StereoPannerNode];
      this.hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.slide = this.bed(2600, 0.9);
      this.rumble = this.bed(240, 0.8, this.him);
    } catch {
      this.ctx = null;
    }
  }
  /** What a clap would leave behind it: a few early knocks off the walls, then a short tail. */
  private echo(c: BaseAudioContext): AudioBuffer {
    const len = Math.floor(c.sampleRate * 0.55),
      b = c.createBuffer(2, len, c.sampleRate);
    for (const ch of [0, 1]) {
      const d = b.getChannelData(ch);
      let soft = 0;
      for (let i = 0; i < len; i++) {
        const t = i / c.sampleRate;
        // Stone gives back the low notes for longer than the high ones.
        soft += (Math.random() * 2 - 1 - soft) * (0.18 + 0.6 * Math.exp(-t * 18));
        d[i] = t < 0.006 ? 0 : soft * Math.exp(-t * 11) * 0.5;
      }
      for (const [t, v] of [
        [0.011 + ch * 0.003, 0.5],
        [0.019 - ch * 0.002, -0.36],
        [0.031 + ch * 0.004, 0.24],
      ] as const)
        d[Math.floor(t * c.sampleRate)] = v;
    }
    return b;
  }
  /** The picture has stopped, and `update` with it: nothing rolls, and no wind blows. */
  still(): void {
    if (!this.ctx) return;
    for (const g of [this.slide, this.rumble, ...[...this.places.values()].map((p) => p.wind)])
      g?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }
  /**
   * Its clock stands still until a phone lets it start, and all it was given by then would sound at
   * once. So only what comes with the touch that starts it.
   */
  private get deaf(): boolean {
    return this.ctx?.state !== 'running' && performance.now() - this.asked > 200;
  }
  rest(): void {
    void this.ctx?.suspend().catch(() => undefined);
  }

  private bed(freq: number, q: number, to: AudioNode = this.out!): GainNode {
    const c = this.ctx!,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.hiss;
    s.loop = true;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(to);
    s.start(0, Math.random());
    return g;
  }
  private puff(
    freq: number,
    q: number,
    vol: number,
    len: number,
    at = 0,
    type: BiquadFilterType = 'bandpass',
    to: AudioNode | null = this.him
  ): void {
    if (!this.ctx || !to || !this._on || this.deaf) return;
    const c = this.ctx,
      t = c.currentTime + at,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.hiss;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(to);
    s.start(t, Math.random() * 1.5, len + 0.02);
  }
  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    vol: number,
    len: number,
    at = 0,
    to: AudioNode | null = this.him
  ): void {
    if (!this.ctx || !to || !this._on || this.deaf) return;
    const c = this.ctx,
      t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  /** What comes through one door: wind and snow, small feet in the heather, somebody typing. */
  private listen({ id, loud, side }: Through, dt: number, t: number): void {
    let p = this.places.get(id);
    if (!p) {
      if (loud < 0.02) return;
      const pan = this.ctx!.createStereoPanner(),
        w = WIND[id];
      pan.connect(this.out!);
      p = { pan, wind: w ? this.bed(w[0], w[1], pan) : null, loud: 0, next: 0.4 };
      this.places.set(id, p);
    }
    p.loud = loud;
    p.pan.pan.setTargetAtTime(side, t, 0.1);
    const gust = 0.62 + 0.38 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1);
    p.wind?.gain.setTargetAtTime((WIND[id]?.[2] ?? 0) * loud * gust, t, 0.15);
    p.next -= dt;
    if (p.next > 0 || loud < 0.12) return;
    if (id === 'just-five-more-minutes') {
      // Keys, in bursts, and now and then the game has something to say about it.
      p.next = Math.random() < 0.16 ? 0.7 + Math.random() * 1.3 : 0.07 + Math.random() * 0.11;
      this.puff(2600 + Math.random() * 900, 3, 0.16 * loud, 0.022, 0, 'bandpass', p.pan);
      this.tone('triangle', 420, 260, 0.03 * loud, 0.02, 0, p.pan);
      if (p.next > 0.9)
        [660, 880, 990].forEach((f, i) => {
          this.tone('square', f, f, 0.012 * loud, 0.07, 0.25 + i * 0.09, p.pan);
        });
    } else if (id === 'wild-haggis-survivors') {
      // Round he goes: a patter of short legs, two of them shorter.
      p.next = 1.6 + Math.random() * 2.4;
      for (let i = 0; i < 9; i++)
        this.puff(
          i % 2 ? 900 : 1300,
          2,
          0.1 * loud * Math.sin(((i + 0.5) / 9) * Math.PI),
          0.04,
          i * 0.085 + (i % 2) * 0.02,
          'bandpass',
          p.pan
        );
    } else {
      // Snow, sliding off something.
      p.next = 3 + Math.random() * 5;
      this.puff(1900, 0.6, 0.05 * loud, 0.7, 0, 'highpass', p.pan);
    }
  }

  /** `rug`: he is on it, and rolls quietly. The three sides are from -1, left, to 1, right. */
  update(
    dt: number,
    stone: number,
    haggis: number,
    rug: boolean,
    sides: { him: number; hearth: number; window: number; dog: number },
    doors: readonly Through[]
  ): void {
    if (this.ctx?.state !== 'running' || !this._on) return;
    const t = this.ctx.currentTime;
    this.slide!.gain.setTargetAtTime(Math.min(0.05, stone * 0.016), t, 0.05);
    this.rumble!.gain.setTargetAtTime(Math.min(0.13, haggis * 0.024) * (rug ? 0.45 : 1), t, 0.05);
    this.him!.pan.setTargetAtTime(sides.him, t, 0.04);
    this.hearth!.pan.setTargetAtTime(sides.hearth, t, 0.1);
    this.window!.pan.setTargetAtTime(sides.window, t, 0.1);
    this.dog!.pan.setTargetAtTime(sides.dog, t, 0.1);
    this.rolled += haggis * dt;
    if (this.rolled > 0.62) {
      this.rolled = Math.random() * 0.2;
      const v = Math.min(1, haggis / 5);
      if (!rug) this.puff(430 + Math.random() * 260, 1.6, 0.1 * v * v, 0.035);
    }
    for (const d of doors) this.listen(d, dt, t);
    this.next -= dt;
    if (this.next < 0) {
      // the fire
      this.next = 0.03 + Math.random() ** 2.5 * 0.7;
      this.puff(
        1200 + Math.random() * 4200,
        2 + Math.random() * 5,
        0.05 + Math.random() ** 3 * 0.3,
        0.012 + Math.random() * 0.04,
        0,
        'bandpass',
        this.hearth
      );
    }
  }
  /** The clock on the mantel. `near` is from 0 to 1. */
  tick(tock: boolean, near: number): void {
    if (near < 0.02) return;
    this.puff(tock ? 2300 : 2900, 9, 0.16 * near, 0.018, 0, 'bandpass', this.hearth);
    this.tone('sine', tock ? 1150 : 1450, 900, 0.012 * near, 0.02, 0, this.hearth);
  }
  hop(): void {
    this.tone('sine', 190, 430, 0.13, 0.13);
  }
  land(force: number): void {
    const v = Math.min(1, force / 7);
    this.tone('sine', 130, 52, 0.42 * v, 0.16);
    this.puff(420, 0.8, 0.16 * v, 0.09);
    this.puff(5200, 1.5, 0.05 * v, 0.06, 0.09);
  }
  bump(force: number): void {
    const v = Math.min(1, force / 6);
    this.tone('sine', 170, 70, 0.34 * v, 0.13);
    this.puff(700, 1, 0.12 * v, 0.06);
  }
  /** The good plates. */
  plates(force: number): void {
    const v = Math.min(1, force / 5);
    for (let i = 0; i < 9; i++)
      this.tone(
        'sine',
        2100 + Math.random() * 1900,
        2000 + Math.random() * 1700,
        0.05 * v * (1 - i / 10),
        0.09,
        i * 0.045 + Math.random() * 0.03
      );
  }
  /** Something set down on the mantel. */
  clink(force: number): void {
    const v = Math.min(1, force / 4);
    this.puff(900, 1.4, 0.16 * v, 0.05, 0, 'bandpass', this.hearth);
    this.tone('sine', 1320, 1290, 0.07 * v, 0.3, 0, this.hearth);
    this.tone('sine', 1980, 1950, 0.04 * v, 0.24, 0.02, this.hearth);
  }
  /** Up over the hill, and a while before it gets here. */
  thud(): void {
    this.tone('sine', 74, 40, 0.16, 0.5, 0, this.window);
    this.puff(300, 0.7, 0.07, 0.5, 0.03, 'lowpass', this.window);
  }
  /** An iron lid, shoogled. */
  kettle(force: number): void {
    const v = Math.min(1, force / 5);
    for (let i = 0; i < 3; i++)
      this.tone(
        'sine',
        880 + i * 640,
        860 + i * 620,
        0.05 * v * (1 - i * 0.25),
        0.22,
        0.05 + i * 0.07,
        this.hearth
      );
  }
  /** Hollow, and not empty. */
  /** A leaf of the bothy book. */
  page(): void {
    this.puff(2600, 0.7, 0.12, 0.09);
    this.puff(3600, 0.8, 0.1, 0.12, 0.11);
  }
  barrel(force: number): void {
    const v = Math.min(1, force / 5);
    this.tone('sine', 96, 58, 0.5 * v, 0.34);
    this.puff(330, 3, 0.2 * v, 0.2, 0.05);
  }
  /** A small dog with a big opinion. */
  wuff(): void {
    if (!this.ctx || !this.dog || !this._on || this.deaf) return;
    const c = this.ctx;
    for (const [at, high, vol] of [
      [0, 1, 0.3],
      [0.17, 1.12, 0.22],
    ] as const) {
      const t = c.currentTime + at,
        o = c.createOscillator(),
        g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(330 * high, t);
      o.frequency.exponentialRampToValueAtTime(610 * high, t + 0.035);
      o.frequency.exponentialRampToValueAtTime(250 * high, t + 0.13);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      for (const [f, q, v] of [
        [900, 3, 1],
        [1900, 4, 0.5],
      ] as const) {
        const b = c.createBiquadFilter(),
          m = c.createGain();
        b.type = 'bandpass';
        b.frequency.setValueAtTime(f * 0.7, t);
        b.frequency.linearRampToValueAtTime(f, t + 0.04);
        b.Q.value = q;
        m.gain.value = v;
        o.connect(b).connect(m).connect(g);
      }
      g.connect(this.dog);
      o.start(t);
      o.stop(t + 0.17);
      this.puff(1500, 1.2, vol * 0.4, 0.06, at, 'bandpass', this.dog);
    }
  }
  /** Claws on stone, or nothing much on the rug. */
  paw(rug: boolean): void {
    this.puff(rug ? 260 : 3400, 2, rug ? 0.02 : 0.035, 0.018, 0, 'bandpass', this.dog);
  }
  /** A tail on the floor. */
  thump(): void {
    this.tone('sine', 120, 70, 0.09, 0.07, 0, this.dog);
  }
  sniff(): void {
    for (const at of [0, 0.16, 0.3]) this.puff(2300, 1, 0.05, 0.09, at, 'bandpass', this.dog);
  }
  lick(): void {
    for (const at of [0, 0.28]) this.puff(1100, 5, 0.05, 0.07, at, 'bandpass', this.dog);
  }
  neep(force: number): void {
    const v = Math.min(1, force / 5);
    this.tone('triangle', 330, 150, 0.26 * v, 0.08);
    this.puff(900, 2, 0.14 * v, 0.04);
  }
  stone(force: number): void {
    const v = Math.min(1, force / 5);
    this.tone('sine', 640, 560, 0.2 * v, 0.16);
    this.tone('sine', 1730, 1610, 0.09 * v, 0.09);
    this.puff(2400, 3, 0.2 * v, 0.03);
  }
  knock(tone = 1): void {
    for (const at of [0, 0.17]) {
      this.tone('triangle', 200 * tone, 92 * tone, 0.5, 0.11, at);
      this.puff(1500 * tone, 1.4, 0.3, 0.035, at);
    }
  }
  burn(): void {
    this.puff(500, 0.6, 0.5, 0.9, 0, 'lowpass', this.hearth);
    for (let i = 0; i < 14; i++)
      this.puff(
        1500 + Math.random() * 4000,
        4,
        0.3,
        0.03,
        Math.random() * 0.9,
        'bandpass',
        this.hearth
      );
  }
  creak(): void {
    this.tone('sawtooth', 88, 132, 0.03, 0.34);
    this.tone('sawtooth', 131, 96, 0.022, 0.3, 0.2);
  }
  moo(): void {
    if (!this.ctx || !this.out || !this._on || this.deaf) return;
    const c = this.ctx,
      t = c.currentTime,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(112, t);
    o.frequency.linearRampToValueAtTime(158, t + 0.35);
    o.frequency.linearRampToValueAtTime(146, t + 0.9);
    o.frequency.linearRampToValueAtTime(94, t + 1.45);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.22);
    g.gain.setValueAtTime(0.34, t + 0.95);
    g.gain.linearRampToValueAtTime(0, t + 1.5);
    for (const [f0, f1, q, v] of [
      [260, 620, 5, 0.9],
      [780, 1080, 7, 0.42],
      [2300, 2400, 6, 0.07],
    ] as const) {
      const f = c.createBiquadFilter(),
        m = c.createGain();
      f.type = 'bandpass';
      f.Q.value = q;
      m.gain.value = v;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.linearRampToValueAtTime(f1, t + 0.45);
      f.frequency.linearRampToValueAtTime(f0 * 1.1, t + 1.4);
      o.connect(f).connect(m).connect(g);
    }
    g.connect(this.window!);
    o.start(t);
    o.stop(t + 1.55);
  }
}
