// The far side of the Five More Minutes door: a bedroom one evening in October 2004, dinner nearly ready,
// and a computer that has been left on.
import {
  type BufferGeometry,
  BackSide,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  PointLight,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type Material,
} from 'three';
import type { Beyond } from './beyond.ts';
import {
  ONCE,
  at,
  Mesher,
  chunk,
  clamp,
  lerp,
  matter,
  noise,
  paint,
  rng,
  vary,
  type Block,
  smooth,
} from './kit.ts';
import { time } from './outside.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
const LEFT = -3.1,
  RIGHT = 1.75,
  BACK = -4.9,
  HIGH = 2.72;
/** Middle of the screen. */
const SCREEN = V(-1.28, 1.24, -4.02);

export class Bedroom implements Beyond {
  scene = new Scene();
  world = new Group();
  tip = 0.05;
  spill = { colour: new Color(1, 0.58, 0.25), low: 1.2, high: 4.8 };
  walk = { u: 0.44, n: -2.05 };
  shots = {
    from: [
      // Pass above his left shoulder before closing in on the monitor.
      [0.34, 1.55, 3.0],
      [-0.66, 1.86, 0.1],
      [-1.05, 1.45, -2.65],
    ],
    to: [
      [-0.15, 1.25, -1],
      [-1.0, 1.2, -4],
      [-1.28, 1.24, -4.4],
    ],
    fov: 44,
  } as const;
  private telly = new Mudwick();
  private crt: PointLight;
  private steam: Mesh[] = [];

