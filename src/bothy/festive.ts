// What gets hung from the big beam on a few days of the year, and what goes off over the glen
// at the bells.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Points,
  SRGBColorSpace,
  ShaderMaterial,
  SphereGeometry,
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Occasion } from '../app/almanac.ts';
import { Mesher, noise, paint, rng } from './kit.ts';
import { time } from './outside.ts';
import { BACK_Z } from './plan.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
/** A line slung along the beam in loops. `u` is from 0 to 1. */
const LOOPS = 5;
const slung = (u: number): Vector3 => {
  const k = (u * LOOPS) % 1;
  return V(-3.45 + 6.9 * u, 4.55 - Math.sin(k * Math.PI) * 0.36, BACK_Z + 0.54);
};

export function hangUp(day: Occasion): Group {
  const g = new Group();
  const cord = (hex: number): void => {
    const pts = Array.from({ length: LOOPS * 8 + 1 }, (_, i) => slung(i / (LOOPS * 8 + 0.001)));
    g.add(
      new Mesh(
        new TubeGeometry(new CatmullRomCurve3(pts), LOOPS * 16, 0.011, 4),
        new MeshStandardMaterial({ color: hex, roughness: 1 })
      )
    );
  };
  if (day === 'yule' || day === 'hogmanay') {
    cord(0x1c2a1c);
    g.add(bulbs());
    if (day === 'hogmanay') g.add(fireworks());
  } else {
    cord(0xd8ccb0);
    g.add(bunting(day));
  }
  return g;
}

function bulbs(): Mesh {
  const m = new Mesher(),
    n = LOOPS * 7,
    glass = [0xff5a3c, 0xffc04a, 0x5fd06a, 0x58a6ff, 0xff7ac8].map(paint),
    one = new SphereGeometry(0.052, 7, 6),
    when: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = slung((i + 0.5) / n);
    m.add(one, new Matrix4().makeTranslation(p.x, p.y - 0.06, p.z), glass[i % glass.length]!);
    for (let k = 0; k < one.index!.count; k++) when.push(i);
  }
  const g = m.build([], false);
  g.setAttribute('when', new BufferAttribute(new Float32Array(when), 1));
  return new Mesh(
    g,
    new ShaderMaterial({
      uniforms: { t: time },
      // They come and go one after another, slowly, and never all at once.
      vertexShader: `attribute float when; attribute vec3 color; uniform float t; varying vec3 c; varying float k;
        void main() { float on = .5 + .5 * sin(t * 1.3 - when * 1.7); c = color * mix(.7, 3.4, on * on); k = normalize(normalMatrix * normal).z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader:
        'varying vec3 c; varying float k; void main() { gl_FragColor = vec4(c * (.55 + .7 * k * k), 1.); }',
    })
  );
}

/** Saltires, or for the poet, saltires and tartan by turns. */
function bunting(day: Occasion): Mesh {
  const n = LOOPS * 4,
    pos: number[] = [],
    uv: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = slung((i + 0.1) / n),
      b = slung((i + 0.9) / n),
      tip = V((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.4, a.z + (noise(i, 4) - 0.5) * 0.2);
    pos.push(...a, ...tip, ...b);
    const u = day === 'burns' && i % 2 ? 0.5 : 0;
    uv.push(u, 1, u + 0.25, 0, u + 0.5, 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  const map = new CanvasTexture(flags());
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new Mesh(g, new MeshStandardMaterial({ map, roughness: 1, side: DoubleSide }));
}

/** Side by side: a saltire, and a bit of red tartan. */
function flags(): HTMLCanvasElement {
  const c = document.createElement('canvas'),
    N = 128;
  c.width = N * 2;
  c.height = N;
  const p = c.getContext('2d')!;
  p.fillStyle = '#1d58a8';
  p.fillRect(0, 0, N, N);
  p.strokeStyle = '#f4eedd';
  p.lineWidth = 17;
  p.beginPath();
  p.moveTo(8, -14);
  p.lineTo(98, 100);
  p.moveTo(N - 8, -14);
  p.lineTo(N - 98, 100);
  p.stroke();
  p.fillStyle = '#9a1f2a';
  p.fillRect(N, 0, N, N);
  for (const turn of [0, 1])
    for (let k = 0; k < 3; k++)
      for (const [off, w, hue] of [
        [8, 15, '#12382ab0'],
        [30, 3, '#f0d27ac0'],
      ] as const) {
        p.fillStyle = hue;
        if (turn) p.fillRect(N, k * 43 + off, N, w);
        else p.fillRect(N + k * 43 + off, 0, w, N);
      }
  return c;
}

const BURSTS = 3,
  CLIMB = 1.1;
/** How long one takes, and how far through the first of each kind starts. The shader does the same sums. */
const span = (b: number): number => 5.2 + b * 1.3;
/** Whether one was heard between two moments. Sound takes its time over the hill. */
export function bangs(from: number, to: number): boolean {
  const n = (t: number, b: number): number => Math.floor((t - CLIMB - 0.45) / span(b) + b * 0.37);
  return [0, 1, 2].some((b) => n(to, b) > n(from, b));
}

/** Over the hill and a long way off, so that nobody is dazzled. */
export function fireworks(): Points {
  const each = 90,
    r = rng(1231),
    way: number[] = [],
    which: number[] = [];
  for (let b = 0; b < BURSTS; b++)
    for (let i = 0; i < each; i++) {
      const v = V(r() - 0.5, r() - 0.5, r() - 0.5)
        .normalize()
        .multiplyScalar(0.82 + r() * 0.18);
      way.push(v.x, v.y, v.z);
      which.push(b, r());
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(way), 3));
  g.setAttribute('which', new BufferAttribute(new Float32Array(which), 2));
  const p = new Points(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { t: time },
      vertexShader: `attribute vec2 which; uniform float t; varying vec3 c;
        float h(float n) { return fract(sin(n * 91.7) * 4375.5); }
        void main() {
          float span = 5.2 + which.x * 1.3, k = t / span + which.x * .37, n = floor(k) * 7. + which.x, age = fract(k) * span;
          vec3 at = vec3((h(n) - .5) * 34., 27. + h(n + 3.) * 15., 0.);
          float lift = clamp(age / ${CLIMB}, 0., 1.), out_ = max(0., age - ${CLIMB});
          vec3 p = at - vec3(0., 27. * (1. - lift) * (1. - lift), 0.);
          p += position * 11. * (1. - exp(-out_ * 2.1)) - vec3(0., out_ * out_ * 1.5, 0.);
          float bright = out_ > 0. ? exp(-out_ * 1.5) * (.7 + .3 * sin(out_ * 40. + which.y * 60.)) : step(which.y, .04) * .5;
          vec3 hue = .5 + .5 * cos(6.283 * (h(n + 5.) + vec3(0., .33, .67)));
          c = mix(vec3(1., .8, .5), hue, .88) * bright * 6.;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          gl_PointSize = projectionMatrix[1][1] * 2.3;
        }`,
      fragmentShader:
        'varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * max(0., 1. - d), 1.); }',
    })
  );
  p.position.set(-4, 0, -150);
  p.frustumCulled = false;
  return p;
}
