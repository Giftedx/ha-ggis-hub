// The far side of the Wild Haggis door: the moor at dusk, a cairn alight on the hill, and
// the wild one going round it the only way it can.
import {
  Color,
  AdditiveBlending,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  BufferGeometry,
  Float32BufferAttribute,
} from 'three';
import {
  LAST,
  at,
  Mesher,
  NOISE,
  chunk,
  clamp,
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
import type { Beyond } from './beyond.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
/** To a tuft of grass. */
const blades = 6;
const HILL = { x: 4.3, z: -14, r: 8.6, h: 3.1 };

export const moorHeight = (x: number, z: number): number => {
  const d = Math.hypot(x - HILL.x, z - HILL.z) / HILL.r;
  const hill = HILL.h * (1 - smooth(0.04, 1, d));
  const roll = (fbm(x * 0.12 + 4, z * 0.12, 3) - 0.5) * 1.5 * smooth(-3, -10, z);
  return hill + roll - 0.0 + 0.9 * smooth(6, 16, Math.abs(x - 1));
};

const skyGlsl = /* glsl */ `
  vec3 dusk(vec3 d) {
    float h = d.y;
    float w = exp(-abs(atan(d.x - .12, -d.z)) * 1.5);
    vec3 c = mix(vec3(1.0, .27, .05), vec3(.52, .10, .13), smoothstep(-.02, .12, h));
    c = mix(c, vec3(.15, .045, .21), smoothstep(.08, .32, h));
    c = mix(c, vec3(.028, .024, .12), smoothstep(.26, .75, h));
    return c + vec3(1.0, .34, .05) * w * exp(-max(h, 0.) * 9.) * .8;
  }`;

export class Moor implements Beyond {
  scene = new Scene();
  world = new Group();
  tip = 0.225;
  spill = { colour: new Color(0.83, 0.28, 1), low: 2, high: 7 };
  walk = { u: 1.3, n: -7.2 };
  shots = {
    from: [
      [0.1, 1.75, 3.0],
      [0, 1.62, 0.2],
      [-0.75, 2.15, -2.5],
    ],
    to: [
      [0.05, 1.2, -1],
      [1.3, 1.35, -8],
      [2.9, 2.95, -14],
    ],
    fov: 46,
  } as const;
  ground = moorHeight;
  lift = 0.2;
  private tufts: InstancedMesh;
  private all: number;
  private bushy = { value: 1 };
  private him = { value: V(0, 0, 9) };
  private wild = new Group();
  private lap = 0;
  private last = 0;
  private flame: Mesh;
  private glow: PointLight;
  private bus = new Group();

  constructor(grassCount: number) {
    this.scene.add(this.world);
    const sky = new Mesh(
      new SphereGeometry(140, 24, 16),
      new ShaderMaterial({
        side: DoubleSide,
        depthWrite: false,
        uniforms: { t: time, grit },
        vertexShader:
          'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float t; varying vec3 d; ${NOISE} ${skyGlsl}
        void main() { vec3 n = normalize(d); vec3 c = dusk(n);
          float k = fbm(vec3(n.x * 5. + t * .01, n.y * 26., n.z * 5.)); float cover = smoothstep(.5, .68, k) * smoothstep(.02, .12, n.y);
          c = mix(c, mix(vec3(.07, .025, .10), vec3(1.2, .26, .09), clamp(1.2 - n.y * 6. , 0., 1.)), cover * .75);
          float star = step(.996, h31(floor(n * 190.))) * smoothstep(.5, .12, length(fract(n * 190.) - .5)) * smoothstep(.22, .5, n.y) * (1. - cover);
          gl_FragColor = vec4(c + star * vec3(1.5, 1.6, 2.1) * (.6 + .4 * sin(t * 3. + n.x * 900.)), 1.); }`,
      })
    );
    sky.renderOrder = LAST;
    this.world.add(sky);

    const land = new Mesher(),
      r = rng(1314);
    const L = V(0.12, 0.2, -1).normalize();
    const fog = (c: Color, z: number): Color =>
      c.lerp(new Color(0.4, 0.11, 0.11), smooth(18, 62, -z) * 0.75);
    const patch = (x: number, z: number): number => fbm(x * 0.3 + 9, z * 0.3, 4);
    grid(land, -34, 34, -60, 0.4, 72, 64, moorHeight, (p, n) => {
      const k = patch(p.x, p.z),
        path =
          smooth(1.0, 0.35, Math.abs(p.x - 0.35 * Math.sin(p.z * 0.4)) - 0.1) * smooth(-9, -3, p.z);
      const c = paint(0x4d3f26)
        .lerp(paint(0x5a2f5c), smooth(0.48, 0.6, k))
        .lerp(paint(0x7a5a40), path * 0.8);
      return fog(c.multiplyScalar(0.42 + 0.9 * clamp(n.dot(L) + 0.42)), p.z);
    });
    // Farther hills, one behind another, with dusk haze rising toward the crests.
    for (let k = 0; k < 3; k++) {
      const z = -66 - k * 20,
        foot = [
          new Color(0.055, 0.018, 0.075),
          new Color(0.12, 0.036, 0.1),
          new Color(0.28, 0.075, 0.095),
        ][k]!,
        crest = [
          new Color(0.11, 0.038, 0.13),
          new Color(0.23, 0.07, 0.15),
          new Color(0.46, 0.13, 0.12),
        ][k]!;
      for (let i = 0; i < 84; i++) {
        const x0 = -155 + i * 3.7,
          h = (x: number): number => 1 + k * 3 + fbm(x * 0.035 + k * 7, k * 3, 0, 4) * (9 + k * 5);
        land.quad(
          V(x0, -8, z),
          V(x0 + 3.7, -8, z),
          V(x0 + 3.7, h(x0 + 3.7), z),
          V(x0, h(x0), z),
          (p) => foot.clone().lerp(crest, smooth(-3, 9 + k * 4, p.y))
        );
      }
    }
    this.world.add(
      new Mesh(
        land.build([], false),
        new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
      )
    );
    this.all = grassCount;
    this.tufts = this.grass(grassCount, patch);
    this.world.add(this.tufts);

    /* ---------- cairn: low enough that the whole flame shows under the arch from the room ---------- */
    const top = moorHeight(HILL.x, HILL.z),
      c = new Mesher();
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < Math.max(1, 7 - i); k++) {
        const a = (k / Math.max(1, 7 - i)) * Math.PI * 2 + i * 0.7,
          w = 0.52 - i * 0.09;
        c.add(
          chunk(0.34, 0.2, 0.3, 0.07, 0.07, i * 9 + k),
          at(
            HILL.x + Math.cos(a) * w,
            top + 0.08 + i * 0.17,
            HILL.z + Math.sin(a) * w,
            -a,
            (r() - 0.5) * 0.2
          ),
          vary(paint(0x6d6470), r, 0.2)
        );
      }
    const lit = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    this.world.add(new Mesh(c.build([], false), lit));
    this.flame = new Mesh(
      new PlaneGeometry(1.15, 1.6),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { t: time, grit },
        vertexShader:
          'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float t; varying vec2 u; ${NOISE}
        void main() { float x = u.x - .5; float n = fbm(vec3(u.x * 5., u.y * 2.6 - t * 2.1, t * .5)); x += (n - .5) * u.y * .8;
          // Narrow at the root, widest a third of the way up, and drawn out to a point.
          float wide = .30 * smoothstep(-.12, .26, u.y) * pow(max(1. - u.y, 0.), .75);
          float f = (1. - smoothstep(wide * .25, wide, abs(x))) * (1. - smoothstep(.3, .95, u.y + (n - .5) * .7)) * smoothstep(0., .05, u.y);
          float halo = exp(-length(vec2(x * 3.1, (u.y - .3) * 2.2)) * 2.4) * .28;
          vec3 c = mix(vec3(1.9, .26, .03), vec3(3.6, 1.35, .16), smoothstep(.15, .55, f)); c = mix(c, vec3(4.2, 2.0, .58), smoothstep(.55, 1., f)); gl_FragColor = vec4(c + vec3(1.8, .55, .08) * halo, clamp(f + halo, 0., 1.)); }`,
      })
    );
    this.flame.position.set(HILL.x, top + 1.62, HILL.z);
    this.world.add(this.flame);
    this.glow = new PointLight(new Color(1, 0.5, 0.18), 90, 22, 1.6);
    this.glow.position.set(HILL.x, top + 1.7, HILL.z);
    this.world.add(this.glow);

    /* ---------- the wild one ---------- */
    this.wild.add(new Mesh(wildOne(), lit));

    this.world.add(this.wild);

    /* ---------- a coach party ---------- */
    const b = new Mesher();
    b.add(chunk(4.6, 1.5, 1.5, 0.16, 0), at(0, 1.15, 0), (p) =>
      paint(p.y > 1.2 ? 0xe9dcc0 : 0x9c1f35)
    );
    for (let i = 0; i < 6; i++)
      b.add(
        chunk(0.55, 0.5, 1.54, 0.04, 0),
        at(-1.75 + i * 0.68, 1.42, 0),
        new Color(1.5, 1.0, 0.42)
      );
    this.bus.add(new Mesh(b.build([], false), lit));
    const beam = new Mesh(
      new PlaneGeometry(6, 1.3),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        vertexShader:
          'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'varying vec2 u; void main() { float w = mix(.1, .5, u.x); float a = (1. - smoothstep(0., w, abs(u.y - .5))) * pow(max(1. - u.x, 0.), 2.4); gl_FragColor = vec4(3., 2.1, 1., a * .2); }',
      })
    );
    beam.position.set(5.2, 0.85, 0);
    this.bus.add(beam);
    this.world.add(this.bus);

    this.scene.add(
      new HemisphereLight(new Color(0.62, 0.36, 0.7), new Color(0.35, 0.16, 0.14), 1.7)
    );
    const sun = new DirectionalLight(new Color(1, 0.5, 0.22), 2.6);
    sun.position.set(3, 4, -14);
    const fill = new DirectionalLight(new Color(1, 0.62, 0.42), 1.5);
    fill.position.set(-3, 5, 9);
    this.scene.add(sun, fill);
  }

  private grass(count: number, patch: (x: number, z: number) => number): InstancedMesh {
    const r = rng(9001),
      pos: number[] = [],
      /** The same blades, each cut from one triangle. */
      plain: number[] = [];
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * 6.28 + r(),
        l = 0.1 + r() * 0.24,
        x = Math.cos(a) * 0.09,
        z = Math.sin(a) * 0.09,
        w = 0.02;
      const sx = -Math.sin(a) * w,
        sz = Math.cos(a) * w,
        h = 0.65 + r() * 0.35;
      const m = [x + Math.cos(a) * l * 0.35, h * 0.55, z + Math.sin(a) * l * 0.35],
        t = [x + Math.cos(a) * l, h, z + Math.sin(a) * l];
      plain.push(x - sx * 1.3, 0, z - sz * 1.3, x + sx * 1.3, 0, z + sz * 1.3, t[0]!, t[1]!, t[2]!);
      pos.push(x - sx, 0, z - sz, x + sx, 0, z + sz, m[0]! + sx * 0.8, m[1]!, m[2]! + sz * 0.8);
      pos.push(
        x - sx,
        0,
        z - sz,
        m[0]! + sx * 0.8,
        m[1]!,
        m[2]! + sz * 0.8,
        m[0]! - sx * 0.8,
        m[1]!,
        m[2]! - sz * 0.8
      );
      pos.push(
        m[0]! - sx * 0.8,
        m[1]!,
        m[2]! - sz * 0.8,
        m[0]! + sx * 0.8,
        m[1]!,
        m[2]! + sz * 0.8,
        t[0]!,
        t[1]!,
        t[2]!
      );
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([...pos, ...plain], 3));
    const tint = new Float32Array(count * 3);
    const mesh = new InstancedMesh(
      g,
      new ShaderMaterial({
        side: DoubleSide,
        uniforms: { t: time, grit, bushy: this.bushy, him: this.him },
        vertexShader: /* glsl */ `attribute vec3 tint; uniform float t, bushy; uniform vec3 him; varying vec3 c; ${NOISE}
        void main() {
          vec4 w = instanceMatrix * vec4(position * vec3(bushy, 1., bushy), 1.);
          float up = position.y, gust = vnoise(vec3(w.x * .35 - t * .9, w.z * .35, t * .25));
          w.x += (gust - .35) * up * up * .34; w.z += (gust - .5) * up * up * .12;
          // It lies down where he is, and leans away round him.
          vec2 off = w.xz - him.xz; float by = length(off) + .001, press = smoothstep(1.15, .3, by) * up;
          w.xz += off / by * press * .42; w.y -= press * .3;
          c = tint * mix(.22, 1.12, up * up) + vec3(1.1, .40, .14) * up * up * (.09 + .22 * gust);
          // Firelight from the cairn.
          float d = length(w.xz - vec2(${HILL.x.toFixed(1)}, ${HILL.z.toFixed(1)}));
          c += tint * vec3(3.4, 1.5, .4) * up * exp(-d / 2.2);
          c = mix(c, vec3(.40, .11, .11), smoothstep(18., 62., -w.z) * .75);
          gl_Position = projectionMatrix * modelViewMatrix * w;
        }`,
        fragmentShader: 'varying vec3 c; void main() { gl_FragColor = vec4(c, 1.); }',
      }),
      count
    );
    const m = new Matrix4();
    for (let i = 0; i < count; i++) {
      const z = -0.6 - r() ** 1.5 * 34,
        x = (r() - 0.44) * lerp(7, 40, -z / 34);
      const path = Math.abs(x - 0.35 * Math.sin(z * 0.4)) < 0.42 * smooth(-9, -4, z) ? 0.35 : 1;
      const k = patch(x, z),
        trail = smooth(0.3, 1.5, Math.abs(Math.hypot(x - HILL.x, z - HILL.z) - 3.5)),
        s = lerp(0.3, 0.78, r()) * (0.32 + 0.68 * trail) * path * lerp(0.42, 1, smooth(-1, -8, z));
      m.copy(at(x, moorHeight(x, z) - 0.03, z, r() * 6.3)).scale(V(s * 1.35, s, s * 1.35));
      mesh.setMatrixAt(i, m);
      const c =
        k > 0.47
          ? vary(paint(r() < 0.6 ? 0x8a3f97 : 0xb062b4), r, 0.35)
          : vary(paint(k > 0.4 ? 0x9a5a2a : 0x6a5a2a), r, 0.35);
      c.toArray(tint, i * 3);
    }
    g.setAttribute('tint', new InstancedBufferAttribute(tint, 3));
    mesh.frustumCulled = false;
    return mesh;
  }

  update(eye: Vector3, him: Vector3, _dt: number, share: number): void {
    this.world.worldToLocal(this.scene.localToWorld(this.him.value.copy(him)));
    // Far off, a few thousand bushier tufts look the same as all of them.
    const part = clamp(share * 1.5 - 0.05, 0.36, 1);
    this.tufts.count = Math.round(this.all * part);
    this.bushy.value = part ** -0.22;
    // From across the room nobody can see that a blade bends.
    const bent = blades * 9;
    if (share < 0.38) this.tufts.geometry.setDrawRange(bent, blades * 3);
    else this.tufts.geometry.setDrawRange(0, bent);
    const t = time.value;
    this.glow.intensity = 80 * (0.8 + 0.4 * noise(t * 6, 2));
    this.flame.rotation.y = Math.atan2(
      eye.x - this.flame.position.x,
      eye.z - this.flame.position.z
    );
    // From the room he waits on the near slope, looking through the arch.
    // As the doorway fills the view he turns and sets off clockwise.
    const near = smooth(0.32, 0.85, share);
    // Only advance while the runner is in view. Opening a door after a long
    // idle spell must never skip ahead to the far side of the hill.
    this.lap = near ? this.lap + Math.min(t - this.last, 0.1) * near * 0.85 : 0;
    this.last = t;
    const stride = Math.sin(t * 9);
    const ready = 1.76 + 0.036 * Math.sin(t * 1.8);
    const a = ready + this.lap;
    const rad = lerp(4.33, 3.9, near);
    const x = HILL.x + Math.cos(a) * rad;
    const z = HILL.z + Math.sin(a) * rad;
    this.wild.scale.setScalar(lerp(1.63, 1.35, near));
    this.wild.position.set(x, moorHeight(x, z) + Math.abs(stride) * lerp(0.06, 0.22, near), z);
    this.wild.rotation.set(0, lerp(-0.4 + 0.26 * Math.sin(t * 1.8), -a, near), stride * 0.08);
    // From out of the picture, however wide it is, to behind the hill.
    const bx = -32 + ((17 + t * 0.55) % 43),
      bz = -30;
    this.bus.position.set(bx, moorHeight(bx, bz) - 0.1, bz);
    this.bus.rotation.z = Math.sin(t * 3.1) * 0.015;
  }
}

