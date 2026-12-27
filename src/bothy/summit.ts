// The far side of the Roll 'n' Haggis door: the top of a very big hill, on a very bright
// morning, and the Chef, who has been waiting.
import {
  BackSide,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
} from 'three';
import type { Beyond } from './beyond.ts';
import {
  LAST,
  at,
  Mesher,
  NOISE,
  chunk,
  clamp,
  ease,
  fbm,
  grit,
  lerp,
  noise,
  paint,
  rng,
  smooth,
  vary,
} from './kit.ts';
import { grid, time } from './outside.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
const SUN = V(-0.74, 0.5, 0.45).normalize();
/** Where the Chef has parked his barrel. */
const CHEF = { x: 1.75, z: -12, size: 0.84 };

/** Along the middle of the run at depth z. */
const run = (z: number): number => 0.25 * Math.sin(z * 0.3) - 0.004 * z * z;

export const summitHeight = (x: number, z: number): number => {
  const d = x - run(z),
    away = smooth(-1.5, -7, z);
  const banks = smooth(1.3, 7.5, Math.abs(d)) ** 1.4 * (d < 0 ? 4.4 : 3.1) * away;
  // It crests just past him, then there is nothing under it but air.
  return (
    banks +
    0.42 * smooth(-1, -8, z) -
    9 * smooth(-17, -34, z) +
    (fbm(x * 0.4, z * 0.4, 8, 3) - 0.5) * 0.7 * away * smooth(0.7, 2.4, Math.abs(d))
  );
};

export class Summit implements Beyond {
  scene = new Scene();
  world = new Group();
  tip = 0.25;
  spill = { colour: new Color(0.32, 0.69, 1), low: 1.6, high: 6 };
  walk = { u: -0.15, n: -9.2 };
  shots = {
    from: [
      [0.05, 1.75, 3.0],
      [0, 1.6, 0.2],
      [-1.0, 1.35, -5.9],
    ],
    to: [
      [0.05, 1.2, -1],
      [0.8, 1.7, -10],
      [0.95, 2.35, -12],
    ],
    fov: 48,
  } as const;
  ground = summitHeight;
  lift = 0.02;
  private chef = new Group();
  private man = new Group();
  private head = new Group();
  private arm = new Group();
  private barrel = new Group();
  private flakes: Points;
  private stare = 0;
  private share = { value: 1 };

