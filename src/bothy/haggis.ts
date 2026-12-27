// Himself. An egg of patchwork tied at both ends, with his name on the front and a paper
// crown that never quite keeps up.
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { ONCE, Mesher, RELIEF, SEEN, clamp, ease, lerp, paint, rng, vary } from './kit.ts';
import { HAGGIS, type Room } from './sim.ts';

// The same blocky letters as the old sprite.
const GLYPHS: Record<string, string[]> = {
  H: ['X..X', 'X..X', 'X..X', 'XXXX', 'X..X', 'X..X', 'X..X', '....', '....'],
  a: ['....', '....', 'XXX.', '...X', '.XXX', 'X..X', '.XXX', '....', '....'],
  g: ['....', '....', '.XXX', 'X..X', 'X..X', 'X..X', '.XXX', '...X', 'XXX.'],
  i: ['.', 'X', '.', 'X', 'X', 'X', 'X', '.', '.'],
  s: ['....', '....', '.XXX', 'X...', '.XX.', '...X', 'XXX.', '....', '....'],
  '.': ['.', '.', '.', '.', '.', '.', 'X', '.', '.'],
};

/** Patches along him and round him, and how far every other row is out of line. */
const COLS = 34,
  ROWS = 40,
  SKEW = 4,
  SIZE = 1024;

function skin(): CanvasTexture {
  const W = SIZE,
    H = SIZE,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d', ONCE)!,
    r = rng(3);
  const tones = [
    '#7a5626',
    '#6b4a20',
    '#8a6530',
    '#5d401d',
    '#94703a',
    '#4f3718',
    '#735026',
    '#866029',
  ];
  const cols = COLS,
    rows = ROWS;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      g.fillStyle = tones[Math.floor(r() * tones.length)]!;
      const sk = ((ROWS - 1 - j) % 2) * SKEW;
      g.fillRect((i * W) / cols - sk, (j * H) / rows, W / cols + 5, H / rows + 1);
    }
  // Sewn shut up the back, by somebody in a hurry.
  g.fillStyle = '#33220f';
  g.fillRect(0, 0, W, 5);
  g.fillRect(0, H - 5, W, 5);
  g.strokeStyle = '#d9c693';
  g.lineWidth = 6;
  for (let x = 120; x < W - 120; x += 30) {
    const lean = (r() - 0.5) * 12;
    for (const y of [0, H]) {
      g.beginPath();
      g.moveTo(x - 9 + lean, y - 20);
      g.lineTo(x + 9 + lean, y + 20);
      g.stroke();
    }
  }
  // u runs along the body, v round it. The name sits at v = 0.5.
  const text = 'Haggis.';
  let cells = -1;
  for (const c of text) cells += GLYPHS[c]![0]!.length + 1;
  const px = 18,
    py = 24;
  const x = W / 2 - (cells * px) / 2;
  const y0 = H / 2 - py * 4;
  for (const pass of [0, 1]) {
    let cx = x;
    for (const c of text) {
      const rows2 = GLYPHS[c]!;
      rows2.forEach((row, j) => {
        row.split('').forEach((v, i) => {
          if (v !== 'X') return;
          g.fillStyle = pass ? (r() < 0.5 ? '#f0e2b8' : '#eadbac') : '#3a2812';
          const o = pass ? 0 : 4;
          g.fillRect(cx + i * px + o, y0 + j * py + o, px + 0.6, py + 0.6);
        });
      });
      cx += (rows2[0]!.length + 1) * px;
    }
  }
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = NearestFilter;
  t.anisotropy = 8;
  return t;
}

