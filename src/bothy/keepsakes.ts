// What he brings home. Go through a door and there is something from that place on the mantel
// when you come back: a snow globe, a clockwork wild haggis, a wee beige computer.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
} from 'three';
import type { DoorPlan } from './plan.ts';
import { at, Mesher, chunk, ease, matter, paint, rng } from './kit.ts';
import { wildOne } from './moor.ts';
import { time } from './outside.ts';

type Id = DoorPlan['id'];
const SAYS: Readonly<Record<Id, string>> = {
  'roll-n-haggis': 'He’s brought back a snow globe. Something in it is cross.',
  'wild-haggis-survivors': 'He’s brought back a clockwork cousin. It only goes one way.',
  'just-five-more-minutes': 'He’s brought back a wee computer. It’s still logged in.',
};
const TOP = 1.51;

export class Keepsakes {
  group = new Group();
  private things = new Map<Id, { g: Group; up: number; v: number; waits: number }>();
  private toy = new Group();
  private shaken = { value: 0 };

  constructor() {
    const things: [Id, number, Group][] = [
      ['roll-n-haggis', -0.24, this.globe()],
      ['wild-haggis-survivors', 0.15, this.clockwork()],
      ['just-five-more-minutes', 0.53, this.computer()],
    ];
    for (const [id, x, g] of things) {
      g.position.set(x, TOP, -3.22);
      g.visible = false;
      this.things.set(id, { g, up: 0, v: 0, waits: 0 });
      this.group.add(g);
    }
  }

  /** Put out what was brought home before. */
  set(ids: readonly string[]): void {
    for (const [id, t] of this.things) t.g.visible = ids.includes(id);
  }
  /** Something new, in `secs`. Gives back what to say about it, or null if it is there already. */
  bring(id: Id, secs: number): string | null {
    const t = this.things.get(id)!;
    if (t.g.visible || t.waits > 0) return null;
    t.waits = secs;
    return SAYS[id];
  }
  get kept(): Id[] {
    return [...this.things].filter(([, t]) => t.g.visible).map(([id]) => id);
  }
  get all(): boolean {
    return this.kept.length === this.things.size;
  }
  /** Somebody has bumped the hearth. */
  shake(force: number): void {
    this.shaken.value = Math.min(1, this.shaken.value + force * 0.3);
  }

  /** `landed` is told each time something comes down on the mantel, and how hard. */
  update(dt: number, landed: (force: number) => void): void {
    this.shaken.value = ease(this.shaken.value, 0.12, 0.35, dt);
    this.toy.rotation.y = -time.value * 0.9; // Clockwise, seen from above, like his cousin.
    this.toy.position.y = Math.abs(Math.sin(time.value * 9)) * 0.012;
    for (const t of this.things.values()) {
      if (t.waits > 0) {
        t.waits -= dt;
        if (t.waits > 0) continue;
        t.g.visible = true;
        t.up = 0.9;
        t.v = 0;
      }
      if (t.up <= 0 && t.v === 0) continue;
      t.v -= 9.8 * dt;
      t.up += t.v * dt;
      if (t.up <= 0) {
        t.up = 0;
        landed(-t.v);
        t.v = t.v < -0.9 ? -t.v * 0.32 : 0;
      }
      t.g.position.y = TOP + t.up;
      t.g.rotation.z = t.up * 0.25;
    }
  }

