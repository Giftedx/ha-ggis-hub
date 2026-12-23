// It is always dawn here but for the bells, and for whoever fills the book. Then the sun goes back
// down, the Merry Dancers come out over the glen, and there are fireworks until it is up again.
import { Color, type Points, type Scene } from 'three';
import { bangs, burstLight } from './bursts.ts';
import { fireworks } from './festive.ts';
import { clamp, smooth } from './kit.ts';
import type { Light } from './light.ts';
import { time, type Outside } from './outside.ts';

/** In seconds: how long the night is, and how long the sun takes over going down and coming up. */
const LONG = 60,
  DOWN = 6,
  UP = 9;

export class Night {
  /** 0 is dawn and 1 is dark. */
  dark: number;
  private left = 0;
  private sky: Points;
  private burst = new Color();

  constructor(
    scene: Scene,
    private outside: Pick<Outside, 'nightfall'>,
    private beams: { value: number },
    private light: Pick<Light, 'nightfall'>,
    /** It is one of the days that it is night all day. */
    private always: boolean,
    /** No fireworks, for anyone who would rather things kept still. */
    private calm: boolean
  ) {
    this.dark = always ? 1 : 0;
    this.sky = fireworks();
    this.sky.visible = false;
    scene.add(this.sky);
    this.set();
  }

  get on(): boolean {
    return this.dark > 0 || this.left > 0;
  }
  begin(): void {
    this.left = LONG;
  }

  /** Whether something went off over the hill. */
  update(dt: number, then: number): boolean {
    if (!this.on) return false;
    this.left = Math.max(0, this.left - dt);
    const to = this.always || this.left > UP ? 1 : 0;
    this.dark += clamp(to - this.dark, -dt / UP, dt / DOWN);
    this.set();
    return this.sky.visible && bangs(then, time.value);
  }

  private set(): void {
    const { dark, sky, burst } = this,
      k = smooth(0, 1, dark);
    sky.visible = !this.calm && dark > 0.7;
    if (sky.visible) burst.setRGB(...burstLight(time.value)).multiplyScalar(smooth(0.7, 1, dark));
    else burst.setRGB(0, 0, 0);
    this.outside.nightfall(k);
    this.beams.value = k;
    this.light.nightfall(k, burst);
  }
}
