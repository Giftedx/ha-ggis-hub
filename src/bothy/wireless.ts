// The wireless on the dresser. The music comes from somewhere.
import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { Mesher, chunk, ease, matter, paint } from './kit.ts';
import { SOLIDS } from './plan.ts';
import { at } from './room.ts';

const W = 0.5,
  H = 0.33;

export class Wireless {
  group = new Group();
  face = new Vector3();
  private dial: MeshBasicMaterial;
  private needle: Mesh;
  private cloth: Mesh;
  private warm = 0;
  private shiver = 0;

  constructor() {
    const s = SOLIDS.find((q) => q.is === 'dresser')!,
      yaw = s.kind === 'box' ? s.yaw : 0;
    this.group.applyMatrix4(at(s.x, 0, s.z, yaw).multiply(at(0.09, 0.955 + H / 2, 0.06)));
    this.face.copy(this.group.position);

    const m = new Mesher(0.45),
      brass = paint(0xc39a4a);
    m.add(chunk(W, H, 0.21, 0.055, 0, 0, 7, 7, 4), at(0, 0, 0), paint(0x5a2c16));
    m.add(chunk(W + 0.02, 0.022, 0.225, 0.009, 0), at(0, -H / 2 + 0.012, 0), paint(0x2c1710));
    m.add(
      chunk(0.235, 0.235, 0.012, 0.012, 0, 0, 5, 5, 1),
      at(-0.105, 0.008, 0.104),
      paint(0x2c1710)
    );
    m.add(chunk(0.18, 0.105, 0.012, 0.01, 0, 0, 5, 5, 1), at(0.125, 0.06, 0.104), brass);

    // Woven cloth over the loudspeaker, with two bars across it.
    const c = new Mesher(),
      thread = [paint(0xc9a86a), paint(0xa98448)] as const,
      N = 18;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const at_ = (x: number, y: number): Vector3 =>
          new Vector3((x / N - 0.5) * 0.212, (y / N - 0.5) * 0.212, 0);
        c.quad(at_(i, j), at_(i + 1, j), at_(i + 1, j + 1), at_(i, j + 1), thread[(i + j) % 2]!);
      }
    this.cloth = new Mesh(
      c.build([], false),
      new MeshStandardMaterial({ vertexColors: true, roughness: 1 })
    );
    this.cloth.position.set(-0.105, 0.008, 0.112);
    for (const y of [-0.036, 0.036])
      m.add(chunk(0.218, 0.016, 0.014, 0.005, 0), at(-0.105, 0.008 + y, 0.117), paint(0x5a2c16));
    for (const x of [0.075, 0.175])
      m.add(
        new CylinderGeometry(0.027, 0.03, 0.028, 14).rotateX(Math.PI / 2),
        at(x, -0.075, 0.115),
        brass
      );
    const box = new Mesh(m.build([], false), matter({ rough: 0.38, grain: 0.35, scale: 14 }));
    box.castShadow = box.receiveShadow = true;
    this.group.add(box, this.cloth);

    this.dial = new MeshBasicMaterial({ color: 0 });
    const glass = new Mesh(new PlaneGeometry(0.158, 0.083), this.dial);
    glass.position.set(0.125, 0.06, 0.1115);
    this.needle = new Mesh(
      new PlaneGeometry(0.005, 0.07),
      new MeshBasicMaterial({ color: 0x3a0f08 })
    );
    this.needle.position.set(0.09, 0.06, 0.1125);
    this.group.add(glass, this.needle);
  }

  /** `beat` is 1 on the beat and falls away. */
  update(dt: number, on: boolean, track: number, beat: number): void {
    // Valves take a moment.
    this.warm = ease(this.warm, on ? 1 : 0, on ? 1.8 : 5, dt);
    this.shiver = ease(this.shiver, beat, 26, dt);
    const k = this.warm * (0.9 + 0.1 * this.shiver);
    this.dial.color.setRGB(0.09 + 2 * k, 0.06 + 0.98 * k, 0.035 + 0.27 * k);
    this.cloth.position.z = 0.112 + this.shiver * 0.004;
    this.needle.position.x = ease(this.needle.position.x, track ? 0.165 : 0.095, 3, dt);
  }
}