  constructor() {
    this.scene.add(this.world);
    const r = rng(2004),
      room = new Mesher(),
      things = new Mesher(),
      desk = new Mesher(),
      shiny = new Mesher();
    const blocks: Block[] = [];
    const block = (x: number, y: number, z: number, hx: number, hy: number, hz: number): void => {
      blocks.push({ m: at(x, y, z), hx, hy, hz });
    };

    /* ---------- shell ---------- */
    // Split finely, because the light in the corners is painted on the corners of the facets.
    const sheet = (
      a: Vector3,
      b: Vector3,
      c: Vector3,
      d: Vector3,
      nu: number,
      nv: number,
      colour: (p: Vector3) => Color,
      hole?: (p: Vector3) => boolean
    ): void => {
      const p = (i: number, j: number): Vector3 =>
        a
          .clone()
          .lerp(b, i / nu)
          .lerp(d.clone().lerp(c, i / nu), j / nv);
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          if (hole?.(p(i + 0.5, j + 0.5))) continue;
          room.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), colour);
        }
    };
    // Darker towards the floor, where the lamp does not reach.
    const paper = (along: number, y: number): Color =>
      paint(0xd8b8a4).multiplyScalar(
        (0.86 + 0.16 * noise(along * 5, y * 5)) * (0.72 + 0.28 * smooth(0, 0.9, y))
      );
    const skirting = paint(0xd9cdb2),
      board = (long: number): BufferGeometry => chunk(long, 0.13, 0.03, 0.01, 0);
    things.add(board(RIGHT - LEFT), at((LEFT + RIGHT) / 2, 0.065, BACK + 0.015), skirting);
    for (const x of [LEFT + 0.015, RIGHT - 0.015])
      things.add(board(-BACK), at(x, 0.065, BACK / 2, Math.PI / 2), skirting);
    const WIN = { z0: -3.7, z1: -2.2, y0: 1.05, y1: 2.2 };
    sheet(
      V(LEFT, 0, BACK),
      V(RIGHT, 0, BACK),
      V(RIGHT, HIGH, BACK),
      V(LEFT, HIGH, BACK),
      27,
      21,
      (p) => paper(p.x, p.y)
    );
    sheet(
      V(LEFT, 0, 0),
      V(LEFT, 0, BACK),
      V(LEFT, HIGH, BACK),
      V(LEFT, HIGH, 0),
      28,
      21,
      (p) => paper(p.z, p.y),
      (p) => p.z > WIN.z0 && p.z < WIN.z1 && p.y > WIN.y0 && p.y < WIN.y1
    );
    sheet(V(RIGHT, 0, BACK), V(RIGHT, 0, 0), V(RIGHT, HIGH, 0), V(RIGHT, HIGH, BACK), 28, 21, (p) =>
      paper(p.z, p.y)
    );
    sheet(
      V(LEFT, HIGH, BACK),
      V(RIGHT, HIGH, BACK),
      V(RIGHT, HIGH, 0),
      V(LEFT, HIGH, 0),
      14,
      14,
      () => paint(0xd8cfc0)
    );
    sheet(V(LEFT, 0, 0), V(RIGHT, 0, 0), V(RIGHT, 0, BACK), V(LEFT, 0, BACK), 56, 56, (p) =>
      paint(0x46688a)
        .multiplyScalar(0.8 + 0.3 * noise(p.x * 9, p.z * 9))
        .lerp(SUNLIT, 0.85 * sunlit(p.x, p.z))
    );
    block(LEFT - 0.3, 1.4, -2.5, 0.3, 1.4, 2.6);
    block(RIGHT + 0.3, 1.4, -2.5, 0.3, 1.4, 2.6);
    block(-0.6, 1.4, BACK - 0.3, 3, 1.4, 0.3);
    block(-0.6, HIGH + 0.3, -2.5, 3, 0.3, 3);

    /* ---------- window: the sun is going, and nobody has looked up ---------- */
    const mid = (WIN.z0 + WIN.z1) / 2,
      wide = WIN.z1 - WIN.z0;
    const outside = new Mesh(
      new PlaneGeometry(wide + 0.1, WIN.y1 - WIN.y0 + 0.1),
      new MeshBasicMaterial({ map: sunset(), color: new Color(1.35, 1.2, 1.1) })
    );
    outside.position.set(LEFT - 0.1, (WIN.y0 + WIN.y1) / 2, mid);
    outside.rotation.y = Math.PI / 2;
    this.world.add(outside);
    const frame = paint(0xe8e0d0);
    for (const z of [WIN.z0, mid, WIN.z1])
      things.add(
        chunk(0.09, WIN.y1 - WIN.y0 + 0.1, 0.07, 0.01, 0),
        at(LEFT, (WIN.y0 + WIN.y1) / 2, z),
        frame
      );
    for (const y of [WIN.y0, (WIN.y0 + WIN.y1) / 2, WIN.y1])
      things.add(chunk(0.09, 0.07, wide + 0.12, 0.01, 0), at(LEFT, y, mid), frame);
    things.add(chunk(0.24, 0.05, wide + 0.3, 0.015, 0), at(LEFT + 0.1, WIN.y0 - 0.06, mid), frame);
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) {
        things.add(
          chunk(0.07, 1.62, 0.085, 0.03, 0.02, i, 2, 6, 2),
          at(LEFT + 0.12 + (i & 1) * 0.045, 1.52, mid + s * (wide / 2 + 0.02 + i * 0.066)),
          vary(paint(0x6b3f7c), r, 0.14)
        );
      }
    things.add(
      new CylinderGeometry(0.018, 0.018, wide + 1.2, 8),
      at(LEFT + 0.14, 2.36, mid, 0, Math.PI / 2),
      paint(0x8a5a30)
    );

    /* ---------- desk ---------- */
    const pine = paint(0xa0683a),
      D = { x: -1.28, y: 0.86, z: -4.42, hx: 1.05, hz: 0.42 };
    desk.add(chunk(D.hx * 2, 0.06, D.hz * 2, 0.012, 0.01, 3, 12, 1, 6), at(D.x, D.y, D.z), (p) =>
      pine.clone().multiplyScalar(0.8 + 0.3 * noise(p.x * 2, p.z * 14))
    );
    for (const s of [-1, 1])
      desk.add(
        chunk(0.05, 0.84, D.hz * 1.9, 0.01, 0),
        at(D.x + s * (D.hx - 0.06), 0.42, D.z),
        vary(pine, r, 0.15)
      );
    desk.add(chunk(0.5, 0.66, 0.7, 0.012, 0), at(D.x + 0.74, 0.5, D.z), vary(pine, r, 0.1));
    for (let i = 0; i < 3; i++) {
      desk.add(
        chunk(0.44, 0.19, 0.03, 0.01, 0),
        at(D.x + 0.74, 0.28 + i * 0.215, D.z + 0.36),
        vary(pine, r, 0.1).multiplyScalar(1.12)
      );
      shiny.add(
        new SphereGeometry(0.02, 8, 6),
        at(D.x + 0.74, 0.28 + i * 0.215, D.z + 0.39),
        paint(0xd8b060)
      );
    }
    block(D.x, D.y - 0.02, D.z, D.hx, 0.05, D.hz);

    /* ---------- the computer ---------- */
    const beige = paint(0xd9cfb4),
      dusty = beige.clone().multiplyScalar(0.78);
    things.add(
      chunk(0.92, 0.76, 0.14, 0.05, 0, 0, 4, 4, 1),
      at(SCREEN.x, SCREEN.y + 0.01, SCREEN.z - 0.075),
      beige
    );
    // Dark recessed bezel rim framing the curved CRT tube.
    things.add(
      chunk(0.79, 0.6, 0.024, 0.012, 0, 0, 2, 2, 1),
      at(SCREEN.x, SCREEN.y, SCREEN.z - 0.012),
      paint(0x2b2722)
    );
    things.add(
      chunk(0.82, 0.66, 0.34, 0.09, 0, 0, 4, 4, 2),
      at(SCREEN.x, SCREEN.y, SCREEN.z - 0.26),
      dusty
    );
    things.add(chunk(0.5, 0.05, 0.42, 0.02, 0), at(SCREEN.x, 0.905, SCREEN.z - 0.2), dusty);
    shiny.add(
      new SphereGeometry(0.011, 8, 6),
      at(SCREEN.x + 0.38, SCREEN.y - 0.33, SCREEN.z),
      new Color(0.3, 2.6, 0.5)
    );
    const glass = new PlaneGeometry(0.74, 0.555, 12, 9),
      gp = glass.attributes.position!;
    for (let i = 0; i < gp.count; i++)
      gp.setZ(i, 0.03 * (1 - (gp.getX(i) / 0.37) ** 2) * (1 - (gp.getY(i) / 0.278) ** 2));
    const face = new Mesh(
      glass,
      new MeshBasicMaterial({ map: this.telly.texture, color: new Color(1.25, 1.25, 1.25) })
    );
    face.position.copy(SCREEN);
    this.world.add(face);
    things.add(
      chunk(0.62, 0.035, 0.2, 0.014, 0, 0, 2, 1, 1),
      at(SCREEN.x - 0.02, 0.915, SCREEN.z + 0.2, 0.03, 0.05),
      beige
    );
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 14; k++) {
        things.add(
          chunk(0.034, 0.016, 0.034, 0.006, 0, 0, 1, 1, 1),
          at(SCREEN.x - 0.295 + k * 0.0415, 0.938, SCREEN.z + 0.135 + row * 0.041, 0.03),
          vary(row === 3 && k > 4 && k < 9 ? beige : paint(0xbfb59b), r, 0.1)
        );
      }
    things.add(
      chunk(0.23, 0.008, 0.2, 0.003, 0),
      at(SCREEN.x + 0.5, 0.895, SCREEN.z + 0.18, -0.1),
      paint(0x2c4a7a)
    );
    things.add(
      new SphereGeometry(0.045, 12, 8),
      at(SCREEN.x + 0.5, 0.912, SCREEN.z + 0.17, -0.15).scale(V(0.8, 0.55, 1.25)),
      beige
    );
    // The tower, under the desk, making its noise.
    things.add(chunk(0.22, 0.52, 0.5, 0.015, 0), at(D.x - 0.72, 0.28, D.z + 0.05, 0.05), dusty);
    things.add(chunk(0.17, 0.05, 0.02, 0.006, 0), at(D.x - 0.72, 0.46, D.z + 0.31, 0.05), beige);
    shiny.add(
      new SphereGeometry(0.009, 6, 5),
      at(D.x - 0.66, 0.34, D.z + 0.315),
      new Color(2.6, 1.6, 0.2)
    );

    /* ---------- mugs. All of them ---------- */
    const mug = (x: number, y: number, z: number, hex: number, turn: number): void => {
      const c = paint(hex);
      things.add(new CylinderGeometry(0.055, 0.05, 0.12, 14, 1, true), at(x, y + 0.06, z), c);
      things.add(
        new CylinderGeometry(0.048, 0.048, 0.004, 12),
        at(x, y + 0.095, z),
        paint(0x3a1e10)
      );
      things.add(
        new TorusGeometry(0.036, 0.011, 6, 12),
        at(x + Math.cos(turn) * 0.06, y + 0.06, z - Math.sin(turn) * 0.06, turn),
        c.clone().multiplyScalar(0.9)
      );
    };
    mug(-2.12, 0.89, -4.2, 0x3f7fae, 2.6);
    mug(-1.98, 0.89, -4.45, 0xb8455c, 0.4);
    mug(-0.4, 0.89, -4.3, 0x4d9448, 0.2);
    const [puff, pg] = canvas(32, 32),
      soft = pg.createRadialGradient(16, 16, 0, 16, 16, 16);
    soft.addColorStop(0, 'rgba(255,255,255,1)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    pg.fillStyle = soft;
    pg.fillRect(0, 0, 32, 32);
    const wisp = texture(puff);
    for (let i = 0; i < 3; i++) {
      const s = new Mesh(
        new PlaneGeometry(0.1, 0.22),
        new MeshBasicMaterial({ map: wisp, transparent: true, opacity: 0, depthWrite: false })
      );
      s.position.set(-0.4 + (i - 1) * 0.02, 1.1, -4.3);
      this.steam.push(s);
      this.world.add(s);
    }

    /* ---------- walls: shelf, notes, posters ---------- */
    desk.add(chunk(1.3, 0.04, 0.2, 0.01, 0.01), at(-1.3, 1.92, BACK + 0.12), pine);
    let bx = -1.86;
    for (const [w, h, hex, lean] of [
      [0.05, 0.25, 0x7c2a3c, 0],
      [0.06, 0.3, 0x2f5f80, 0],
      [0.07, 0.27, 0xb8963a, 0],
      [0.05, 0.25, 0x3a7a3c, 0],
      [0.06, 0.24, 0x5c4080, 0],
      [0.05, 0.26, 0xb05a48, -0.3],
    ] as const) {
      things.add(
        chunk(w - 0.006, h, 0.16, 0.008, 0),
        at(bx + (lean ? 0.05 : 0), 1.94 + h / 2, BACK + 0.12, 0, 0, lean),
        paint(hex)
      );
      bx += w;
    }
    shiny.add(
      new CylinderGeometry(0.05, 0.03, 0.1, 10),
      at(-0.9, 2.05, BACK + 0.12),
      paint(0xe0b040)
    );
    shiny.add(chunk(0.09, 0.05, 0.08, 0.006, 0), at(-0.9, 1.965, BACK + 0.12), paint(0x2a2624));
    const pin = (
      w: number,
      h: number,
      x: number,
      y: number,
      z: number,
      ry: number,
      rz: number,
      map: CanvasTexture
    ): void => {
      const m = new Mesh(
        new PlaneGeometry(w, h),
        new MeshStandardMaterial({ map, roughness: 0.9, side: DoubleSide })
      );
      m.position.set(x, y, z);
      m.rotation.set(0, ry, rz);
      this.world.add(m);
    };
    pin(0.17, 0.17, -2.2, 1.55, BACK + 0.01, 0, 0.08, scrap('#ffe46b', ['dinner', '@ 7']));
    pin(0.17, 0.17, -2.02, 1.36, BACK + 0.012, 0, -0.1, scrap('#f59ab8', ['feed', 'goblins']));
    pin(0.17, 0.17, -0.58, 1.5, BACK + 0.012, 0, 0.12, scrap('#9adf9a', ['hydrate']));
    pin(0.62, 0.86, 0.35, 1.62, BACK + 0.012, 0, -0.025, poster());
    pin(0.62, 0.86, RIGHT - 0.012, 1.55, -3.3, -Math.PI / 2, 0.03, poster(1));
    pin(0.3, 0.36, -0.22, 1.72, BACK + 0.013, 0, 0.02, calendar());

    /* ---------- chair, pushed back in a hurry ---------- */
    const CH = { x: -0.12, z: -3.35, ry: 0.9 };
    const chair = (x: number, y: number, z: number, rx = 0) =>
      at(CH.x, 0, CH.z, CH.ry).multiply(at(x, y, z, 0, rx));
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      things.add(
        chunk(0.05, 0.04, 0.28, 0.012, 0),
        chair(Math.sin(a) * 0.14, 0.07, Math.cos(a) * 0.14).multiply(at(0, 0, 0, a)),
        paint(0x201d24)
      );
      things.add(
        new SphereGeometry(0.032, 8, 6),
        chair(Math.sin(a) * 0.28, 0.034, Math.cos(a) * 0.28),
        paint(0x141216)
      );
    }
    things.add(new CylinderGeometry(0.03, 0.03, 0.4, 8), chair(0, 0.27, 0), paint(0x55525c));
    things.add(chunk(0.48, 0.09, 0.46, 0.035, 0.01, 1, 4, 2, 4), chair(0, 0.5, 0), paint(0x1f3a86));
    things.add(
      chunk(0.44, 0.5, 0.08, 0.035, 0.01, 2, 4, 4, 2),
      chair(0, 0.88, 0.24, 0.12),
      paint(0x1f3a86)
    );
    block(CH.x, 0.5, CH.z, 0.24, 0.05, 0.24);

    /* ---------- bed, which was going to be made ---------- */
    const B = { x: 1.12, z: -3.75 };
    desk.add(chunk(1.15, 0.3, 2.05, 0.03, 0), at(B.x, 0.17, B.z), vary(pine, r));
    things.add(chunk(1.1, 0.22, 2.0, 0.07, 0.01, 4, 4, 2, 6), at(B.x, 0.42, B.z), paint(0xe9e4d8));
    things.add(
      chunk(0.7, 0.16, 0.42, 0.07, 0.05, 8, 5, 2, 4),
      at(B.x - 0.08, 0.6, B.z - 0.72, 0.16, 0.12),
      paint(0xf4efe4)
    );
    const quilt = (x: number, z: number): number =>
      0.55 + 0.17 * noise(x * 4.1, z * 3.3, 2) + 0.07 * noise(x * 11, z * 9, 4);
    const qx = 16,
      qz = 18;
    for (let i = 0; i < qx; i++)
      for (let j = 0; j < qz; j++) {
        const p = (a: number, b: number): Vector3 => {
          const x = lerp(-0.68, 0.58, a / qx),
            z = lerp(-0.42, 1.12, b / qz) + 0.16 * noise(a * 0.4, 3),
            over = clamp((-0.56 - x) / 0.12);
          return V(B.x + x, lerp(quilt(x, z), 0.2, over), B.z + z);
        };
        const check = ((i >> 1) + (j >> 1)) & 1;
        things.quad(
          p(i, j),
          p(i, j + 1),
          p(i + 1, j + 1),
          p(i + 1, j),
          check ? paint(0x232a72) : paint(0x2c3690)
        );
      }
    block(B.x, 0.3, B.z, 0.58, 0.3, 1.02);

    /* ---------- the floor, which is Mum's whole case ---------- */
    const sock = (x: number, z: number, ry: number, hex: number): void => {
      things.add(chunk(0.09, 0.05, 0.24, 0.024, 0.02, x, 2, 2, 4), at(x, 0.026, z, ry), paint(hex));
      things.add(
        chunk(0.09, 0.05, 0.13, 0.024, 0.02, z, 2, 2, 3),
        at(x + Math.sin(ry + 1.3) * 0.1, 0.026, z + Math.cos(ry + 1.3) * 0.1, ry + 1.3),
        paint(hex)
      );
    };
    sock(-1.9, -2.4, 0.4, 0xe8e2d4);
    sock(0.3, -2.1, 2.1, 0xd05a3a);
    sock(-2.4, -1.5, 1.1, 0x4a8a90);
    for (let i = 0; i < 6; i++)
      things.add(
        chunk(0.1, 0.03, 0.06, 0.012, 0.05, i * 7, 3, 1, 2),
        at(lerp(-2.6, 0.4, r()), 0.018, lerp(-3.4, -1.2, r()), r() * 6),
        paint([0xe0b030, 0xc03048, 0x3a80b0][i % 3]!)
      );
    things.add(
      new CylinderGeometry(0.16, 0.12, 0.32, 14, 1, true),
      at(-2.55, 0.17, -4.4),
      paint(0x1f5f86)
    );
    for (let i = 0; i < 5; i++)
      things.add(
        chunk(0.1, 0.09, 0.1, 0.03, 0.07, i * 5, 2, 2, 2),
        at(-2.55 + (r() - 0.5) * 0.14, 0.31 + r() * 0.05, -4.4 + (r() - 0.5) * 0.14, r() * 6),
        paint(0xf0ece0)
      );
    // A school bag, not opened.
    things.add(
      chunk(0.42, 0.42, 0.2, 0.08, 0.05, 6, 4, 4, 3),
      at(-2.72, 0.22, -2.9, 1.2, -0.2),
      paint(0x27553c)
    );
    things.add(
      chunk(0.3, 0.18, 0.06, 0.03, 0.02, 9),
      at(-2.6, 0.17, -2.86, 1.2, -0.2),
      paint(0x1f4530)
    );

    /* ---------- desk lamp ---------- */
    things.add(new CylinderGeometry(0.09, 0.1, 0.03, 14), at(-0.55, 0.905, -4.62), paint(0xc23a2e));
    things.add(
      new CylinderGeometry(0.013, 0.013, 0.4, 7),
      at(-0.6, 1.1, -4.62, 0, 0, 0.25),
      paint(0x9a9aa2)
    );
    things.add(
      new CylinderGeometry(0.03, 0.1, 0.15, 14, 1, true),
      at(-0.62, 1.34, -4.58, 0, 0.3, -0.35),
      paint(0xc23a2e)
    );

    const add = (m: Mesher, mat: Material, over: readonly Block[]): void => {
      this.world.add(new Mesh(m.build(over, false), mat));
    };
    add(room, matter({ grain: 0.12, scale: 16, rough: 0.95 }), blocks);
    const plain = matter({ grain: 0.14, scale: 12, rough: 0.75 });
    plain.side = DoubleSide;
    add(things, plain, blocks);
    add(desk, matter({ kind: 'wood', grain: 0.42, rough: 0.6 }), blocks);
    add(
      shiny,
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.3,
        metalness: 0.3,
        emissive: 0xffffff,
        emissiveIntensity: 0,
      }),
      []
    );
    const pips = new Mesher(); // Lights that glow whatever is shining on them.
    pips.add(
      new SphereGeometry(0.013, 8, 6),
      at(SCREEN.x + 0.37, SCREEN.y - 0.315, SCREEN.z + 0.01),
      new Color(0.4, 3, 0.6)
    );
    pips.add(new SphereGeometry(0.036, 8, 6), at(-0.65, 1.27, -4.55), new Color(3.2, 2.2, 1.1));
    const star = rng(9);
    for (let i = 0; i < 34; i++)
      pips.add(
        new SphereGeometry(0.016, 4, 2),
        at(lerp(LEFT, RIGHT, star()), HIGH - 0.01, lerp(BACK, -0.6, star())),
        new Color(0.5, 0.62, 0.4)
      ); // glow stars
    this.world.add(new Mesh(pips.build([], false), new MeshBasicMaterial({ vertexColors: true })));
    // Landing beyond the door frame, so nobody ever sees outside the box.
    const dark = new Mesh(
      new SphereGeometry(12, 8, 6),
      new MeshBasicMaterial({ color: 0x07060c, side: BackSide })
    );
    dark.position.z = -2;
    this.world.add(dark);

    this.crt = new PointLight(new Color(0.7, 1, 0.75), 5, 7, 1.5);
    this.crt.position.set(SCREEN.x, SCREEN.y + 0.1, SCREEN.z + 1.0);
    const hall = new PointLight(new Color(1, 0.68, 0.42), 2.4, 6, 1.5);
    hall.position.set(0.1, 1.7, 0.15);
    const sun = new PointLight(new Color(1, 0.56, 0.24), 9, 8, 1.3);
    sun.position.set(LEFT + 0.5, 1.9, mid + 0.1);
    this.world.add(this.crt, hall, sun);
    this.scene.add(new HemisphereLight(new Color(1, 0.72, 0.6), new Color(0.42, 0.32, 0.34), 0.6));
  }

  ground = (): number => 0;
  lift = 0;

  update(eye: Vector3, _him: Vector3, _dt: number, share: number): void {
    const t = time.value;
    this.telly.play(t);
    this.crt.intensity = 0.9 + 0.9 * noise(t * 7, 1) + (Math.floor(t * 1.6667) % 5 === 0 ? 0.4 : 0);
    // Fade the three wisps in as the mug becomes legible through the door.
    const steam = smooth(0.4, 0.65, share);
    this.steam.forEach((s, i) => {
      s.visible = steam > 0;
      if (!s.visible) return;
      const k = (t * 0.35 + i / 3) % 1;
      s.position.y = 1.06 + k * 0.24;
      s.position.x = -0.4 + Math.sin(t * 1.3 + i * 2 + k * 3) * 0.03;
      s.rotation.y = Math.atan2(eye.x - s.position.x, eye.z - s.position.z);
      (s.material as MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * 0.16 * steam;
    });
  }
}

