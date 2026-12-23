// Tattie: a wee white dog, mostly hair. `dog.ts` decides what she does; this only shows it.
import {
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { Dog } from './dog.ts';
import { Mesher, chunk, clamp, ease, lerp, noise, paint, rng, vary } from './kit.ts';
import { at } from './room.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
const HAIR = [0xf3ead8, 0xe9dcc4, 0xfaf4e8, 0xdfd0b6].map(paint);
const SKIN = paint(0xe4d5bb),
  LID = paint(0xd6c6ac);
/** She is drawn at one size and shown at this. */
const BIG = 1.3;
/** Half her length, and how far her middle is from her hips. */
const LONG = 0.29,
  HIPS = 0.16;

/** A tuft: a short ribbon that grows `out`, and is let down, and laid `back`, by its own weight. */
function tuft(
  m: Mesher,
  root: Vector3,
  out: Vector3,
  len: number,
  w: number,
  drop: number,
  c: Color,
  back = 0
): void {
  const n = 3,
    side = V(-out.z, 0, out.x);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize().multiplyScalar(w);
  let p = root;
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n,
      q = root
        .clone()
        .addScaledVector(out, len * t)
        .add(
          V(
            (noise(root.x * 40, t * 3, root.z * 40) - 0.5) * len * 0.3,
            -len * drop * t * t,
            -len * back * t * t
          )
        ),
      a = side.clone().multiplyScalar(1 - 0.9 * (i / n) ** 2),
      b = side.clone().multiplyScalar(1 - 0.9 * t * t);
    const shade = c.clone().multiplyScalar(0.72 + 0.34 * t);
    if (i < n - 1)
      m.quad(p.clone().sub(a), p.clone().add(a), q.clone().add(b), q.clone().sub(b), shade);
    else m.tri(p.clone().sub(a), p.clone().add(a), q, shade);
    p = q;
  }
}

export class Tattie {
  group = new Group();
  private torso = new Group();
  private head = new Group();
  private tail = new Group();
  private tongue: Mesh;
  private legs: Group[] = [];
  private ears: Group[] = [];
  private awake: Mesh;
  private asleep: Mesh;
  private gaze = 0;
  private nod = 0;
  private tilt = 0;
  private puffed = 0;
  private licking = 0;
  private open = 0;
  private blink = 2;
  private middle = new Vector3();