/** A wild haggis: ginger, tammie on, two of its legs shorter. */
export function wildOne(): BufferGeometry {
  const w = new Mesher(),
    r = rng(77),
    ginger = [0xc46a26, 0xa8521c, 0xe08c3c].map(paint);
  w.add(new SphereGeometry(0.42, 10, 8), at(0, 0.5, 0), ginger[1]!);
  for (let i = 0; i < 300; i++) {
    const n = V(r() - 0.5, r() - 0.42, r() - 0.5).normalize(),
      p = n
        .clone()
        .multiplyScalar(0.4)
        .add(V(0, 0.5, 0));
    const s = V(-n.z, 0, n.x).multiplyScalar(0.045),
      tip = p
        .clone()
        .addScaledVector(n, 0.17)
        .add(V(0, -0.09, 0));
    w.tri(p.clone().sub(s), p.clone().add(s), tip, vary(ginger[i % 3]!, r, 0.2));
  }
  w.add(
    new SphereGeometry(0.31, 12, 6, 0, 6.3, 0, 1.5),
    at(0, 0.83, 0, 0, 0, 0.12).multiply(new Matrix4().makeScale(1, 0.42, 1)),
    paint(0x1d3fa0)
  );
  w.add(new SphereGeometry(0.07, 7, 6), at(0, 0.99, 0), paint(0xd1262c));
  w.add(new SphereGeometry(0.075, 9, 7), at(0, 0.5, 0.44), paint(0xe88a8a));
  for (const s of [-1, 1]) {
    w.add(new SphereGeometry(0.1, 9, 8), at(s * 0.15, 0.62, 0.35), paint(0xffffff));
    w.add(new SphereGeometry(0.05, 7, 6), at(s * 0.15, 0.62, 0.43), paint(0x140c0c));
    for (const z of [-0.14, 0.14])
      w.add(chunk(0.1, 0.24, 0.1, 0.03, 0), at(s * 0.2, 0.1, z), paint(0x6b3416));
  }
  return w.build([], false);
}