/* ------------------------------------------------------------------ */

/** `how`: `ONCE`, unless it is painted again and again. */
function canvas(
  w: number,
  h: number,
  how: CanvasRenderingContext2DSettings = ONCE
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', how)!];
}
function texture(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The game on the screen, playing itself. It moves on a 600 ms tick, as was the custom. */
class Mudwick {
  texture: CanvasTexture;
  private g: CanvasRenderingContext2D;
  private field: HTMLCanvasElement;
  private beat = -1;
  private folk = [
    [6, 6, '#b33a3a'],
    [9, 4, '#7a4ac0'],
    [12, 9, '#3a6ac0'],
    [6, 8, '#c08a3a'],
  ].map(([x, y, c]) => ({ x: x as number, y: y as number, c: c as string }));
  private goblins = [
    { x: 15, y: 5 },
    { x: 14, y: 7 },
    { x: 3, y: 5 },
  ];
  private r = rng(600);
  private hits: { x: number; y: number; n: number }[] = [];

  constructor() {
    const [c, g] = canvas(256, 192, {});
    this.g = g;
    const [f, q] = canvas(256, 192, {});
    this.field = f;
    const r = rng(31);
    // The clearing, camp and south roof occupy the same part of the tube as
    // they do when Mike sits down. Paint the terrain once and reuse it on the map.
    const rect = (colour: string, x: number, y: number, w: number, h: number) => {
      q.fillStyle = colour;
      q.fillRect(x, y, w, h);
    };
    rect('#689347', 0, 0, 190, 136);
    for (let i = 0; i < 380; i++) {
      rect(
        r() < 0.5 ? '#7d9f5044' : '#336e4444',
        Math.floor(r() * 188),
        Math.floor(r() * 134),
        9,
        6
      );
    }
    for (let y = 0; y < 136; y++) {
      const centre = Math.round(130 + 12 * Math.sin(y / 23) - y * 0.24);
      const half = 10 + Math.floor(r() * 4);
      rect('#978253', centre - half - 2, y, half * 2 + 4, 1);
      rect('#b79462', centre - half, y, half * 2, 1);
      rect('#cca675', centre + Math.floor(r() * 16) - 8, y, 3, 1);
    }
    for (let i = 0; i < 230; i++) {
      const x = Math.floor(r() * 188),
        y = Math.floor(r() * 112);
      if (Math.abs(x - 125) < 28) continue;
      rect('#456d37', x, y, 1, 3);
      rect(i % 7 === 0 ? '#ffe38e' : i % 3 ? '#9aba56' : '#b4d2f5', x, y, 2, 1);
    }
    const fir = (x: number, y: number) => {
      rect('#513821', x - 1, y - 6, 3, 6);
      for (let j = 0; j < 3; j++) {
        for (let k = 0; k < 9; k++) {
          const w = Math.floor(k * 0.8);
          rect('#193d2c', x - w, y - 12 - j * 5 + k, 2 * w + 1, 1);
          rect('#32653c', x - w, y - 12 - j * 5 + k, w + 1, 1);
          if (k % 2 === 0) rect('#658f44', x - w, y - 12 - j * 5 + k, 2, 1);
        }
      }
    };
    for (const x of [4, 17, 32, 48, 66, 81, 95, 139, 155, 171, 186])
      fir(x, 97 + Math.floor(r() * 6));
    for (const x of [10, 24, 172, 186]) fir(x, 16 + Math.floor(r() * 9));
    rect('#563424', 16, 110, 61, 26);
    for (let i = 0; i < 8; i++) {
      rect('#542e20', 21 - i, 102 + i * 3, 52 + 2 * i, 3);
      rect('#a75234', 22 - i, 102 + i * 3, 50 + 2 * i, 2);
    }
    rect('#d6ac6b', 19, 126, 55, 10);
    for (const x of [26, 55]) {
      rect('#472c21', x, 110, 12, 12);
      rect('#ffe093', x + 2, 112, 8, 8);
      rect('#764631', x + 5, 112, 2, 8);
      rect('#764631', x + 2, 115, 8, 2);
      for (let j = 0; j < 7; j++) rect('#77362a', x + 6 - j, 104 + j, 2 * j + 1, 1);
    }
    rect('#684525', 81, 12, 3, 18);
    rect('#553819', 74, 11, 18, 10);
    rect('#bb864b', 75, 12, 16, 8);
    rect('#ffe4af', 79, 15, 8, 2);
    rect('#ffe4af', 84, 14, 2, 4);
    const glow = q.createRadialGradient(43, 74, 1, 43, 74, 20);
    glow.addColorStop(0, '#ffb13a');
    glow.addColorStop(1, '#ec722000');
    q.fillStyle = glow;
    q.fillRect(23, 54, 40, 40);
    rect('#503123', 37, 78, 13, 3);
    // The round map and the three tabs are still recognisable through the door.
    rect('#251f19', 190, 0, 66, 192);
    rect('#483b2f', 192, 2, 63, 188);
    q.save();
    q.beginPath();
    q.arc(225, 32, 29, 0, Math.PI * 2);
    q.clip();
    q.drawImage(f, 0, 0, 190, 136, 192, 3, 66, 58);
    rect('#fff4bb', 224, 31, 3, 3);
    q.restore();
    q.strokeStyle = '#1e150e';
    q.lineWidth = 3;
    q.stroke();
    q.font = 'bold 8px monospace';
    q.fillStyle = '#ffb346';
    q.fillText('Bronze Sword', 194, 72);
    q.fillText('Dinner', 194, 84);
    q.fillStyle = '#ffe4ac';
    q.fillText('5:00', 231, 84);
    for (const [i, name] of ['Pack', 'Skills', 'Orders'].entries()) {
      rect(i === 0 ? '#932f26' : '#30231c', 193 + i * 21, 92, 20, 13);
      q.fillStyle = '#ffd067';
      q.fillText(name, 194 + i * 21, 101, 18);
    }
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 7; j++) rect('#352b24', 193 + i * 15, 108 + j * 11, 14, 10);
    rect('#382c22', 0, 135, 190, 57);
    rect('#e8d7ad', 1, 137, 188, 53);
    this.texture = texture(c);
    this.texture.magFilter = NearestFilter;
    this.play(0);
  }

  play(t: number): void {
    const beat = Math.floor(t / 0.6);
    if (beat === this.beat) return;
    this.beat = beat;
    const { g, r } = this;
    const step = (o: { x: number; y: number }, x: number, y: number): void => {
      o.x = clamp(o.x + Math.sign(x), 1, 17);
      o.y = clamp(o.y + Math.sign(y), 1, 7);
    };
    this.hits = [];
    this.folk.forEach((f, i) => {
      const foe = this.goblins[i % 3]!,
        dx = foe.x - f.x,
        dy = foe.y - f.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) step(f, dx, Math.abs(dx) > 1 ? 0 : dy);
      else if (r() < 0.7) {
        this.hits.push({ x: foe.x, y: foe.y, n: Math.floor(r() * 4) });
        if (r() < 0.14) {
          foe.x = 2 + Math.floor(r() * 15);
          foe.y = 2 + Math.floor(r() * 6);
        }
      }
    });
    for (const o of this.goblins) if (r() < 0.3) step(o, r() - 0.5, r() - 0.5);
    g.drawImage(this.field, 0, 0);
    for (let i = 0; i < 5; i++) {
      const height = 5 + ((beat * 3 + i * 7) % 8);
      g.fillStyle = i % 2 ? '#ffdc48' : '#f67629';
      g.fillRect(38 + 2 * i, 78 - height, 3, height);
    }
    g.fillStyle = '#fff1a6';
    g.fillRect(42, 71, 3, 7);
    const man = (x: number, y: number, body: string, skin: string): void => {
      g.fillStyle = 'rgba(0,0,0,.3)';
      g.fillRect(x + 1, y + 11, 8, 2);
      g.fillStyle = skin;
      g.fillRect(x + 3, y, 5, 4);
      g.fillStyle = body;
      g.fillRect(x + 2, y + 4, 7, 5);
      g.fillStyle = '#2a2018';
      g.fillRect(x + 3, y + 9, 2, 3);
      g.fillRect(x + 6, y + 9, 2, 3);
    };
    for (const o of this.goblins) {
      man(o.x * 10, o.y * 10, '#6a4a2a', '#6fc04a');
      g.fillStyle = '#6fc04a';
      g.fillRect(o.x * 10 + 1, o.y * 10 + 1, 9, 1);
    }
    for (const f of this.folk) man(f.x * 10, f.y * 10, f.c, '#e8b890');
    g.font = 'bold 8px monospace';
    g.textAlign = 'center';
    for (const h of this.hits) {
      g.fillStyle = h.n ? '#c02020' : '#2050c0';
      g.fillRect(h.x * 10, h.y * 10 - 2, 10, 9);
      g.fillStyle = '#fff';
      g.fillText(String(h.n), h.x * 10 + 5, h.y * 10 + 5);
    }
    g.textAlign = 'left';
    const chat = [
      'Welcome to Mudwick Online.',
      'xX_goblin_Xx: brb dinner',
      'You chop the tree.',
      'Trader Wyn: No.',
      'flaxlad04: buying gf',
      'You are now level 4.',
      'mum: DINNER',
    ];
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#715235', '#392b23', '#26667c'][((beat >> 3) + i) & 1 ? 1 : i]!;
      g.fillText(chat[((beat >> 3) + i) % chat.length]!, 4, 164 + i * 10);
    }
    g.fillStyle = 'rgba(0,0,0,.13)';
    for (let y = 0; y < 192; y += 2) g.fillRect(0, y, 256, 1);
    this.texture.needsUpdate = true;
  }
}

