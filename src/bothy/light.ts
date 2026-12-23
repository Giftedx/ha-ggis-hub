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

export class Light {
  readonly group = new Group();
  readonly sun = new DirectionalLight(new Color(1, 0.6, 0.31), 5.2);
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
    const soft = new DirectionalLight(new Color(1, 0.76, 0.8), 1.0);
    soft.position.set(3, 4, 12);
    const sky = new HemisphereLight(new Color(0.78, 0.62, 0.95), new Color(0.62, 0.34, 0.22), 0.62);
    this.group.add(sky, sun, sun.target, soft);
    this.lamps = lanterns.map(({ hang, flame }) => {
      const l = new PointLight(new Color(1, 0.56, 0.22), 7, 6.5, 1.7);
      l.position.copy(Stir.GLOW);
      hang.add(l);
      return { l, flame };
    });
  }

  flicker(now: number): void {
    this.lamps.forEach(({ l, flame }, i) => {
      const f = 0.86 + 0.16 * Math.sin(now * 9 + i * 4) * Math.sin(now * 5.3 + i);
      l.intensity = 3 * f;
      flame.scale.y = 1.9 * f;
    });
  }
}
