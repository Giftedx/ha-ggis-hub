// Everything you hear is made here: crackle, thumps, a curling stone, one coo.
// Nothing plays until you touch something, and nothing hums.
export class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private hiss: AudioBuffer | null = null;
  private slide: GainNode | null = null;
  private rumble: GainNode | null = null;
  private next = 0;
  private _on = true;

  get on(): boolean {
    return this._on;
  }
  set on(v: boolean) {
    this._on = v;
    if (this.ctx && this.out)
      this.out.gain.setTargetAtTime(v ? 0.85 : 0, this.ctx.currentTime, 0.05);
  }

  /** Must be called from a click, tap or key press. */
  wake(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const c = (this.ctx = new AudioContext());
      this.out = c.createGain();
      this.out.gain.value = this._on ? 0.85 : 0;
      const squash = c.createDynamicsCompressor();
      this.out.connect(squash).connect(c.destination);
      this.hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.slide = this.bed(2600, 0.9);
      this.rumble = this.bed(240, 0.8);
    } catch {
      this.ctx = null;
    }
  }
  rest(): void {
    void this.ctx?.suspend().catch(() => undefined);
  }

  private bed(freq: number, q: number): GainNode {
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
    s.connect(f).connect(g).connect(this.out!);
    s.start();
    return g;
  }
  private puff(
    freq: number,
    q: number,
    vol: number,
    len: number,
    at = 0,
    type: BiquadFilterType = 'bandpass'
  ): void {
    if (!this.ctx || !this.out || !this._on) return;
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
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 1.5, len + 0.02);
  }
  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    vol: number,
    len: number,
    at = 0
  ): void {
    if (!this.ctx || !this.out || !this._on) return;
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
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  update(dt: number, stone: number, haggis: number): void {
    if (!this.ctx || !this._on) return;
    const t = this.ctx.currentTime;
    this.slide!.gain.setTargetAtTime(Math.min(0.05, stone * 0.016), t, 0.05);
    this.rumble!.gain.setTargetAtTime(Math.min(0.13, haggis * 0.024), t, 0.05);
    this.next -= dt;
    if (this.next < 0) {
      // the fire
      this.next = 0.03 + Math.random() ** 2.5 * 0.7;
      this.puff(
        1200 + Math.random() * 4200,
        2 + Math.random() * 5,
        0.05 + Math.random() ** 3 * 0.3,
        0.012 + Math.random() * 0.04
      );
    }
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
    this.puff(500, 0.6, 0.5, 0.9, 0, 'lowpass');
    for (let i = 0; i < 14; i++)
      this.puff(1500 + Math.random() * 4000, 4, 0.3, 0.03, Math.random() * 0.9);
  }
  creak(): void {
    this.tone('sawtooth', 88, 132, 0.03, 0.34);
    this.tone('sawtooth', 131, 96, 0.022, 0.3, 0.2);
  }
  moo(): void {
    if (!this.ctx || !this.out || !this._on) return;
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
    g.connect(this.out);
    o.start(t);
    o.stop(t + 1.55);
  }
}