/** How much of the low sun reaches a spot on the carpet: four panes, stretched across the floor. */
function sunlit(x: number, z: number): number {
  const edge = (v: number, a: number, b: number): number =>
    clamp((v - a) / 0.07 + 0.5) * clamp((b - v) / 0.07 + 0.5);
  const y = (x - LEFT) / 1.45,
    w = z - y * 0.45;
  return (
    (edge(y, 1.09, 1.58) + edge(y, 1.67, 2.16)) * (edge(w, -3.66, -3.0) + edge(w, -2.9, -2.24))
  );
}
const SUNLIT = new Color(1.5, 0.72, 0.3);

function sunset(): CanvasTexture {
  const [c, g] = canvas(384, 300),
    r = rng(12);
  const sky = g.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, '#c98a9e');
  sky.addColorStop(0.55, '#f3a878');
  sky.addColorStop(1, '#ffd79a');
  g.fillStyle = sky;
  g.fillRect(0, 0, 384, 300);
  for (let i = 0; i < 15; i++) {
    const y = 24 + r() * 170;
    g.globalAlpha = 0.12 + r() * 0.2;
    g.fillStyle = r() < 0.5 ? '#ffe3b8' : '#b87894';
    g.beginPath();
    g.ellipse(r() * 384, y, 40 + r() * 70, 4 + r() * 8, 0, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  const glow = g.createRadialGradient(268, 214, 8, 268, 214, 120);
  glow.addColorStop(0, 'rgba(255,250,220,1)');
  glow.addColorStop(0.16, 'rgba(255,236,170,.85)');
  glow.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = glow;
  g.fillRect(0, 60, 384, 240);
  g.fillStyle = '#5a3440';
  for (let i = 0; i < 6; i++) {
    const x = i * 68 - 8,
      h = 34 + (i % 3) * 11;
    g.fillRect(x, 300 - h, 62, h);
    g.beginPath();
    g.moveTo(x - 6, 300 - h);
    g.lineTo(x + 31, 300 - h - 24);
    g.lineTo(x + 68, 300 - h);
    g.fill();
    g.fillRect(x + 42, 300 - h - 28, 8, 20);
  }
  g.fillStyle = '#ffd98a';
  for (const [x, y] of [
    [22, 276],
    [96, 270],
    [228, 278],
  ] as const)
    g.fillRect(x, y, 12, 13);
  return texture(c);
}

function scrap(back: string, lines: string[]): CanvasTexture {
  const [c, g] = canvas(128, 128);
  g.fillStyle = back;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#33304a';
  g.font = '500 34px "Alegreya Sans", sans-serif';
  g.textAlign = 'center';
  lines.forEach((l, i) => {
    g.fillText(l, 64, 74 - (lines.length - 1) * 17 + i * 36);
  });
  return texture(c);
}

function poster(kind = 0): CanvasTexture {
  const [c, g] = canvas(256, 356),
    r = rng(5 + kind);
  const sky = g.createLinearGradient(0, 0, 0, 356);
  sky.addColorStop(0, kind ? '#20124a' : '#e8903a');
  sky.addColorStop(1, kind ? '#c0407a' : '#f8d878');
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 356);
  g.textAlign = 'center';
  if (kind) {
    g.fillStyle = '#ffd86a';
    g.beginPath();
    g.arc(128, 190, 66, 0, 7);
    g.fill();
    g.fillStyle = '#c0407a';
    for (let i = 0; i < 7; i++) g.fillRect(50, 176 + i * 12, 156, 2 + i);
    g.fillStyle = '#fff';
    g.font = '700 38px "Alegreya Sans", sans-serif';
    g.fillText('THE NEEPS', 128, 60);
    g.font = '500 22px "Alegreya Sans", sans-serif';
    g.fillText('BARROWLAND · 2004', 128, 326);
  } else {
    g.fillStyle = '#3f7d2c';
    g.beginPath();
    g.ellipse(128, 372, 210, 130, 0, 0, 7);
    g.fill();
    g.fillStyle = '#6fc04a';
    g.beginPath();
    g.ellipse(128, 206, 50, 46, 0, 0, 7);
    g.fill();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + s * 40, 192);
      g.lineTo(128 + s * 104, 166);
      g.lineTo(128 + s * 44, 218);
      g.fill();
    }
    g.fillStyle = '#fff4c0';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(128 + s * 19, 198, 11, 0, 7);
      g.fill();
    }
    g.fillStyle = '#20180c';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(128 + s * 17, 200, 5, 0, 7);
      g.fill();
    }
    g.fillRect(104, 226, 48, 5);
    g.fillStyle = '#fff';
    g.fillRect(112, 226, 7, 9);
    g.fillRect(138, 226, 7, 9);
    g.fillStyle = '#5a3418';
    g.beginPath();
    g.moveTo(74, 356);
    g.lineTo(92, 252);
    g.lineTo(164, 252);
    g.lineTo(182, 356);
    g.fill();
    g.fillStyle = '#4a1f10';
    g.font = '46px "Young Serif", serif';
    g.fillText('MUDWICK', 128, 66);
    g.font = '500 21px "Alegreya Sans", sans-serif';
    g.fillText('Your goblins miss you', 128, 98);
  }
  g.globalAlpha = 0.07;
  g.fillStyle = '#000';
  for (let i = 0; i < 160; i++) g.fillRect(r() * 256, r() * 356, 3, 3);
  return texture(c);
}

function calendar(): CanvasTexture {
  const [c, g] = canvas(200, 240);
  g.fillStyle = '#f0e8d4';
  g.fillRect(0, 0, 200, 240);
  g.fillStyle = '#a8302c';
  g.fillRect(0, 0, 200, 52);
  g.fillStyle = '#fff';
  g.font = '700 32px "Alegreya Sans", sans-serif';
  g.textAlign = 'center';
  g.fillText('OCT', 100, 38);
  g.strokeStyle = '#8a8070';
  for (let i = 0; i <= 7; i++) {
    g.beginPath();
    g.moveTo(16 + i * 24, 66);
    g.lineTo(16 + i * 24, 226);
    g.stroke();
  }
  for (let j = 0; j <= 5; j++) {
    g.beginPath();
    g.moveTo(16, 66 + j * 32);
    g.lineTo(184, 66 + j * 32);
    g.stroke();
  }
  g.strokeStyle = '#c02a2a';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(124, 146, 16, 0, 7);
  g.stroke();
  return texture(c);
}
