// The things on the floor that roll and slide: neeps, and a curling stone.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  TubeGeometry,
  CatmullRomCurve3,
  Vector2,
  Vector3,
} from 'three';
import {
  at,
  Mesher,
  clamp,
  contacts,
  lerp,
  matter,
  noise,
  paint,
  rng,
  smooth,
  vary,
} from './kit.ts';
import { SOLIDS } from './plan.ts';
import type { Dog } from './dog.ts';
import { HAGGIS, type Room } from './sim.ts';

const turned = (profile: readonly (readonly [number, number])[], seg: number): LatheGeometry =>
  new LatheGeometry(
    [...profile].sort((a, b) => a[1] - b[1]).map(([x, y]) => new Vector2(x, y)),
    seg
  );

/** A leaf cut from a strip: a stalk that opens into a blade with a crimped edge. */
function leaf(len: number, wide: number, r: () => number): BufferGeometry {
  const rows = 7,
    pos: number[] = [];
  const at = (i: number, side: number): [number, number, number] => {
    const t = i / rows,
      blade = smooth(0.25, 0.55, t) * Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.4) ** 2)),
      w = lerp(0.011, wide, blade) * (1 + 0.25 * Math.sin(i * 2.6 + side));
    return [len * t * t * 0.55, len * (t - t * t * 0.28), side * w + Math.sin(i * 1.9) * 0.004];
  };
  const fold = (i: number): number => 0.02 * smooth(0.3, 0.7, i / rows) * (0.7 + r() * 0.3);
  const lift = Array.from({ length: rows + 1 }, (_, i) => fold(i));
  for (let i = 0; i < rows; i++)
    for (const s of [-1, 1]) {
      const a = at(i, 0),
        b = at(i + 1, 0),
        c = at(i + 1, s),
        d = at(i, s);
      c[0] -= lift[i + 1]!;
      d[0] -= lift[i]!;
      for (const face of [
        [a, b, c],
        [a, c, d],
        [a, c, b],
        [a, d, c],
      ])
        pos.push(...face.flat());
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return g;
}

export function neep(seed: number): Group {
  const g = new Group(),
    m = new Mesher(),
    r = rng(seed);
  const purple = paint(0x7d2f62),
    deep = paint(0x521f4c),
    cream = paint(0xe6d2a0),
    earth = paint(0x9c7f55),
    phase = r() * 6;
  const body = turned(
    [
      [0.001, -0.235],
      [0.03, -0.228],
      [0.075, -0.205],
      [0.135, -0.165],
      [0.186, -0.11],
      [0.218, -0.045],
      [0.229, 0.02],
      [0.217, 0.085],
      [0.182, 0.142],
      [0.13, 0.182],
      [0.075, 0.2],
      [0.045, 0.197],
      [0.001, 0.19],
    ],
    24
  );
  // No neep is quite round.
  const p = body.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i)),
      k = 1 + 0.022 * Math.sin(a * 2 + phase) + 0.014 * Math.sin(a * 5 + phase * 2);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  m.add(body, at(0, 0, 0), (v) => {
    const a = Math.atan2(v.x, v.z),
      edge = 0.03 + 0.022 * Math.sin(a * 5 + phase) + 0.014 * Math.sin(a * 11);
    return cream
      .clone()
      .lerp(purple, smooth(edge - 0.035, edge + 0.03, v.y))
      .lerp(deep, smooth(0.13, 0.2, v.y) * 0.6)
      .lerp(earth, smooth(-0.12, -0.22, v.y) * 0.6)
      .multiplyScalar(0.94 + 0.12 * noise(a * 4, v.y * 30, seed));
  });
  // The root, with a bend in it, and where last year's leaves were cut.
  m.add(
    new TubeGeometry(
      new CatmullRomCurve3([
        new Vector3(0, -0.215, 0),
        new Vector3(0.006, -0.245, 0.004),
        new Vector3(0.03, -0.262, 0.012),
        new Vector3(0.07, -0.262, 0.03),
      ]),
      6,
      0.012,
      6
    ),
    at(0, 0, 0, phase),
    earth
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r() * 0.4,
      len = lerp(0.15, 0.25, r()),
      green = vary(paint(0x5f8436), r, 0.22),
      stalk = paint(0x9aa65a);
    m.add(
      leaf(len, lerp(0.03, 0.048, r()), r),
      at(Math.cos(a) * 0.022, 0.185, Math.sin(a) * 0.022, -a, 0, lerp(-0.02, 0.22, r())),
      (v) => stalk.clone().lerp(green, clamp((v.y - 0.23) * 14))
    );
  }
  g.add(new Mesh(m.build([], false), matter({ grain: 0.16, scale: 26, rough: 0.52 })));
  return g;
}