  constructor() {
    const r = rng(1787),
      hair = (): Color => vary(HAIR[Math.floor(r() * HAIR.length)]!, r, 0.07);
    const fur = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide });
    // Lit as one soft thing: each hair is as bright as the dog is there, whichever side of it shows.
    fur.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'
      );
    };
    const coat = (m: Mesher, soften?: (p: Vector3) => Vector3): Mesh => {
      const g = m.build([], false);
      if (soften) fluff(g, soften);
      const o = new Mesh(g, fur);
      o.receiveShadow = true;
      return o;
    };
    /** What the hair grows on. It throws the shadow, which is a lot less to draw than every hair. */
    const under = (g: BufferGeometry, where: Matrix4): Mesh => {
      const m = new Mesher();
      m.add(g, where, SKIN);
      const o = new Mesh(m.build([], false), fur);
      o.castShadow = o.receiveShadow = true;
      return o;
    };

    /* Middle. Its own origin is her middle, and she faces +z. */
    const body = new Mesher(),
      barrel = new SphereGeometry(1, 16, 12);
    barrel.scale(0.165, 0.165, LONG);
    this.torso.add(under(barrel, at(0, 0, 0)));
    for (let i = 0; i < 1100; i++) {
      const z = lerp(-0.98, 0.98, r()),
        w = Math.sqrt(1 - z * z),
        a = r() * Math.PI * 2,
        n = V(Math.cos(a), Math.sin(a), 0),
        low = clamp(0.35 - n.y, 0, 1);
      tuft(
        body,
        V(n.x * 0.16 * w, n.y * 0.16 * w, z * LONG),
        n
          .clone()
          .multiplyScalar(0.55)
          .add(V(0, 0, z > 0.75 ? 0.35 : -0.75)),
        lerp(0.065, 0.1, r()) + low * 0.035,
        0.0125,
        0.5 + low * 0.6,
        hair(),
        // Between down and back, so that it hangs right whether she stands or sits.
        low * 0.8
      );
    }
    this.torso.add(coat(body, (p) => V(p.x, p.y, p.z * 0.25)));

    /* Tail: a carrot. */
    const t = new Mesher();
    t.add(new ConeGeometry(0.035, 0.24, 7), at(0, 0.12, 0), SKIN);
    for (let i = 0; i < 90; i++) {
      const y = r() * 0.24,
        a = r() * Math.PI * 2,
        w = 0.032 * (1 - y / 0.26);
      tuft(
        t,
        V(Math.cos(a) * w, y, Math.sin(a) * w),
        V(Math.cos(a) * 0.45, 0.8, Math.sin(a) * 0.45),
        lerp(0.05, 0.09, r()),
        0.012,
        0.2,
        hair()
      );
    }
    this.tail.add(coat(t, (p) => V(p.x, 0.02, p.z)));
    this.tail.position.set(0, 0.1, -LONG + 0.05);
    this.torso.add(this.tail);

    /* Legs hang from their own origins. */
    for (let k = 0; k < 4; k++) {
      const m = new Mesher(),
        g = new Group();
      m.add(new CylinderGeometry(0.05, 0.045, 0.28, 8), at(0, -0.15, 0), SKIN);
      m.add(chunk(0.1, 0.06, 0.13, 0.028, 0, 0, 3, 2, 3), at(0, -0.3, 0.02), HAIR[1]!, {
        round: true,
      });
      if (k > 1) {
        // Haunches.
        m.add(new SphereGeometry(0.088, 10, 8), at(0, -0.03, 0.01), SKIN);
        for (let i = 0; i < 120; i++) {
          const n = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
          tuft(
            m,
            n
              .clone()
              .multiplyScalar(0.084)
              .add(V(0, -0.03, 0.01)),
            n.clone().add(V(0, -0.5, 0)),
            lerp(0.05, 0.08, r()),
            0.0125,
            0.3,
            hair()
          );
        }
      }
      for (let i = 0; i < 110; i++) {
        const y = -r() * 0.27,
          a = r() * Math.PI * 2;
        tuft(
          m,
          V(Math.cos(a) * 0.04, y, Math.sin(a) * 0.04),
          V(Math.cos(a) * 0.35, -0.7, Math.sin(a) * 0.35),
          Math.min(lerp(0.06, 0.1, r()), (0.33 + y) / 1.1),
          0.013,
          0.3,
          hair()
        );
      }
      const leg = coat(m, (p) => V(p.x, 0.03, p.z));
      leg.castShadow = true;
      g.add(leg);
      this.legs.push(g);
      this.group.add(g);
    }

    /* Head. */
    const h = new Mesher();
    this.head.add(under(new SphereGeometry(0.125, 14, 11), at(0, 0, 0)));
    h.add(chunk(0.115, 0.095, 0.17, 0.04, 0, 0, 4, 4, 4), at(0, -0.035, 0.14), HAIR[0]!, {
      round: true,
    });
    // Out from the face all the way round, like a chrysanthemum.
    for (let i = 0; i < 900; i++) {
      const y = lerp(-1, 1, r()),
        a = r() * Math.PI * 2,
        w = Math.sqrt(1 - y * y),
        n = V(Math.cos(a) * w, y, Math.sin(a) * w);
      // Leave her something to see out of.
      if (n.z > 0.62 && n.y > -0.35) continue;
      const face = clamp(n.z * 1.6 + 0.4);
      tuft(
        h,
        n.clone().multiplyScalar(0.118),
        n
          .clone()
          .multiplyScalar(0.95)
          .add(V(0, 0, face * 0.25 - (1 - face) * 0.45)),
        lerp(0.075, 0.12, r()) * (n.y < -0.3 ? 1.2 : 1),
        0.0135,
        0.28,
        hair()
      );
    }
    // A moustache and a beard.
    for (let i = 0; i < 170; i++) {
      const s = r() < 0.5 ? -1 : 1,
        z = lerp(0.1, 0.215, r());
      tuft(
        h,
        V(s * lerp(0.02, 0.056, r()), lerp(-0.075, -0.01, r()), z),
        V(s * 0.65, -0.35, 0.3),
        lerp(0.05, 0.095, r()),
        0.011,
        0.6,
        hair()
      );
    }
    // Eyebrows, brushed up and apart.
    for (let i = 0; i < 90; i++) {
      const s = r() < 0.5 ? -1 : 1;
      tuft(
        h,
        V(s * lerp(0.005, 0.085, r()), lerp(0.075, 0.105, r()), lerp(0.07, 0.1, r())),
        V(s * 0.35, 0.75, 0.42),
        lerp(0.05, 0.085, r()),
        0.012,
        0.25,
        hair()
      );
    }
    this.head.add(coat(h, (p) => V(p.x, p.y + 0.02, p.z + 0.01)));
    const wet = new MeshStandardMaterial({ vertexColors: true, roughness: 0.25 }),
      black = paint(0x14100f),
      face = (m: Mesher): Mesh => {
        const o = new Mesh(m.build([], false), wet);
        this.head.add(o);
        return o;
      };
    const trim = new Mesher(),
      open = new Mesher(),
      shut = new Mesher();
    trim.add(new SphereGeometry(0.03, 12, 9).scale(1.15, 0.9, 0.8), at(0, -0.005, 0.228), black);
    // Her collar, and a tag with her name on that nobody can read from there.
    const neck = at(0, -0.12, -0.03, 0, 0.5);
    trim.add(new TorusGeometry(0.125, 0.017, 7, 22).rotateX(Math.PI / 2), neck, paint(0xa32230));
    trim.add(
      new CylinderGeometry(0.026, 0.026, 0.006, 14).rotateX(Math.PI / 2),
      neck.clone().multiply(at(0, -0.045, 0.165)),
      paint(0xe0b04a)
    );
    for (const s of [-1, 1]) {
      open.add(new SphereGeometry(0.029, 14, 10), at(s * 0.058, 0.032, 0.107), black);
      open.add(
        new SphereGeometry(0.0075, 7, 5),
        at(s * 0.058 + 0.008, 0.045, 0.1335),
        new Color(9, 7.6, 5.8)
      );
      // Shut, it is a line that curves down.
      shut.add(new SphereGeometry(0.0315, 12, 9), at(s * 0.058, 0.032, 0.107), LID);
      shut.add(
        new TorusGeometry(0.026, 0.0042, 4, 10, Math.PI * 0.8),
        at(s * 0.06, 0.03, 0.132, s * 0.35, 0.1, Math.PI * 1.1),
        black
      );
      // Ears: small, sharp and always up.
      const ear = new Mesher(),
        e = new Group();
      const [a, b, c, tip] = [
        V(-0.046, 0, 0),
        V(0.046, 0, 0),
        V(0, 0, -0.03),
        V(s * 0.008, 0.125, 0.004),
      ];
      ear.tri(a, b, tip, paint(0xe0a898));
      ear.tri(b, c, tip, HAIR[1]!);
      ear.tri(c, a, tip, HAIR[1]!);
      for (let i = 0; i < 44; i++) {
        const y = r() * 0.8,
          w = (r() < 0.5 ? -1 : 1) * 0.044 * (1 - y);
        tuft(
          ear,
          V(w + s * 0.008 * y, y * 0.125, -0.004),
          V(Math.sign(w) * 0.25, 0.8, 0.1),
          lerp(0.025, 0.05, r()),
          0.009,
          0.1,
          hair()
        );
      }
      e.add(coat(ear));
      e.position.set(s * 0.076, 0.1, 0.0);
      this.ears.push(e);
      this.head.add(e);
    }
    face(trim);
    this.awake = face(open);
    this.asleep = face(shut);
    this.tongue = new Mesh(
      chunk(0.05, 0.012, 0.085, 0.005, 0, 0, 3, 1, 3),
      new MeshStandardMaterial({ color: 0xd8646e, roughness: 0.45 })
    );
    this.head.add(this.tongue);
    this.group.add(this.torso, this.head);
    this.group.scale.setScalar(BIG);
  }

  /** Where she is to be clapped. */
  get face(): Vector3 {
    return this.middle
      .copy(this.head.position)
      .multiplyScalar(BIG)
      .applyAxisAngle(UP, this.group.rotation.y)
      .add(this.group.position);
  }
  lick(): void {
    this.licking = 1.1;
  }
  bark(): void {
    this.open = 1;
  }

  update(dog: Dog, dt: number, t: number): void {
    const { up } = dog,
      sit = dog.sit * up,
      stand = up * (1 - dog.sit),
      lie = 1 - up,
      th = dog.stride * Math.PI * 2,
      run = clamp(dog.speed / 2);
    this.group.position.set(dog.x, dog.y, dog.z);
    this.group.rotation.y = dog.yaw;

    // Everything hangs off her hips.
    const pitch = sit * 0.86 + (dog.y > 0 ? 0.12 : 0) + Math.cos(th * 2) * 0.05 * run,
      hipY = stand * 0.4 + sit * 0.2 + lie * 0.165 + Math.abs(Math.sin(th)) * 0.035 * run,
      cos = Math.cos(pitch),
      sin = Math.sin(pitch);
    this.torso.position.set(0, hipY + sin * HIPS, cos * HIPS - HIPS);
    this.torso.rotation.x = -pitch;
    const breath = 1 + Math.sin(t * lerp(3.4, 1.5, lie)) * 0.022;
    this.torso.scale.set(breath * (1 + lie * 0.1), breath * (1 - lie * 0.12), 1);

    // Which way her head goes: towards what she is looking at, as far as a neck will let it.
    let way = Math.atan2(dog.look.x - dog.x, dog.look.z - dog.z) - dog.yaw;
    way -= Math.PI * 2 * Math.round(way / (Math.PI * 2));
    // Now and then something has to be considered from the side, or whoever is watching looked at.
    const thinks = sit > 0.8 && !dog.sniffing && t % 11 < 2.6;
    if (thinks) way = -dog.yaw;
    const off = Math.hypot(dog.look.x - dog.x, dog.look.z - dog.z);
    this.gaze = ease(this.gaze, dog.sleeping ? 0.25 : clamp(way, -1.15, 1.15), 7, dt);
    const sniff = dog.sniffing ? 0.22 + Math.sin(t * 17) * 0.045 : 0;
    this.nod = ease(
      this.nod,
      dog.sleeping ? 0.12 : sniff - (off < 2.6 ? 0.1 : 0) - this.open * 0.35,
      9,
      dt
    );
    this.tilt = ease(this.tilt, thinks ? 0.36 : lie * 0.14, 5, dt);
    this.head.position.set(
      0,
      hipY + sin * (HIPS + LONG) + stand * 0.2 + sit * 0.13 + lie * 0.055 - sniff * 0.2,
      cos * (HIPS + LONG) - HIPS + stand * 0.07 + sit * 0.06 + lie * 0.05 + sniff * 0.22
    );
    this.head.rotation.set(this.nod, this.gaze, this.tilt, 'YXZ');

    this.legs.forEach((g, i) => {
      const s = i % 2 ? 1 : -1,
        front = i < 2,
        // Trotting: opposite corners go together.
        swing = Math.sin(th + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 * run,
        lift = Math.max(0, Math.cos(th + (i === 0 || i === 3 ? 0 : Math.PI))) * 0.05 * run;
      if (front) {
        g.position.set(
          s * 0.085,
          stand * 0.325 + sit * 0.33 + lie * 0.06 + lift,
          stand * 0.2 + sit * 0.1 + lie * 0.2
        );
        g.rotation.set(-lie * 1.52 + swing, lie * s * -0.12, 0);
      } else {
        g.position.set(
          s * lerp(0.09, 0.14, Math.max(sit, lie)),
          stand * 0.325 + sit * 0.085 + lie * 0.07 + lift,
          -0.2 + sit * 0.02 + lie * 0.02
        );
        g.rotation.set(-(sit + lie) * 1.45 - swing, (sit + lie) * s * 0.3, 0);
      }
    });

    const wag = dog.wag * Math.sin(t * (9 + dog.wag * 9));
    this.tail.rotation.set(-0.35 - lie * 0.75 + sit * 0.3, 0, wag * 0.62);
    this.ears.forEach((e, i) => {
      const twitch = Math.sin(t * 0.9 + i * 2.1) > 0.985 ? Math.sin(t * 40) * 0.22 : 0;
      e.rotation.set(-lie * 0.3 - run * 0.25, 0, (i ? -1 : 1) * 0.16 + twitch);
    });

    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.8 + Math.random() * 4;
    const shut = (dog.sleeping && lie > 0.3) || this.blink < 0.14;
    this.asleep.visible = shut;
    this.awake.visible = !shut;

    this.open = ease(this.open, 0, 7, dt);
    this.puffed = ease(this.puffed, dog.speed > 2 ? 1 : 0, dog.speed > 2 ? 0.8 : 0.22, dt);
    this.licking = Math.max(0, this.licking - dt);
    // Out after a run, and out for something that smells good.
    const out = Math.max(
      this.puffed > 0.35 && !dog.sleeping ? 0.8 + Math.sin(t * 15) * 0.12 : 0,
      this.licking > 0 ? Math.abs(Math.sin(this.licking * 5.7)) : 0
    );
    this.tongue.visible = out > 0.05;
    this.tongue.position.set(
      this.licking > 0 ? Math.sin(this.licking * 5.7) * 0.02 : 0.008,
      -0.078 - out * 0.012,
      0.165 + out * 0.055
    );
    this.tongue.rotation.x = 0.5 + (this.licking > 0 ? -0.7 * out : 0.35);
  }
}
const UP = new Vector3(0, 1, 0);

/** Turns each corner most of the way towards where the whole thing faces there. */
function fluff(g: BufferGeometry, out: (p: Vector3) => Vector3): void {
  const p = g.attributes.position as BufferAttribute,
    n = g.attributes.normal as BufferAttribute,
    v = new Vector3(),
    was = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const to = out(v.fromBufferAttribute(p, i)).normalize();
    was.fromBufferAttribute(n, i);
    if (was.dot(to) < 0) was.negate();
    to.multiplyScalar(0.72).addScaledVector(was, 0.28).normalize();
    n.setXYZ(i, to.x, to.y, to.z);
  }
}
