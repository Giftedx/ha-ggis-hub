// The coo. She has put her head in over the sill to see what is going on.
import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { at, Mesher, chunk, clamp, ease, lerp, noise, paint, rng, vary } from './kit.ts';
import { crownGeometry } from './haggis.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
const NOSE = V(0, 0.1, 0.2);
const HAIR = [0xb4602a, 0xa3511f, 0xc9753a, 0x8f441b, 0xd48a4c].map(paint);

export class Coo {
  group = new Group();
  private head = new Group();
  private jaw = new Group();
  private ears = [new Group(), new Group()];
  private lids: Mesh[] = [];
  private blink = 2;
  private flick = 1;
  private startle = 0;
  private moo = 0;
  private yaw = 0;
  private pitch = 0;
  private nodding = 0;
  private hat: Mesh | null = null;
  private middle = new Vector3();

  constructor() {
    const r = rng(404);
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide });
    const mesh = (m: Mesher): Mesh => {
      const o = new Mesh(m.build([], false), mat);
      o.castShadow = o.receiveShadow = true;
      return o;
    };
    /** One lock of hair: a tapering ribbon that falls from a root. */
    const lock = (
      m: Mesher,
      root: Vector3,
      out: Vector3,
      len: number,
      w: number,
      c: Color,
      droop = 1
    ): void => {
      const n = 4,
        side = V(-out.z, 0, out.x).normalize().multiplyScalar(w);
      if (side.lengthSq() < 1e-6) side.set(w, 0, 0);
      let p = root.clone();
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n,
          q = root
            .clone()
            .addScaledVector(out, len * t * (1 - t * 0.35))
            .add(V((noise(root.x * 30, t * 3) - 0.5) * 0.05, -len * droop * t * t, 0));
        const a = side.clone().multiplyScalar(1 - i / n),
          b = side.clone().multiplyScalar(1 - t);
        m.quad(
          p.clone().sub(a),
          p.clone().add(a),
          q.clone().add(b),
          q.clone().sub(b),
          c.clone().multiplyScalar(0.8 + 0.4 * t)
        );
        p = q;
      }
    };
    const hair = (): Color => vary(HAIR[Math.floor(r() * HAIR.length)]!, r, 0.2);

    // Back and shoulders, outside in the morning.
    const body = new Mesher(),
      trunk = new SphereGeometry(1, 14, 10);
    trunk.scale(0.62, 0.62, 1.25);
    body.add(trunk, at(0, -0.62, -1.7), HAIR[3]!);
    for (let i = 0; i < 520; i++) {
      const a = r() * Math.PI,
        z = (r() - 0.5) * 2.3,
        w = Math.sqrt(Math.max(0, 1 - (z / 1.25) ** 2));
      const n = V(Math.cos(a), Math.sin(a), 0);
      lock(
        body,
        V(n.x * 0.61 * w, -0.62 + n.y * 0.61 * w, -1.7 + z),
        n
          .clone()
          .multiplyScalar(0.5)
          .add(V(0, 0, r() * 0.5)),
        lerp(0.2, 0.42, r()),
        0.03,
        hair(),
        0.9
      );
    }
    const neck = new SphereGeometry(0.42, 10, 8);
    neck.scale(0.85, 0.9, 1.2);
    body.add(neck, at(0, -0.2, -0.62), HAIR[3]!);
    for (let i = 0; i < 220; i++) {
      const a = r() * Math.PI * 1.3 - 0.5,
        z = (r() - 0.5) * 0.8,
        n = V(Math.cos(a), Math.sin(a), 0.1);
      lock(
        body,
        V(n.x * 0.36, -0.2 + n.y * 0.38, -0.62 + z),
        n.clone().multiplyScalar(0.4),
        lerp(0.2, 0.4, r()),
        0.03,
        hair(),
        1.1
      );
    }
    this.group.add(mesh(body));

    const h = new Mesher();
    h.add(
      chunk(0.44, 0.42, 0.5, 0.15, 0.03, 1, 5, 5, 5),
      at(0, 0.05, -0.05),
      (p) => HAIR[1]!.clone().lerp(HAIR[2]!, noise(p.x * 9, p.y * 9, p.z * 9)),
      { round: true }
    );
    h.add(chunk(0.32, 0.3, 0.42, 0.12, 0.02, 2, 5, 5, 5), at(0, -0.1, 0.28, 0, 0.2), HAIR[2]!, {
      round: true,
    });
    const nose = paint(0xc99a86);
    h.add(
      chunk(0.35, 0.24, 0.17, 0.085, 0.015, 3, 5, 4, 3),
      at(0, -0.16, 0.5, 0, 0.15),
      (p) => nose.clone().lerp(paint(0x8a5b52), noise(p.x * 12, p.y * 12, 3) * 0.6),
      { round: true }
    );
    const eyes = new Mesher(),
      glints = new Mesher(),
      lids = new Mesher(),
      white = paint(0xffffff);
    for (const s of [-1, 1]) {
      const nos = new SphereGeometry(0.03, 7, 6);
      nos.scale(1.25, 0.85, 0.5);
      h.add(nos, at(s * 0.085, -0.13, 0.583), paint(0x2d1916));
      // Horns: out, then up, dark at the tips.
      const n = 11,
        pts: Vector3[] = [],
        rad: number[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        pts.push(
          V(
            s * (0.17 + 0.78 * Math.sin(t * 1.35)),
            0.2 + 0.04 * t + 0.62 * t ** 2.6,
            -0.1 + 0.12 * Math.sin(t * 3)
          )
        );
        rad.push(0.062 * (1 - t) ** 0.7 + 0.004);
      }
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 7; k++) {
          const ring = (q: number, a: number): Vector3 => {
            const d = pts[Math.min(n, q + 1)]!.clone()
                .sub(pts[Math.max(0, q - 1)]!)
                .normalize(),
              e = V(0, 0, 1),
              f = d.clone().cross(e).normalize();
            const th = (a / 7) * Math.PI * 2;
            return pts[q]!.clone()
              .addScaledVector(e, Math.cos(th) * rad[q]!)
              .addScaledVector(f, Math.sin(th) * rad[q]!);
          };
          const c = paint(0xe6d6b4).lerp(paint(0x3a2a24), clamp((i / n - 0.62) * 3));
          h.quad(ring(i, k), ring(i + 1, k), ring(i + 1, k + 1), ring(i, k + 1), c);
        }
      // Ears, low and hairy.
      const ear = new Mesher();
      ear.add(chunk(0.3, 0.13, 0.05, 0.025, 0.01, 4, 4, 2, 1), at(s * 0.15, 0, 0), HAIR[1]!);
      for (let i = 0; i < 46; i++)
        lock(
          ear,
          V(s * r() * 0.3, 0.05 - r() * 0.05, (r() - 0.4) * 0.06),
          V(s * 0.35, 0, 0.12),
          lerp(0.14, 0.28, r()),
          0.018,
          hair(),
          1.2
        );
      const e = this.ears[s < 0 ? 0 : 1]!;
      e.add(mesh(ear));
      e.position.set(s * 0.2, 0.12, -0.12);
      this.head.add(e);
      eyes.add(new SphereGeometry(0.05, 14, 11), at(s * 0.185, 0.03, 0.2), white);
      glints.add(new SphereGeometry(0.013, 8, 6), at(s * 0.197, 0.052, 0.243), white);
      lids.add(new SphereGeometry(0.055, 12, 9), at(s * 0.185, 0, 0.2), white);
    }
    const eye = new Mesh(
      eyes.build([], false),
      new MeshStandardMaterial({ color: 0x120a08, roughness: 0.08 })
    );
    const glint = new Mesh(
      glints.build([], false),
      new MeshStandardMaterial({ color: 0, emissive: 0xffe2b8, emissiveIntensity: 2.4 })
    );
    const lid = new Mesh(
      lids.build([], false),
      new MeshStandardMaterial({ color: 0x5e2c14, roughness: 1 })
    );
    lid.position.y = 0.03;
    this.lids.push(lid);
    this.head.add(eye, glint, lid);
    // The fringe. Mostly fringe.
    for (let i = 0; i < 250; i++) {
      const x = (r() - 0.5) * 0.4,
        z = lerp(-0.18, 0.2, r()),
        gap = Math.abs(Math.abs(x) - 0.17) < 0.05 && r() < 0.62 ? 0.5 : 1;
      lock(
        h,
        V(x, 0.25 - x * x * 0.8 + r() * 0.03, z),
        V(x * 1.5 + (r() - 0.5) * 0.3, 0.12, 0.62),
        lerp(0.26, 0.42, r()) * gap,
        0.021,
        hair(),
        0.95
      );
    }
    for (let i = 0; i < 130; i++) {
      const s = r() < 0.5 ? -1 : 1;
      lock(
        h,
        V(s * lerp(0.17, 0.22, r()), lerp(-0.12, 0.16, r()), lerp(-0.28, 0.12, r())),
        V(s * 0.3, 0, 0.1),
        lerp(0.16, 0.34, r()),
        0.022,
        hair(),
        1.3
      );
    }
    this.head.add(mesh(h));
    const j = new Mesher();
    j.add(chunk(0.25, 0.1, 0.4, 0.045, 0.01, 7, 3, 2, 3), at(0, 0, 0.17), HAIR[2]!);
    // A sprig of somebody's heather.
    for (let i = 0; i < 7; i++) {
      const a = 0.5 + i * 0.12;
      j.tri(
        V(0.08, 0.05, 0.33),
        V(0.09, 0.055, 0.34),
        V(0.1 + Math.cos(a) * 0.2, 0.05 - i * 0.012, 0.33 + Math.sin(a) * 0.12),
        paint(0x55602f)
      );
      j.add(
        chunk(0.03, 0.03, 0.03, 0.01, 0, 0, 1, 1, 1),
        at(0.1 + Math.cos(a) * 0.19, 0.05 - i * 0.012, 0.33 + Math.sin(a) * 0.115),
        paint(0xa14d9c)
      );
    }
    this.jaw.add(mesh(j));
    this.jaw.position.set(0, -0.27, 0.14);
    this.head.add(this.jaw);
    this.group.add(this.head);
    this.group.position.set(1.62, 2.02, -4.62);
    this.group.rotation.y = -0.12;
    this.group.scale.setScalar(1.18);
  }

  /** Somebody has been through every door, and there was a spare. */
  crown(): void {
    if (this.hat) return;
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    this.hat = new Mesh(crownGeometry(), m);
    this.hat.castShadow = true;
    this.hat.scale.setScalar(0.62);
    this.hat.position.set(0.03, 0.27, -0.03);
    this.hat.rotation.set(-0.12, 0.3, -0.14);
    this.head.add(this.hat);
    this.startle = 1;
  }
  get face(): Vector3 {
    return this.middle.copy(this.group.position).add(NOSE);
  }
  greet(): void {
    this.moo = 1.5;
    this.startle = 1;
  }
  jump(): void {
    this.startle = 1;
  }

  /** `beat`: how far into a nod the music has her, from 0 to 1. */
  update(dt: number, t: number, look: Vector3, beat = 0): void {
    const to = look.clone().sub(this.group.position);
    const slow = 2.2;
    this.yaw = ease(this.yaw, clamp(Math.atan2(to.x, to.z) + 0.12, -0.75, 0.62), slow, dt);
    this.pitch = ease(
      this.pitch,
      clamp(Math.atan2(-to.y, Math.hypot(to.x, to.z)) * 0.75, -0.1, 0.5) -
        (this.moo > 0 ? 0.42 : 0),
      3.4,
      dt
    );
    this.startle = ease(this.startle, 0, 2.5, dt);
    this.moo = Math.max(0, this.moo - dt);
    this.nodding = ease(this.nodding, beat, 14, dt);
    this.head.rotation.set(
      this.pitch + this.nodding * 0.07,
      this.yaw,
      Math.sin(t * 0.5) * 0.03 + this.yaw * -0.12
    );
    this.head.position.set(0, 0.012 * Math.sin(t * 1.3) + this.startle * 0.05, 0);
    // Chewing goes round, not up and down.
    const chew = this.moo > 0 ? 0 : Math.max(0, Math.sin(t * 0.21) + 0.55);
    this.jaw.rotation.x =
      this.moo > 0
        ? 0.42 * Math.min(1, this.moo * 3)
        : Math.max(0, Math.sin(t * 5.2)) * 0.13 * Math.min(1, chew);
    this.jaw.position.x = Math.cos(t * 5.2) * 0.02 * Math.min(1, chew);
    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.5 + Math.random() * 4;
    const shut = this.blink < 0.16 || this.startle > 0.8;
    for (const l of this.lids) l.position.y = 0.03 + (shut ? 0.006 : 0.062);
    this.flick -= dt;
    if (this.flick < 0) this.flick = 1.4 + Math.random() * 5;
    this.ears.forEach((e, i) => {
      const s = i ? 1 : -1,
        f =
          i === Math.floor(this.flick * 10) % 2 && this.flick < 0.5
            ? Math.sin(this.flick * 38) * 0.3
            : 0;
      e.rotation.z = s * (-0.12 + f + this.startle * 0.35);
    });
  }
}
