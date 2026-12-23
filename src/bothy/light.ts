// The sun coming in at the window, what the walls get back from the hills, and the lanterns.
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PointLight,
  type Mesh,
  type Object3D,
} from 'three';
import { Stir } from './stir.ts';

const DAY = new Color(1, 0.6, 0.31),
  MOON = new Color(0.4, 0.58, 1);

export class Light {
  readonly group = new Group();
  readonly sun = new DirectionalLight(DAY, 5.2);
  private soft = new DirectionalLight(new Color(1, 0.76, 0.8), 1.0);
  private sky = new HemisphereLight(new Color(0.78, 0.62, 0.95), new Color(0.62, 0.34, 0.22), 0.62);
  /** How far the lanterns have been turned up. */
  private up = 1;
  private lamps: { l: PointLight; flame: Mesh }[];

  constructor(lanterns: readonly { hang: Object3D; flame: Mesh }[], fine: boolean) {
    const { sun } = this;
    sun.position.set(-3.4, 8.4, -17);
    sun.target.position.set(0.4, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(fine ? 2048 : 1024);
    Object.assign(sun.shadow.camera, {
      left: -9.5,
      right: 9.5,
      bottom: -6,
      top: 7,
      near: 4,
      far: 30,
    });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    sun.shadow.autoUpdate = false;
    // What the walls get back from the hills behind the audience.
    this.soft.position.set(3, 4, 12);
    this.group.add(this.sky, sun, sun.target, this.soft);
    this.lamps = lanterns.map(({ hang, flame }) => {
      const l = new PointLight(new Color(1, 0.56, 0.22), 7, 6.5, 1.7);
      l.position.copy(Stir.GLOW);
      hang.add(l);
      return { l, flame };
    });
  }

  /** Turns the sun into the moon, and lets in what goes off over the hill. */
  nightfall(dark: number, burst: Color): void {
    const { sun, soft, sky } = this;
    sun.color
      .copy(DAY)
      .lerp(MOON, dark)
      .multiplyScalar(5.2 * (1 - dark) + 0.75 * dark);
    sun.color.add(burst);
    sun.intensity = 1;
    soft.intensity = 1 - 0.5 * dark;
    sky.intensity = 0.62 - 0.3 * dark;
    this.up = 1 + 0.7 * dark;
  }

  flicker(now: number): void {
    this.lamps.forEach(({ l, flame }, i) => {
      const f = 0.86 + 0.16 * Math.sin(now * 9 + i * 4) * Math.sin(now * 5.3 + i);
      l.intensity = 3 * f * this.up;
      flame.scale.y = 1.9 * f;
    });
  }
}