export function stone(): Group {
  const g = new Group(),
    m = new Mesher(),
    r = rng(1511),
    // Ailsa Craig blue hone, polished, with a dull band where stones meet.
    blue = paint(0x69747f),
    band = paint(0xa4abb0),
    cup = paint(0x8d959b);
  m.add(
    turned(
      [
        [0.001, 0],
        [0.13, 0.002],
        [0.2, 0.012],
        [0.27, 0.035],
        [0.322, 0.07],
        [0.349, 0.108],
        [0.355, 0.112],
        [0.356, 0.142],
        [0.355, 0.172],
        [0.349, 0.176],
        [0.322, 0.214],
        [0.27, 0.249],
        [0.2, 0.272],
        [0.12, 0.281],
        [0.118, 0.275],
        [0.001, 0.274],
      ],
      44
    ),
    at(0, 0, 0),
    (v) => {
      const out = Math.hypot(v.x, v.z);
      return v.y > 0.108 && v.y < 0.176 && out > 0.351
        ? band
        : v.y > 0.27 && out < 0.119
          ? cup
          : blue;
    }
  );
  const granite = new Mesh(
    m.build([], false),
    matter({ kind: 'stone', grain: 0.7, rough: 0.36, relief: 0.06 })
  );
  const red = new MeshStandardMaterial({ color: 0xa8161f, roughness: 0.28 }),
    steel = new MeshStandardMaterial({ color: 0xb9bdc4, roughness: 0.3, metalness: 0.8 });
  // A goose-necked handle: up out of the middle, over, and back along the top.
  const neck = new CatmullRomCurve3([
    new Vector3(0, 0.27, 0),
    new Vector3(0, 0.325, 0),
    new Vector3(-0.016, 0.372, 0),
    new Vector3(-0.065, 0.394, 0),
    new Vector3(-0.13, 0.392, 0),
    new Vector3(-0.2, 0.383, 0),
  ]);
  const h = new Mesher(),
    white = paint(0xffffff);
  h.add(new TubeGeometry(neck, 22, 0.022, 10), at(0, 0, 0), white);
  h.add(
    turned(
      [
        [0.001, -0.022],
        [0.016, -0.016],
        [0.022, 0],
        [0.016, 0.016],
        [0.001, 0.022],
      ],
      12
    ),
    at(-0.2, 0.383, 0),
    white
  );
  h.add(
    turned(
      [
        [0.075, 0],
        [0.072, 0.01],
        [0.04, 0.018],
        [0.026, 0.03],
        [0.022, 0.034],
      ],
      22
    ),
    at(0, 0.274, 0),
    white
  );
  const handle = new Mesh(h.build([], false), red),
    bolt = new Mesh(
      turned(
        [
          [0.014, 0],
          [0.014, 0.008],
          [0.001, 0.01],
        ],
        6
      ),
      steel
    );
  bolt.position.set(-0.004, 0.392, 0);
  bolt.rotation.z = r() * 0.1;
  bolt.receiveShadow = true;
  handle.add(bolt);
  g.add(granite, handle);
  return g;
}

/** Tell the floor where everything is standing. */
export function settle(room: Room, dog: Dog): void {
  const { balls, egg, eggAt, boxes, boxWay } = contacts;
  room.loose.forEach((t, i) => {
    const tall = t.kind === 'stone' ? 0.15 : t.r;
    balls.value[i]?.set(t.x, t.away > 0 ? -9 : t.y + tall, t.z, t.away > 0 ? 0.001 : t.r * 0.96);
  });
  const c = Math.cos(room.yaw),
    s = Math.sin(room.yaw);
  egg.value.set(c, s, HAGGIS.short / HAGGIS.long, HAGGIS.short * 0.98);
  eggAt.value.set(room.x, room.y + HAGGIS.short * room.squash, room.z, 0);
  boxes.value[SOLIDS.length]!.set(dog.x, dog.z, 0.02, 0.2);
  boxWay.value[SOLIDS.length]!.set(Math.cos(dog.yaw), Math.sin(dog.yaw), 0.1, 0);
  SOLIDS.forEach((o, i) => {
    if (o.kind === 'round') {
      boxes.value[i]!.set(o.x, o.z, 0, 0);
      boxWay.value[i]!.set(1, 0, o.r * 0.82, 0);
    } else {
      boxes.value[i]!.set(o.x, o.z, o.hx - 0.04, o.hz - 0.04);
      boxWay.value[i]!.set(Math.cos(o.yaw), Math.sin(o.yaw), 0.04, 0);
    }
  });
}

/** The dark patch under him where the ground is not the bothy's floor. */
export class Footprint {
  mesh = new Mesh(
    new PlaneGeometry(2.5, 2.1),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      uniforms: { dark: { value: 0 } },
      vertexShader:
        'varying vec2 u; void main() { u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'uniform float dark; varying vec2 u; void main() { float k = max(0., 1. - dot(u, u)); gl_FragColor = vec4(.05, .03, .10, pow(k, 1.5) * dark); }',
    })
  );
  private up = new Vector3();

  /** `him` is in the space of `world`, which is what `ground` measures as well. */
  under(world: Group, him: Vector3, yaw: number, ground: (x: number, z: number) => number): void {
    const { mesh, up } = this,
      y = ground(him.x, him.z),
      e = 0.3;
    if (mesh.parent !== world) world.add(mesh);
    up.set(
      ground(him.x - e, him.z) - ground(him.x + e, him.z),
      2 * e,
      ground(him.x, him.z - e) - ground(him.x, him.z + e)
    ).normalize();
    mesh.position.set(him.x, y, him.z).addScaledVector(up, 0.03);
    mesh.quaternion.setFromUnitVectors(FACE, up);
    mesh.rotateZ(yaw);
    mesh.visible = him.z < -0.2;
    mesh.material.uniforms.dark!.value = 0.8 * Math.max(0, 1 - Math.max(0, him.y - y) * 1.1);
  }
}
const FACE = new Vector3(0, 0, 1);
