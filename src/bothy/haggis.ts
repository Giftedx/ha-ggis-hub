// Himself. An egg of patchwork tied at both ends, with his name on the front and a paper
// crown that never quite keeps up.
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { Mesher, clamp, ease, lerp, paint, rng, vary } from './kit.ts';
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

function skin(): CanvasTexture {
  const W = 1024,
    H = 1024,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!,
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
  const cols = 34,
    rows = 40;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      g.fillStyle = tones[Math.floor(r() * tones.length)]!;
      const sk = (j % 2) * 4;
      g.fillRect((i * W) / cols - sk, (j * H) / rows, W / cols + 5, H / rows + 1);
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

function bodyGeometry(): BufferGeometry {
  const { long, short } = HAGGIS,
    rings = 14,
    segs = 18,
    pos: number[] = [],
    uv: number[] = [];
  const p = (i: number, j: number): [Vector3, number, number] => {
    const t = i / rings,
      a = (j / segs) * Math.PI * 2,
      x = -Math.cos(t * Math.PI) * long;
    const w = Math.sin(t * Math.PI) ** 0.86 * short * (1 + 0.012 * Math.sin(i * 5 + j * 3));
    // a = 0 faces +Z (outwards); it winds upwards.
    return [
      new Vector3(x, Math.sin(a) * w, Math.cos(a) * w),
      0.5 + x / (long * 2),
      0.5 + (a > Math.PI ? a - Math.PI * 2 : a) / (Math.PI * 2),
    ];
  };
  for (let i = 0; i < rings; i++)
    for (let k = 0; k < segs; k++) {
      const j = k - segs / 2;
      const A = p(i, j),
        B = p(i + 1, j),
        C = p(i + 1, j + 1),
        D = p(i, j + 1);
      const v0 = 0.5 + j / segs,
        v1 = 0.5 + (j + 1) / segs;
      for (const [q, v] of [
        [A, v0],
        [B, v0],
        [C, v1],
        [A, v0],
        [C, v1],
        [D, v1],
      ] as const) {
        pos.push(q[0].x, q[0].y, q[0].z);
        uv.push(q[1], v);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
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

function crownGeometry(): BufferGeometry {
  const m = new Mesher(),
    r = rng(8),
    n = 7,
    blue = paint(0x1440a8);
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

export class Haggis {
  root = new Group();
  private egg = new Group();
  private turn = new Group();
  private crown = new Group();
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
    const body = new Mesh(s.body, new MeshStandardMaterial({ map: s.skin, roughness: 0.62 }));
    const tied = new Mesh(
      s.knots,
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: DoubleSide })
    );
    const paper = new Mesh(
      s.crown,
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.55,
        emissive: 0x0a2a80,
        emissiveIntensity: 0.12,
      })
    );
    for (const m of [body, tied, paper]) m.castShadow = m.receiveShadow = true;
    this.egg.add(body, tied);
    this.turn.add(this.egg);
    paper.rotation.y = 0.2; // So that no fold is seen dead edge-on when he is at rest, which only sparkles.
    this.crown.add(paper);
    this.root.add(this.turn, this.crown);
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