  /** `yule`: the Chef has a different hat on, and there is a tree. Both are in the game too. */
  constructor(quality: number, yule = false) {
    this.scene.add(this.world);
    this.world.add(
      new Mesh(
        new SphereGeometry(150, 32, 20),
        new ShaderMaterial({
          side: BackSide,
          depthWrite: false,
          uniforms: { t: time, grit },
          vertexShader:
            'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: /* glsl */ `uniform float t; varying vec3 d; ${NOISE}
        float crest(float a, float s) { return (1. - abs(vnoise(vec3(a * 7., s, 1.)) * 2. - 1.)) * .55 + (1. - abs(vnoise(vec3(a * 17., s, 5.)) * 2. - 1.)) * .3 + vnoise(vec3(a * 44., s, 2.)) * .13; }
        void main() {
          vec3 n = normalize(d); float h = n.y, a = atan(n.x, -n.z);
          vec3 c = mix(vec3(.36, .60, .92), vec3(.07, .29, .78), smoothstep(-.02, .34, h));
          c = mix(c, vec3(.022, .15, .58), smoothstep(.2, .8, h));
          vec2 q = n.xz / (max(h, 0.) + .2);
          float k = fbm(vec3(q * 1.7 + t * .012, 3.)), k2 = fbm(vec3(q * 1.7 + vec2(-.12, .1) + t * .012, 3.));
          float cloud = smoothstep(.46, .66, k) * smoothstep(.0, .12, h);
          c = mix(c, mix(vec3(.50, .64, .86), vec3(.98, .93, .86), clamp(.6 + (k - k2) * 5., 0., 1.)), cloud * .92);
          for (int i = 0; i < 3; i++) {
            float f = float(i), s = f * 9.3 + 2., top = crest(a, s) * (.27 - f * .06) - .07 - f * .055;
            float up = clamp((h + .1) / (top + .1), 0., 1.);
            float face = crest(a + .012 + (top - h) * .12 * (vnoise(vec3(a * 60., h * 40., s)) - .5), s) - crest(a - .012, s);
            float lit = smoothstep(-.05, .05, face);
            vec3 m = mix(vec3(.20, .30, .56), vec3(.42, .46, .60), lit);
            m = mix(m, mix(vec3(.38, .54, .86), vec3(1.15, 1.08, 1.0), lit), smoothstep(.34, .62, up + (vnoise(vec3(a * 50., h * 60., s)) - .5) * .4));
            m = mix(m, vec3(.60, .78, .98), clamp(.86 - up * .75 - f * .12, 0., .9));
            c = mix(c, m, smoothstep(0., .003, top - h));
          }
          c += vec3(1., .85, .6) * pow(max(dot(n, normalize(vec3(-.62, .62, .48))), 0.), 24.) * .4;
          gl_FragColor = vec4(c, 1.);
        }`,
        })
      )
    );
    this.world.children[0]!.renderOrder = LAST;

    /* ---------- the hill ---------- */
    const land = new Mesher(),
      r = rng(1746);
    const snow = (p: Vector3, n: Vector3): Color => {
      const lit = clamp(n.dot(SUN) * 1.15),
        shade = new Color(0.16, 0.3, 0.65),
        sunny = new Color(0.9, 0.83, 0.76);
      const drift = (fbm(p.x * 0.45, p.z * 0.35, 3, 2) - 0.5) * 0.18;
      const c = shade.lerp(sunny, smooth(0.1, 0.94, lit + drift));
      const d = Math.abs(p.x - run(p.z)),
        track =
          smooth(0.75, 0.35, d + (noise(p.x * 5, p.z * 5) - 0.5) * 0.5) * smooth(-19, -13, p.z);
      return c
        .lerp(new Color(0.56, 0.2, 0.6).multiplyScalar(0.65 + 0.6 * lit), track * 0.85)
        .multiplyScalar(0.94 + 0.12 * noise(p.x * 9, p.z * 9));
    };
    grid(land, -15, 15, -34, 0.4, 100, 116, summitHeight, snow);
    this.world.add(
      new Mesh(
        land.build([], false),
        new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
      )
    );

    const tuft = new Mesher();
    const blades = (x: number, z: number, s: number, tone: () => Color): void => {
      const y = summitHeight(x, z) - 0.04;
      for (let k = 0; k < 9; k++) {
        const a = r() * 6.28,
          l = s * (0.25 + r() * 0.5),
          w = s * 0.055,
          bx = x + Math.cos(a) * s * 0.12,
          bz = z + Math.sin(a) * s * 0.12,
          c = tone(),
          low = c.clone().multiplyScalar(0.45);
        tuft.tri(
          V(bx - Math.sin(a) * w, y, bz + Math.cos(a) * w),
          V(bx + Math.sin(a) * w, y, bz - Math.cos(a) * w),
          V(bx + Math.cos(a) * l, y + s * (0.7 + r() * 0.4), bz + Math.sin(a) * l),
          (p) => (p.y > y + s * 0.3 ? c : low)
        );
      }
    };
    const gold = (): Color => vary(paint(0xc9973c), r, 0.25),
      ling = (): Color => vary(paint(r() < 0.6 ? 0xa03fae : 0xc860c0), r, 0.25);
    for (let i = 0; i < [260, 420, 620][quality]!; i++) {
      const z = -1.2 - r() ** 1.2 * 20,
        side = r() < 0.5 ? -1 : 1,
        off = 0.75 + r() ** 1.6 * 6,
        x = run(z) + side * off;
      if (Math.hypot(x - CHEF.x, z - CHEF.z) < 1.1) continue;
      const heather = off < 1.7 && r() < 0.75;
      blades(x, z, lerp(0.2, 0.46, r()) * (heather ? 0.9 : 1), heather ? ling : gold);
    }
    for (let i = 0; i < 18; i++) {
      const z = -3 - r() * 13,
        x = run(z) + (r() < 0.5 ? -1 : 1) * (2.2 + r() * 5),
        s = lerp(0.2, 0.62, r() ** 2),
        y = summitHeight(x, z);
      const m = at(x, y + s * 0.18, z, r() * 6, r() * 0.4, r() * 0.4);
      tuft.add(chunk(s * 1.5, s, s * 1.2, s * 0.3, s * 0.3, i * 7), m, (_, n) =>
        n.y > 0.55
          ? new Color(1, 0.98, 0.95)
          : new Color(0.3, 0.31, 0.4).multiplyScalar(0.55 + clamp(n.dot(SUN)))
      );
    }
    this.world.add(
      new Mesh(
        tuft.build([], false),
        new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
      )
    );

    /* ---------- snow in the air ---------- */
    const n = [180, 320, 520][quality]!,
      p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([(r() - 0.5) * 12, r() * 7, -0.6 - r() * 15], i * 3);
    const flakes = new BufferGeometry();
    flakes.setAttribute('position', new Float32BufferAttribute(p, 3));
    this.flakes = new Points(
      flakes,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: time, share: this.share },
        vertexShader: `uniform float t, share; varying float a; void main() { vec3 p = position; p.y = mod(p.y - t * (.5 + fract(p.x * 7.) * .5), 7.) - .4; p.x = mod(p.x - t * .02 + 6., 12.) - 6. + sin(t * .7 + p.z * 3.) * .3;
        vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; a = smoothstep(.4, 1.6, -e.z); gl_PointSize = clamp(share * projectionMatrix[1][1] * 24. / max(.4, -e.z), 1.5, 15.); }`,
        fragmentShader:
          'varying float a; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1.25), a * .85 * smoothstep(.5, .2, d)); }',
      })
    );
    this.flakes.frustumCulled = false;
    this.world.add(this.flakes);

    this.buildChef(yule);
    if (yule) this.world.add(tree());
    this.world.add(this.chef);

    const sun = new DirectionalLight(new Color(1, 0.93, 0.8), 3.4),
      bounce = new DirectionalLight(new Color(0.55, 0.72, 1), 1.2);
    sun.position.copy(SUN).multiplyScalar(20);
    bounce.position.set(4, -3, 6);
    this.scene.add(
      sun,
      bounce,
      new HemisphereLight(new Color(0.55, 0.75, 1.1), new Color(0.75, 0.82, 1), 1.35)
    );
  }

  private buildChef(yule: boolean): void {
    const white = paint(0xffffff),
      skin = paint(0xeba583),
      ginger = paint(0xcf551a),
      red = paint(0xb0202c),
      green = paint(0x174f3a),
      dark = paint(0x0a2c28),
      gold = paint(0xe8b838);
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: DoubleSide });
    const mesh = (m: Mesher): Mesh => new Mesh(m.build([], false), mat);
    const ball = (
      m: Mesher,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      c: Color | ((p: Vector3) => Color),
      n = 14
    ): void => {
      m.add(new SphereGeometry(1, n, Math.ceil(n * 0.7)), at(x, y, z).scale(V(sx, sy, sz)), c);
    };

    const cask = new Mesher();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2,
        c = vary(paint(i % 3 ? 0xa8672f : 0x8d5426), rng(i), 0.15);
      cask.add(
        chunk(1.7, 0.1, 0.27, 0.02, 0, i, 6, 1, 1),
        at(0, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0, a),
        (p) => c.clone().multiplyScalar(1 - 0.12 * Math.abs(p.x))
      );
    }
    for (const x of [-0.72, -0.4, 0.4, 0.72])
      cask.add(
        new CylinderGeometry(0.8, 0.8, 0.09, 24, 1, true),
        at(x, 0, 0, 0, 0, Math.PI / 2),
        paint(0x3f444d)
      );
    for (const s of [-1, 1])
      cask.add(
        new CylinderGeometry(0.68, 0.68, 0.04, 22),
        at(s * 0.8, 0, 0, 0, 0, Math.PI / 2),
        paint(0xc08a4c)
      );
    this.barrel.add(mesh(cask));
    this.barrel.position.y = 0.78;

    const b = new Mesher();
    // Kilt: a tartan worked out from height and angle.
    b.add(new CylinderGeometry(0.6, 0.76, 0.66, 72, 9, true), at(0, 0.86, 0), (p) => {
      const line = (v: number): number => ((Math.floor(v) % 8) + 8) % 8,
        u = line((Math.atan2(p.x, p.z) / 6.283) * 72),
        v = line(p.y * 13.6);
      if (u === 5 || v === 5) return gold;
      return u < 3 ? (v < 3 ? dark : green) : v < 3 ? green : red;
    });
    b.add(new CylinderGeometry(0.63, 0.63, 0.1, 26), at(0, 1.2, 0), paint(0x241d1a));
    ball(b, 0, 0.78, 0.74, 0.15, 0.19, 0.08, paint(0xf4ead8), 10); // sporran
    ball(b, 0, 1.64, 0.05, 0.78, 0.72, 0.75, white, 20);
    ball(b, 0, 2.06, 0, 0.66, 0.42, 0.53, white, 16);
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1])
        ball(
          b,
          s * 0.19,
          1.98 - i * 0.19,
          0.6 + Math.sin((i + 0.8) * 0.75) * 0.19,
          0.045,
          0.045,
          0.045,
          gold,
          7
        );
    b.add(new CylinderGeometry(0.33, 0.35, 0.15, 16), at(0, 2.37, 0), paint(0xd8232f));
    b.add(new ConeGeometry(0.16, 0.28, 7), at(0, 2.24, 0.42, 0, 2.9), paint(0xd8232f));
    for (const s of [-1, 1]) {
      b.add(new CylinderGeometry(0.13, 0.13, 0.3, 10), at(s * 0.29, 0.55, 0), skin);
      b.add(new CylinderGeometry(0.15, 0.12, 0.42, 10), at(s * 0.29, 0.28, 0), paint(0xf4efe2));
      b.add(new CylinderGeometry(0.165, 0.165, 0.07, 10), at(s * 0.29, 0.46, 0), red);
      ball(b, s * 0.3, 0.06, 0.1, 0.13, 0.1, 0.24, paint(0x1e1714), 9);
    }
    // One fist on the hip, with a rounded sleeve elbow where upper and lower arm meet.
    b.add(new CylinderGeometry(0.16, 0.18, 0.62, 10), at(-0.86, 1.86, 0.02, 0, 0, -0.75), white);
    ball(b, -1.03, 1.66, 0.07, 0.17, 0.17, 0.17, white, 9);
    b.add(new CylinderGeometry(0.13, 0.16, 0.56, 10), at(-0.86, 1.46, 0.12, 0, 0.1, 0.85), white);
    ball(b, -0.66, 1.29, 0.17, 0.15, 0.14, 0.15, skin, 9);
    this.man.add(mesh(b));

    const h = new Mesher();
    ball(h, 0, 0.32, 0, 0.4, 0.43, 0.4, skin, 18);
    ball(h, 0, 0.29, 0.43, 0.12, 0.11, 0.13, paint(0xe0604a), 10);
    for (const s of [-1, 1]) {
      ball(h, s * 0.25, 0.23, 0.3, 0.1, 0.08, 0.06, paint(0xe47860), 8);
      ball(h, s * 0.15, 0.46, 0.335, 0.085, 0.1, 0.05, white, 10);
      ball(h, s * 0.13, 0.44, 0.38, 0.04, 0.05, 0.025, paint(0x120e12), 8);
      h.add(chunk(0.24, 0.075, 0.09, 0.02, 0), at(s * 0.17, 0.6, 0.36, 0, 0, s * 0.42), ginger);
      const curl = new CatmullRomCurve3([
        V(0, 0.2, 0.46),
        V(s * 0.2, 0.12, 0.49),
        V(s * 0.42, 0.16, 0.4),
        V(s * 0.54, 0.34, 0.34),
      ]);
      h.add(new TubeGeometry(curl, 12, 0.075, 8), at(0, 0, 0), ginger);
      ball(h, s * 0.13, 0.14, 0.46, 0.17, 0.1, 0.09, ginger, 9);
      ball(h, s * 0.4, 0.34, 0, 0.07, 0.11, 0.08, skin, 8);
      ball(h, s * 0.35, 0.36, -0.12, 0.12, 0.2, 0.2, ginger, 8);
    }
    if (yule) {
      // It flops over to one side, with a bobble on the end.
      const flop = new CatmullRomCurve3([
        V(0, 0.84, -0.03),
        V(0.02, 1.1, 0.03),
        V(0.2, 1.36, 0.12),
        V(0.5, 1.3, 0.22),
      ]);
      for (let i = 0; i <= 16; i++) {
        const p = flop.getPoint(i / 16),
          s = lerp(0.37, 0.08, i / 16);
        ball(h, p.x, p.y, p.z, s, s, s, paint(0xd8232f), 12);
      }
      ball(h, 0.55, 1.24, 0.24, 0.14, 0.14, 0.14, white, 9);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.283;
        ball(h, Math.cos(a) * 0.37, 0.74, Math.sin(a) * 0.37, 0.12, 0.1, 0.12, white, 7);
      }
    } else h.add(new CylinderGeometry(0.4, 0.39, 0.28, 20), at(0, 0.77, 0), white);
    for (let i = 0; i < (yule ? 0 : 7); i++)
      ball(
        h,
        Math.cos(i * 0.9) * 0.24,
        1.07,
        Math.sin(i * 0.9) * 0.24,
        0.26,
        0.29,
        0.26,
        white,
        10
      );
    if (!yule) ball(h, 0, 1.21, 0, 0.34, 0.24, 0.34, white, 12);
    this.head.add(mesh(h));
    this.head.position.y = 2.37;

    const a = new Mesher();
    a.add(new CylinderGeometry(0.15, 0.18, 0.72, 10), at(0.2, -0.24, 0.1, 0, -0.35, 0.65), white);
    ball(a, 0.44, -0.52, 0.24, 0.15, 0.16, 0.15, skin, 10);
    a.add(new CylinderGeometry(0.045, 0.05, 3.5, 8), at(0.44, 0.15, 0.24), paint(0xc8975a));
    a.add(new CylinderGeometry(0.08, 0.08, 0.2, 8), at(0.44, 1.86, 0.24), paint(0xc8242f));
    a.add(new TorusGeometry(0.84, 0.055, 8, 28), at(0.44, 2.75, 0.24), paint(0xe8e2d6));
    this.arm.add(mesh(a));
    const pts: number[] = [],
      N = 16,
      R = 6;
    const knot = (i: number, j: number): [number, number, number] => {
      const t = j / R,
        g = (i / N) * 6.2832,
        q = 0.84 * Math.sqrt(1 - t * t * 0.96);
      return [0.44 + Math.cos(g) * q, 2.75 + Math.sin(g) * q - t * t * 0.4, 0.24 - 1.2 * t];
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < R; j++)
        pts.push(...knot(i, j), ...knot(i + 1, j + 1), ...knot(i + 1, j), ...knot(i, j + 1));
    const net = new BufferGeometry();
    net.setAttribute('position', new Float32BufferAttribute(pts, 3));
    this.arm.add(
      new LineSegments(net, new LineBasicMaterial({ color: new Color(0.95, 0.92, 0.82) }))
    );
    this.arm.position.set(0.6, 2.12, 0);
    this.man.add(this.head, this.arm);
    this.man.position.y = 1.55;
    this.chef.add(this.barrel, this.man);
    this.chef.scale.setScalar(CHEF.size);
    this.chef.position.set(CHEF.x, summitHeight(CHEF.x, CHEF.z), CHEF.z);
  }

  update(_eye: Vector3, him: Vector3, dt: number, share: number): void {
    this.share.value = share;
    const t = time.value;
    // Forever just about to go: the barrel rocks and he treads to stay on it.
    const sway = Math.sin(t * 1.15);
    this.barrel.rotation.x = sway * 0.35;
    this.chef.position.z = CHEF.z + sway * 0.27;
    this.man.rotation.x = -sway * 0.07;
    this.man.position.y = 1.55 + Math.abs(Math.sin(t * 2.3)) * 0.03;
    const near = smooth(9, 2, Math.hypot(him.x, him.z));
    this.stare = ease(
      this.stare,
      clamp(Math.atan2(him.x - CHEF.x, him.z - CHEF.z), -0.9, 0.9),
      4,
      dt
    );
    this.chef.rotation.y = -0.12 + this.stare * 0.35;
    this.head.rotation.set(0.12 + near * 0.16, this.stare * 0.6, Math.sin(t * 0.9) * 0.05);
    this.arm.rotation.set(near * 0.24 + Math.sin(t * 1.15 + 1) * 0.05, 0, -0.06 - near * 0.1);
  }
}

/** Somebody has carried it all the way up here, and the lights. */
function tree(): Mesh {
  const m = new Mesher(),
    r = rng(2512),
    [x, z] = [-1.55, -10.5],
    y = summitHeight(x, z) - 0.05,
    glass = [
      [1.7, 0.09, 0.05],
      [1.9, 0.85, 0.06],
      [0.08, 0.4, 1.7],
      [1.6, 0.12, 0.8],
    ].map((c) => new Color(...(c as [number, number, number])));
  m.add(new CylinderGeometry(0.09, 0.12, 0.5, 8), at(x, y + 0.2, z), paint(0x5a3520));
  const LAYERS = 5;
  for (let k = 0; k < LAYERS; k++) {
    const w = lerp(0.98, 0.34, k / (LAYERS - 1)),
      h = lerp(0.95, 0.62, k / (LAYERS - 1)),
      low = y + 0.35 + k * 0.52;
    // Every other corner of the skirt sticks out.
    const n = 22;
    for (let i = 0; i < n; i++) {
      const rim = (j: number): Vector3 => {
        const a = (j / n) * 6.2832 + k,
          s = w * (j % 2 ? 1 : 0.8);
        return V(x + Math.cos(a) * s, low - (j % 2 ? 0.09 : 0), z + Math.sin(a) * s);
      };
      m.tri(rim(i + 1), rim(i), V(x, low + h, z), (p, q) =>
        // Snow lies where it can.
        q.y > 0.34 && p.y > low + h * 0.5 && i % 3
          ? new Color(0.8, 0.86, 0.95)
          : vary(paint(0x1f6a45), r, 0.18)
      );
      if (i % 4 === k % 4) {
        const p = rim(i % 2 ? i : i + 1);
        m.add(new SphereGeometry(0.075, 7, 6), at(p.x, p.y, p.z), glass[((i >> 2) + k) % 4]!);
      }
    }
  }
  const top = y + 0.35 + (LAYERS - 1) * 0.52 + 0.68;
  for (let i = 0; i < 5; i++) {
    const p = (a: number, s: number): Vector3 =>
        V(x + Math.sin(a) * s, top + Math.cos(a) * s, z + 0.03),
      a = (i / 5) * 6.2832,
      gold = new Color(3, 2.1, 0.6);
    m.tri(V(x, top, z + 0.09), p(a - 0.63, 0.09), p(a, 0.21), gold);
    m.tri(V(x, top, z + 0.09), p(a, 0.21), p(a + 0.63, 0.09), gold);
  }
  return new Mesh(
    m.build([], false),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide })
  );
}