/** His own shape: stuffed by hand, so not quite even, and gathered in where he is tied. */
function bodyGeometry(): BufferGeometry {
  const { long, short } = HAGGIS,
    rings = 30,
    segs = 40,
    pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    ix: number[] = [];
  // `t` goes from end to end and `a` winds upwards from the front, which is +Z.
  const p = (t: number, a: number): Vector3 => {
    const s = Math.sin(t * Math.PI),
      end = (1 - s) ** 3;
    const w =
      s ** 0.86 *
      short *
      (1 +
        0.014 * Math.sin(t * 9 + a * 2) * s +
        0.01 * Math.sin(t * 17 - a * 3) +
        0.075 * end * Math.sin(a * 9));
    return new Vector3(-Math.cos(t * Math.PI) * long, Math.sin(a) * w, Math.cos(a) * w);
  };
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= segs; j++) {
      const t = clamp(i / rings, 0.004, 0.996),
        a = (j / segs - 0.5) * Math.PI * 2,
        e = 0.003;
      const at = p(t, a),
        along = p(t + e, a).sub(p(t - e, a)),
        round = p(t, a + e).sub(p(t, a - e));
      nor.push(...along.cross(round).normalize());
      pos.push(...at);
      uv.push(0.5 + at.x / (long * 2), j / segs);
      if (i < rings && j < segs) {
        const k = i * (segs + 1) + j,
          up = k + segs + 1;
        ix.push(k, up, up + 1, k, up + 1, k + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}

/** Patches of coarse cloth, each woven the other way from the ones beside it, with his name sewn on. */
function cloth(map: CanvasTexture): MeshStandardMaterial {
  // Shadows are taken from the side the light is on, or there is a bright gap where he sits.
  const m = new MeshStandardMaterial({ map, roughness: 0.93, shadowSide: FrontSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gHigh = { value: 1 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float gHigh;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${SEEN}
        vec2 cell = vMapUv * vec2(${COLS}., ${ROWS}.);
        cell.x += mod(floor(cell.y), 2.) * ${((SKEW * COLS) / SIZE).toFixed(3)};
        vec2 in_ = fract(cell), way = mod(floor(cell.x) + floor(cell.y), 2.) < .5 ? in_ : in_.yx;
        // Five threads to a patch, over the ones either side and under them at the ends.
        float thread = mix(.6, abs(sin(way.y * 15.708)), seen(150.)), over = sin(way.x * 3.1416);
        float weave = (.45 + .55 * thread) * (.5 + .5 * over);
        // Whatever is pale is wool: his name, and the seam up his back.
        float wool = smoothstep(.36, .62, diffuseColor.r);
        float strand = mix(.6, abs(sin((vMapUv.x * 1.48 + vMapUv.y * 3.14) * 330.)), seen(105.));
        float high = mix(weave * .0042, .006 + strand * .0025, wool);
        diffuseColor.rgb *= mix(.76 + .56 * weave, 1. + .3 * strand, wool);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // The nap catches more of the light along the silhouette.
        float fuzz = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        diffuseColor.rgb += vec3(.35, .17, .06) * fuzz * fuzz;
        ${RELIEF}`
      );
  };
  return m;
}

function knots(): BufferGeometry {
  const m = new Mesher(),
    r = rng(21),
    gold = paint(0xc98f2c),
    string = paint(0x3b2420);
  for (const s of [-1, 1]) {
    const x0 = s * (HAGGIS.long - 0.03),
      n = 8;
    const ring = (x: number, w: number, j: number, wob = 0): Vector3 => {
      const a = (j / n) * Math.PI * 2;
      return new Vector3(
        x0 + s * x,
        Math.sin(a) * (w + (j % 2) * wob),
        Math.cos(a) * (w + (j % 2) * wob)
      );
    };
    for (let j = 0; j < n; j++) {
      const q = (
        x1: number,
        w1: number,
        x2: number,
        w2: number,
        c: Color,
        b1 = 0,
        b2 = 0
      ): void => {
        const a = ring(x1, w1, j, b1),
          b = ring(x1, w1, j + 1, b1),
          c2 = ring(x2, w2, j + 1, b2),
          d = ring(x2, w2, j, b2);
        if (s > 0) m.quad(a, d, c2, b, c);
        else m.quad(a, b, c2, d, c);
      };
      q(-0.03, 0.14, 0.05, 0.075, vary(string, r));
      q(0.05, 0.075, 0.09, 0.075, string);
      q(0.09, 0.065, 0.25, 0.12, vary(gold, r, 0.2), 0, 0.075);
      q(0.25, 0.12, 0.17, 0.02, vary(gold, r, 0.2).multiplyScalar(0.6), 0.075, 0);
    }
  }
  return m.build([], false);
}

/** A paper crown out of a cracker. */
export function crownGeometry(hex = 0x1440a8): BufferGeometry {
  const m = new Mesher(),
    r = rng(8),
    n = 7,
    blue = paint(hex);
  for (const inner of [false, true])
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2,
        b = ((i + 1) / (n * 2)) * Math.PI * 2;
      const k = inner ? 0.98 : 1;
      const p = (ang: number, y: number, w: number): Vector3 =>
        new Vector3(Math.sin(ang) * w * k, y, Math.cos(ang) * w * k);
      const tip = (q: number): number => (q % 2 ? 0.43 + 0.05 * Math.sin(q * 2.3) : 0.2);
      const c = vary(blue, r, 0.16).multiplyScalar(inner ? 0.5 : 1);
      const v = [p(a, 0, 0.27), p(b, 0, 0.27), p(b, 0.13, 0.295), p(a, 0.13, 0.295)] as const;
      const t0 = p(a, tip(i), 0.33),
        t1 = p(b, tip(i + 1), 0.33);
      if (inner) {
        m.quad(v[1], v[0], v[3], v[2], c);
        m.quad(v[2], v[3], t0, t1, c.clone().multiplyScalar(0.9));
      } else {
        m.quad(v[0], v[1], v[2], v[3], c);
        m.quad(v[3], v[2], t1, t0, c.clone().multiplyScalar(1.12));
        // A line of foil and folded diamonds, part of the paper mesh.
        const foil = paint(hex === 0x1440a8 ? 0xffce68 : 0xfff1bc);
        m.quad(
          p(a, 0.037, 0.281),
          p(b, 0.037, 0.281),
          p(b, 0.063, 0.286),
          p(a, 0.063, 0.286),
          foil
        );
        if (i % 2) {
          const l = p(a - 0.114, 0.189, 0.315),
            right = p(a + 0.114, 0.189, 0.315);
          const top = p(a, 0.29, 0.326),
            bottom = p(a, 0.098, 0.298);
          m.tri(l, bottom, top, foil);
          m.tri(bottom, right, top, paint(0xff8f39));
        }
      }
    }
  return m.build([], false);
}

const shared = (() => {
  let s: {
    body: BufferGeometry;
    knots: BufferGeometry;
    crown: BufferGeometry;
    skin: CanvasTexture;
  } | null = null;
  return () =>
    (s ??= { body: bodyGeometry(), knots: knots(), crown: crownGeometry(), skin: skin() });
})();

const goldCrown = (() => {
  let g: BufferGeometry | null = null;
  return () => (g ??= crownGeometry(0xe0a020));
})();

export class Haggis {
  root = new Group();
  private egg = new Group();
  private turn = new Group();
  private crown = new Group();
  gold = false;
  private paper: Mesh<BufferGeometry, MeshStandardMaterial>;
  // The crown is only balanced there: it lifts, tips and catches up.
  private lift = 0;
  private liftV = 0;
  private tipX = 0;
  private tipZ = 0;
  private tipVX = 0;
  private tipVZ = 0;
  private lastVX = 0;
  private lastVZ = 0;

  constructor() {
    const s = shared();
    const body = new Mesh(s.body, cloth(s.skin));
    const tied = new Mesh(
      s.knots,
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: DoubleSide })
    );
    const paper = (this.paper = new Mesh(
      s.crown,
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 1, // Any shine on paper this thin is a line of sparks along its edge.
        emissive: 0x0a2a80,
        emissiveIntensity: 0.12,
      })
    ));
    for (const m of [body, tied, paper]) m.castShadow = m.receiveShadow = true;
    this.egg.add(body, tied);
    this.turn.add(this.egg);
    paper.rotation.y = 0.2; // So that no fold is seen dead edge-on when he is at rest, which only sparkles.
    this.crown.add(paper);
    this.root.add(this.turn, this.crown);
  }

  /** The better crown, for somebody who has done everything there is to do. */
  gild(): void {
    const { paper } = this;
    if (this.gold) return;
    this.gold = true;
    paper.geometry = goldCrown();
    paper.material.emissive.set(0x8a4a08);
    paper.material.emissiveIntensity = 0.3;
  }

  copy(from: Haggis): void {
    for (const k of ['egg', 'turn', 'crown'] as const) {
      this[k].position.copy(from[k].position);
      this[k].quaternion.copy(from[k].quaternion);
      this[k].scale.copy(from[k].scale);
    }
  }

  update(s: Room, dt: number): void {
    this.root.position.set(s.x, s.y, s.z);
    const wide = 1 / Math.sqrt(s.squash);
    this.turn.position.y = HAGGIS.short * s.squash;
    this.turn.scale.set(wide, s.squash, wide);
    this.turn.rotation.y = s.yaw;
    this.egg.rotation.x = s.roll;

    if (dt <= 0) return;
    const ax = (s.vx - this.lastVX) / dt,
      az = (s.vz - this.lastVZ) / dt;
    this.lastVX = s.vx;
    this.lastVZ = s.vz;
    this.tipVX += (-this.tipX * 120 - this.tipVX * 7 + clamp(az, -40, 40) * -0.9 - s.vz * 2.6) * dt;
    this.tipVZ += (-this.tipZ * 120 - this.tipVZ * 7 + clamp(ax, -40, 40) * 0.9 + s.vx * 2.6) * dt;
    this.tipX = clamp(this.tipX + this.tipVX * dt, -0.6, 0.6);
    this.tipZ = clamp(this.tipZ + this.tipVZ * dt, -0.6, 0.6);
    // In the air it floats up off his head; on landing it claps back down.
    this.liftV += (s.grounded ? -15 : s.vy > 0 ? 0 : 3.4 - this.liftV * 4) * dt;
    this.lift += this.liftV * dt;
    if (this.lift < 0) {
      this.lift = 0;
      this.liftV = this.liftV < -0.8 ? -this.liftV * 0.3 : 0;
    }
    const top = HAGGIS.short * 2 * s.squash;
    // He looks better with it squint: over to one side when he is standing still.
    const squint = ease(
      (this.crown.userData.squint as number | undefined) ?? 1,
      s.speed < 1 ? 1 : 0.25,
      4,
      dt
    );
    this.crown.userData.squint = squint;
    this.crown.position.set(
      0.17 * squint * Math.cos(s.yaw),
      top - lerp(0.075, 0.13, squint) + this.lift,
      -0.17 * squint * Math.sin(s.yaw)
    );
    this.crown.quaternion
      .copy(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), this.tipX))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), this.tipZ - 0.27 * squint));
  }
}
