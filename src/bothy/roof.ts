// What is overhead: boards and rafters, the thatch on top of them, the sky over that, and whatever has
// been hung up to dry.
import {
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
  type Matrix4,
} from 'three';
import { BACK_Z, roofY } from './plan.ts';
import { Mesher, at, chunk, grainy, lerp, paint, rng, vary } from './kit.ts';
import { time } from './outside.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
const OAK = paint(0x6b4024),
  OLD_OAK = paint(0x46291a);
const TILT = Math.atan(0.44);

/** Adds the woodwork to `roof` and the thatch to `straw`. Gives back the sky, which is not made of wood. */
export function buildRoof(roof: Mesher, straw: Mesher, r: () => number): Group {
  const group = new Group();
  for (const s of [-1, 1]) {
    const width = 0.34;
    for (let i = 0; i < 30; i++) {
      const x = 0.1 + i * width * Math.cos(TILT);
      if (x > 9) break;
      const y = roofY(x) + 0.2;
      roof.add(
        chunk(width + 0.03, 0.05, 6.6, 0.02, 0.02, i * 7, 1, 1, 9),
        at(s * x, y + (i % 2) * 0.02, -1.45, 0, 0, -s * TILT),
        grainy(vary(OLD_OAK, r, 0.22), 2)
      );
    }
    for (let k = 0; k < 5; k++) {
      const z = -4.05 + k * 1.42,
        len = 10.2;
      const cx = (len / 2) * Math.cos(TILT);
      roof.add(
        chunk(len, 0.24, 0.2, 0.04, 0.07, k * 3 + s, 16, 2, 2),
        at(s * cx, roofY(cx) + 0.02, z, 0, 0, -s * TILT),
        grainy(vary(OAK, r, 0.1), 0)
      );
    }
    for (const x of [2.5, 5.1])
      roof.add(
        chunk(0.17, 0.17, 6.4, 0.035, 0.05, x, 2, 2, 12),
        at(s * x, roofY(x) + 0.13, -1.4, 0, 0, -s * TILT),
        grainy(OAK, 2)
      );
  }
  for (const s of [-1, 1]) {
    const e = (x: number, z: number): Vector3 => V(s * x, roofY(x) + 0.27, z);
    roof.quad(e(0, 1.8), e(9.5, 1.8), e(9.5, -4.7), e(0, -4.7), paint(0x140a0a));
    roof.quad(e(0, -4.7), e(9.5, -4.7), e(9.5, 1.8), e(0, 1.8), paint(0x140a0a));
  }
  roof.add(chunk(0.26, 0.3, 6.6, 0.05, 0.06, 2, 2, 2, 14), at(0, 6.62, -1.4), grainy(OAK, 2));
  roof.add(
    chunk(7.4, 0.32, 0.34, 0.06, 0.1, 8, 22, 2, 2),
    at(0, 4.72, BACK_Z + 0.32),
    grainy(OAK, 0)
  );
  for (const s of [-1, 1])
    roof.add(
      chunk(1.7, 0.2, 0.2, 0.04, 0.05, 4 + s, 6, 2, 2),
      at(s * 3.05, 4.05, BACK_Z + 0.34, 0, 0, -s * 0.95),
      grainy(OAK, 0)
    );

  // Where the house is cut away for the audience: a bargeboard along the edge, the thatch over it, and
  // the last of the night over that. It is only just morning, and the sun is on the other side.
  const night = new ShaderMaterial({
    uniforms: { t: time },
    vertexShader:
      'varying vec2 p; void main() { vec4 w = modelMatrix * vec4(position, 1.); p = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float t; varying vec2 p;
      float h(vec2 q) { q = fract(q * vec2(.1031, .1130)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.x * 7.); }
      void main() {
        float up = p.y - 6.75 + .44 * abs(p.x);
        vec3 c = mix(vec3(.085, .030, .075), vec3(.016, .015, .060), smoothstep(0., 3.6, up));
        for (float i = 0.; i < 2.; i++) {
          vec2 q = p * mix(3.1, 5.3, i) + i * 17., cell = floor(q);
          float n = h(cell), d = length(fract(q) - .5 - .32 * vec2(h(cell + 7.) * 2. - 1., h(cell + 3.) * 2. - 1.));
          float blink = .72 + .28 * sin(t * (1. + n * 3.) + n * 40.);
          c += vec3(.95, .85, 1.) * step(.74, n) * smoothstep(mix(.075, .06, i), 0., d) * blink * smoothstep(.3, 1.6, up) * mix(1.1, .5, i);
        }
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const q = rng(77);
  for (const s of [-1, 1]) {
    // The outline goes round the same way on both sides, so both face the audience.
    const edge = [
      new Vector2(0, roofY(0) + 0.28),
      new Vector2(s * 16, roofY(16) + 0.28),
      new Vector2(s * 16, 16),
      new Vector2(0, 16),
    ];
    const cut = new Mesh(new ShapeGeometry(new Shape(edge)), night);
    cut.position.z = 1.86;
    const side = new Mesh(new PlaneGeometry(9, 12), night);
    side.position.set(s * 13.2, 2, 4.4);
    group.add(cut, side);
    roof.add(
      chunk(11, 0.3, 0.09, 0.03, 0.05, s, 16, 2, 1),
      at(s * 5.0, roofY(5) + 0.14, 1.9, 0, 0, -s * TILT),
      grainy(OAK, 0)
    );
    thatch(straw, s, q);
  }
  return group;
}

/** Straw, laid from the eaves up, each course over the ends of the one below. */
function thatch(out: Mesher, s: number, r: () => number): void {
  const len = 10.6,
    back = paint(0x4a3320);
  out.add(
    chunk(len, 0.3, 0.2, 0.05, 0.05, 40 + s, 20, 2, 1),
    at(s * 4.75, roofY(4.75) + 0.4, 1.86, 0, 0, -s * TILT),
    back
  );
  for (let course = 0; course < 30; course++)
    for (let i = 0; i < 40; i++) {
      // Up the slope, and up through the thickness of it, from the thatch's own lower edge.
      const along = 0.36 * course + r() * 0.34,
        up = 0.17 + 0.46 * r() ** 0.8,
        lean = 0.1 + 0.16 * r(),
        long = lerp(0.3, 0.55, r()),
        w = lerp(0.012, 0.028, r()),
        z = 1.97 + 0.05 * r() + 0.002 * i;
      const x = 10.1 - along * Math.cos(TILT),
        y = roofY(x) + up;
      if (x < 0) continue;
      const c = vary(paint(0xa87f48), r, 0.3).multiplyScalar(0.45 + (0.9 * (up - 0.17)) / 0.46);
      // It points down the slope, a little steeper than the slope is.
      const dx = Math.cos(TILT - lean) * long,
        dy = -Math.sin(TILT - lean) * long,
        a = V(s * x, y + w, z),
        b = V(s * x, y - w, z),
        tip = V(s * (x + dx), y + dy, z + 0.03);
      if (s > 0) out.tri(a, b, tip, c);
      else out.tri(b, a, tip, c);
    }
}

/** What has been hung from the rafters to dry, or to be out of the way. */
export function hangings(to: { soft: Mesher; green: Mesher; metal: Mesher; glaze: Mesher }): void {
  const { soft, green, metal, glaze } = to,
    r = rng(411),
    twine = paint(0xb59a6a);
  /** Down from the rafter it is tied to. */
  const from = (x: number, z: number, drop: number): Matrix4 => {
    const top = roofY(x) - 0.08;
    soft.add(new CylinderGeometry(0.012, 0.012, drop, 4), at(x, top - drop / 2, z), twine);
    return at(x, top - drop, z, r() * 3);
  };
  const bunch = (x: number, z: number, drop: number, leaf: number, head: number | null): void => {
    const m = from(x, z, drop),
      tied = (v: Vector3): Vector3 => v.applyMatrix4(m);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4,
        out = 0.05 + 0.2 * Math.sqrt(r()),
        long = lerp(0.42, 0.66, r()),
        c = vary(paint(leaf), r, 0.3),
        tip = tied(V(Math.cos(a) * out, -long, Math.sin(a) * out)),
        mid = (w: number): Vector3 =>
          tied(
            V(
              Math.cos(a) * out * 0.7 - Math.sin(a) * w,
              -long * 0.6,
              Math.sin(a) * out * 0.7 + Math.cos(a) * w
            )
          ),
        knot = tied(V(0, 0.06, 0));
      green.tri(knot, mid(-0.035), mid(0.035), c);
      green.tri(knot, mid(0.035), mid(-0.035), c);
      green.tri(mid(0.035), mid(-0.035), tip, c);
      green.tri(mid(-0.035), mid(0.035), tip, c);
      if (head !== null && i % 2)
        soft.add(
          new SphereGeometry(0.035, 5, 4),
          at(tip.x, tip.y + 0.03, tip.z),
          vary(paint(head), r, 0.25)
        );
    }
    soft.add(new CylinderGeometry(0.045, 0.055, 0.09, 7), m, twine);
  };
  bunch(-3.0, 0.21, 0.24, 0x7f8a52, 0xa45fae);
  bunch(-3.75, 0.21, 0.34, 0x6f7f4a, null);
  bunch(-5.9, 0.21, 0.16, 0x8a7a48, 0xd2a24a);
  bunch(3.1, 0.21, 0.28, 0x7f8a52, 0xb06a9e);
  bunch(5.6, 0.21, 0.18, 0x75824c, null);
  // A string of onions.
  {
    const m = from(-4.75, 0.21, 0.12);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.2,
        R = 0.075 + (i % 3) * 0.008,
        g = new LatheGeometry(
          [
            [0.001, -1],
            [0.62, -0.78],
            [1, -0.1],
            [0.7, 0.6],
            [0.16, 1],
            [0.09, 1.5],
          ].map(([x, y]) => new Vector2(x! * R, y! * R)),
          8
        );
      glaze.add(
        g,
        m
          .clone()
          .multiply(
            at(
              Math.cos(a) * 0.075,
              -0.1 - i * 0.062,
              Math.sin(a) * 0.075,
              0,
              Math.sin(a) * 0.5,
              -Math.cos(a) * 0.5
            )
          ),
        vary(paint(0xc98238), r, 0.2)
      );
    }
  }
  // Two copper pans.
  for (const [x, R] of [
    [3.95, 0.27],
    [4.7, 0.2],
  ] as const) {
    const m = from(x, 0.21, 0.1),
      copper = paint(0xd9935f);
    metal.add(
      chunk(0.045, 0.5, 0.02, 0.008, 0, 0, 1, 2, 1),
      m.clone().multiply(at(0, -0.25, 0)),
      paint(0x3a2f2c)
    );
    metal.add(
      new LatheGeometry(
        [
          [0.001, 0],
          [0.3, 0],
          [0.6, 0],
          [0.84, 0],
          [0.9, 0.02],
          [0.95, 0.09],
          [1, 0.4],
          [0.95, 0.4],
        ].map(([a, y]) => new Vector2(a! * R, y! * R)),
        20
      ),
      // Its shiny side to the room.
      at(x, roofY(x) - 0.68 - R, 0.21, 0.25, -Math.PI / 2),
      copper
    );
  }
}