  private globe(): Group {
    const g = new Group(),
      m = new Mesher(),
      R = 0.165,
      up = 0.21;
    m.add(
      new LatheGeometry(
        [
          [0.001, 0],
          [0.15, 0],
          [0.155, 0.03],
          [0.125, 0.045],
          [0.12, 0.075],
          [0.001, 0.08],
        ].map(([x, y]) => new Vector2(x, y)),
        20
      ),
      at(0, 0, 0),
      paint(0x5a2f1d)
    );
    const snow = new SphereGeometry(
      R * 0.95,
      14,
      8,
      0,
      Math.PI * 2,
      Math.PI * 0.62,
      Math.PI * 0.38
    );
    m.add(snow, at(0, up, 0), paint(0xe8eef6));
    m.add(
      new CylinderGeometry(R * 0.79, R * 0.79, 0.012, 16),
      at(0, up - 0.06, 0),
      paint(0xe8eef6)
    );
    // The Chef, from the moustache up, on his barrel.
    const oak = paint(0x8a5228),
      white = paint(0xf4f0e6);
    const chef = (y: number, z = 0): Matrix4 =>
      at(0, up - 0.075, 0)
        .multiply(new Matrix4().makeScale(1.02, 1.02, 1.02))
        .multiply(at(0, y, z));
    m.add(
      new CylinderGeometry(0.034, 0.034, 0.09, 10),
      chef(0.034).multiply(at(0, 0, 0, 0, 0, Math.PI / 2)),
      oak
    );
    m.add(new CylinderGeometry(0.036, 0.047, 0.03, 12), chef(0.078), paint(0xa8232c));
    m.add(new SphereGeometry(0.036, 10, 8), chef(0.108), white);
    m.add(new SphereGeometry(0.024, 9, 7), chef(0.15), paint(0xe2a07c));
    m.add(chunk(0.062, 0.016, 0.014, 0.006, 0, 0, 2, 1, 1), chef(0.143, 0.024), paint(0xc4521c));
    m.add(new CylinderGeometry(0.028, 0.02, 0.034, 9), chef(0.183), white);
    g.add(new Mesh(m.build(), matter({ grain: 0.2, scale: 20, rough: 0.6 })));

    const n = 70,
      r = rng(55),
      seeds = new BufferGeometry();
    seeds.setAttribute(
      'position',
      new BufferAttribute(
        Float32Array.from({ length: n * 3 }, () => r()),
        3
      )
    );
    const flakes = new Points(
      seeds,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: time, shaken: this.shaken },
        vertexShader: `uniform float t, shaken; varying float a; void main() {
          float fall = fract(position.y - t * (.05 + .09 * position.z)), y = fall * 2. - 1.;
          float turn = position.x * 40. + t * (.3 + shaken * 5.) * (.5 + position.z);
          float out_ = sqrt(max(0., 1. - y * y)) * sqrt(position.z) * .92;
          a = step(position.x, shaken) * smoothstep(-.72, -.6, y);
          vec4 v = modelViewMatrix * vec4(vec3(cos(turn) * out_, y * .92, sin(turn) * out_) * ${R} + vec3(0., ${up}, 0.), 1.);
          gl_Position = projectionMatrix * v; gl_PointSize = max(1.4, projectionMatrix[1][1] * 5.5 / -v.z); }`,
        fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(1.3, 1.3, 1.4, a); }',
      })
    );
    flakes.frustumCulled = false;
    const glass = new Mesh(
      new SphereGeometry(R, 24, 16),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader:
          'varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
        // Clear in the middle, bright at the rim, with the window and the fire caught in it.
        fragmentShader: `varying vec3 n, v; void main() { vec3 q = normalize(n);
          float rim = pow(max(1. - abs(dot(q, normalize(v))), 0.), 2.6);
          float pane = smoothstep(.93, .97, dot(q, normalize(vec3(-.45, .62, .64)))), hot = smoothstep(.80, 1., dot(q, normalize(vec3(.2, -.75, .6))));
          gl_FragColor = vec4(vec3(.55, .62, .78) * rim + vec3(1.5, 1.2, .95) * pane + vec3(.8, .32, .08) * hot * .5 + vec3(.03, .045, .07), 1.); }`,
      })
    );
    glass.position.y = up;
    flakes.renderOrder = 1;
    glass.renderOrder = 2;
    g.add(flakes, glass);
    return g;
  }

  private clockwork(): Group {
    const g = new Group(),
      m = new Mesher(),
      tin = matter({ grain: 0.2, scale: 20, rough: 0.5, metal: 0.25 });
    m.add(new CylinderGeometry(0.17, 0.185, 0.06, 22), at(0, 0.03, 0), (p) =>
      paint(p.y > 0.05 ? 0x5e7a38 : 0x8f2f28)
    );
    m.add(new SphereGeometry(0.06, 10, 6), at(0, 0.05, 0), paint(0x4b6330));
    // The key, for winding him up. Turned to the front, clear of the computer.
    const brass = paint(0xc0913f),
      turn = 0.75,
      out = (far: number, y: number): [number, number, number] => [
        Math.cos(turn) * far,
        y,
        Math.sin(turn) * far,
      ];
    m.add(
      new CylinderGeometry(0.009, 0.009, 0.09, 6),
      at(...out(0.2, 0.035), -turn, 0, Math.PI / 2),
      brass
    );
    for (const s of [-1, 1])
      m.add(new SphereGeometry(0.026, 8, 6), at(...out(0.255, 0.035 + s * 0.024)), brass);
    g.add(new Mesh(m.build(), tin));
    const him = new Mesh(wildOne(), tin);
    him.scale.setScalar(0.2);
    him.position.set(0.095, 0.06, 0);
    him.rotation.y = Math.PI;
    this.toy.add(him);
    g.add(this.toy);
    return g;
  }

  private computer(): Group {
    const g = new Group(),
      m = new Mesher(),
      beige = paint(0xcfc2a0);
    m.add(chunk(0.3, 0.07, 0.24, 0.012, 0), at(0, 0.035, 0), beige);
    m.add(chunk(0.31, 0.25, 0.2, 0.03, 0), at(0, 0.215, -0.01), beige);
    m.add(chunk(0.24, 0.18, 0.02, 0.01, 0), at(0, 0.225, 0.092), paint(0x39352c));
    m.add(chunk(0.09, 0.012, 0.01, 0.003, 0, 0, 1, 1, 1), at(0.07, 0.042, 0.122), paint(0x4a4438));
    m.add(
      chunk(0.016, 0.016, 0.01, 0.003, 0, 0, 1, 1, 1),
      at(-0.12, 0.042, 0.122),
      paint(0x57d364)
    );
    g.add(new Mesh(m.build(), matter({ grain: 0.15, scale: 16, rough: 0.7 })));
    // Mudwick, from a long way up.
    const screen = new PlaneGeometry(0.21, 0.15, 14, 10).toNonIndexed(),
      p = screen.attributes.position!,
      r = rng(2004),
      c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 6) {
      const x = Math.floor(i / 6) % 14,
        y = Math.floor(i / 84);
      const hex =
        y > 7
          ? 0x10243a
          : x > 10
            ? 0x6b5a3c
            : x === 5 || y === 4
              ? 0xa8823e
              : r() < 0.16
                ? 0x0e5a24
                : r() < 0.06
                  ? 0xe8e04a
                  : 0x2f9a3a;
      const k = new Color(hex).multiplyScalar(1.5 + r() * 0.3);
      for (let j = 0; j < 6; j++) c.set([k.r, k.g, k.b], (i + j) * 3);
    }
    screen.setAttribute('color', new BufferAttribute(c, 3));
    const lit = new Mesh(screen, new MeshBasicMaterial({ vertexColors: true }));
    lit.position.set(0, 0.225, 0.1035);
    g.add(lit);
    g.rotation.y = -0.14;
    return g;
  }
}
