// The bothy: every stone, slab, plank and plate. Built once when the page opens.
import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import {
  BACK_Z,
  DOOR,
  DOORS,
  HEARTH,
  HOUSE,
  OPENING,
  SOLIDS,
  WALLS,
  roofY,
  type Wall,
} from './plan.ts';
import { buildRoof, hangings } from './roof.ts';
import {
  ONCE,
  Mesher,
  NOISE,
  at,
  chunk,
  clamp,
  fbm,
  grainy,
  grit,
  lerp,
  matter,
  noise,
  paint,
  rng,
  shaded,
  smooth,
  vary,
  type Block,
} from './kit.ts';
import { dark, time } from './outside.ts';

const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
const UP = V(0, 1, 0);
/** Wall space: x along the wall, y up, z into the room. */
export const wallMatrix = (w: Wall): Matrix4 =>
  new Matrix4().makeBasis(V(w.dx, 0, w.dz), UP, V(w.nx, 0, w.nz)).setPosition(w.ax, 0, w.az);

const STONE = [0x9b8c80, 0x8a7d78, 0xa8957f, 0x7b7276, 0xb3a28c, 0x93827a, 0x6f686f].map(paint);
const OAK = paint(0x6b4024),
  OLD_OAK = paint(0x46291a),
  PINE = paint(0xa87443),
  MORTAR = paint(0x54453f);
const pick = <T>(a: readonly T[], r: () => number): T => a[Math.floor(r() * a.length)]!;

export interface RoomParts {
  group: Group;
  lanterns: Lantern[];
  /** The good plates, on the dresser. */
  plates: Mesh[];
  /** Hung over the fire. */
  kettle: Mesh;
  /** The clock's, hours then minutes. Turn them about z. */
  hands: [Mesh, Mesh];
}

/** `breath` is taken between one wall and the next, so the page can answer while it is built. */
export async function buildRoom(
  maxAnisotropy: number,
  breath: () => Promise<void>,
  software = false
): Promise<RoomParts> {
  const r = rng(1807);
  const group = new Group();
  const stone = new Mesher(RIM),
    floor = new Mesher(),
    hearth = new Mesher(RIM),
    roof = new Mesher(),
    wood = new Mesher(),
    soft = new Mesher(),
    green = new Mesher(),
    metal = new Mesher(),
    glaze = new Mesher();
  const blocks: Block[] = [];
  const block = (m: Matrix4, hx: number, hy: number, hz: number): void => {
    blocks.push({ m, hx, hy, hz });
  };

  /* ---------- walls ---------- */
  const mossy = (base: Color, damp: number): ((w: Vector3, n: Vector3) => Color) => {
    const known = new Map<Vector3, [green: number, light: number]>(),
      out = new Color();
    return (w, n) => {
      let k = known.get(w);
      if (!k) {
        k = [
          smooth(0.56, 0.74, fbm(w.x * 0.9, w.y * 0.9, w.z * 0.9)) * damp * 0.75,
          0.92 + 0.16 * noise(w.x * 3, w.y * 3, w.z * 3),
        ];
        known.set(w, k);
      }
      return out
        .copy(base)
        .lerp(MOSS, k[0] * clamp(0.35 + n.y))
        .multiplyScalar(k[1]);
    };
  };
  const lay = (w: Wall, doorsAt: number[], opening: boolean, seed: number): void => {
    const q = rng(seed),
      M = wallMatrix(w);
    /** Nobody sees the backs of the stones, and the mortar stops the sun. */
    const inward = (n: Vector3): boolean => n.x * w.nx + n.z * w.nz > -0.7;
    const skip = (v: number, v2: number): [number, number][] => {
      const out: [number, number][] = [];
      for (const u of doorsAt) {
        const R = DOOR.half + 0.32;
        const half =
          v < DOOR.spring ? R : v < DOOR.spring + R ? Math.sqrt(R * R - (v - DOOR.spring) ** 2) : 0;
        if (half > 0.05) out.push([u - half, u + half]);
      }
      if (opening) {
        const c = w.len / 2;
        if (v2 > OPENING.sill + 0.05) out.push([c - OPENING.half, c + OPENING.half]);
        else if (v < HEARTH.mouthTop) out.push([c - HEARTH.mouth - 0.1, c + HEARTH.mouth + 0.1]);
      }
      return out.sort((a, b) => a[0] - b[0]);
    };
    const topAt = (u: number): number => roofY(w.ax + w.dx * u) + 0.12;
    let v = -0.05;
    while (v < 6.4) {
      let h = lerp(0.25, 0.46, q());
      if (opening && v < OPENING.sill && v + h > OPENING.sill - 0.16) h = OPENING.sill - v;
      const gaps = skip(v + 0.02, v + h);
      let u = -0.2 - q() * 0.3;
      while (u < w.len + 0.1) {
        let len = lerp(0.36, 0.86, q()) * (h > 0.36 ? 1.1 : 0.85);
        const inGap = gaps.find((g) => u >= g[0] - 0.12 && u < g[1]);
        if (inGap) {
          u = inGap[1];
          continue;
        }
        const next = gaps.find((g) => g[0] > u && g[0] < u + len + 0.16);
        if (next) len = next[0] - u;
        const mid = u + len / 2;
        if (v < topAt(mid)) {
          const g = chunk(len - 0.035, h - 0.035, 0.42, 0.075, 0.055, q() * 90);
          const base = vary(pick(STONE, q), q, 0.13);
          stone.add(
            g,
            M.clone().multiply(
              at(mid, v + h / 2, -0.17 + q() * 0.07, (q() - 0.5) * 0.05, 0, (q() - 0.5) * 0.035)
            ),
            mossy(base, opening || v > 2.4 ? 1 : 0.5),
            { keep: inward }
          );
        }
        u += len;
      }
      v += h;
    }
    // Mortar, which is also what stops the sun coming through the cracks.
    const s = 0.16;
    for (let a = -0.3; a < w.len + 0.3; a += s) {
      for (let b = 0; b < topAt(a) + 0.1; b += s) {
        const cu = a + s / 2,
          cv = b + s / 2;
        let hole = false;
        for (const u of doorsAt) {
          const R = DOOR.half + 0.12;
          if (
            Math.abs(cu - u) < R &&
            (cv < DOOR.spring || Math.hypot(cu - u, cv - DOOR.spring) < R)
          )
            hole = true;
        }
        if (opening) {
          const c = Math.abs(cu - w.len / 2);
          if (
            (c < OPENING.half - 0.05 && cv > OPENING.sill - 0.1) ||
            (c < HEARTH.mouth + 0.05 && cv < HEARTH.mouthTop + 0.05)
          )
            hole = true;
        }
        if (hole) continue;
        const m = (x: number, y: number): Vector3 => V(x, y, -0.13).applyMatrix4(M);
        stone.quad(m(a, b), m(a + s, b), m(a + s, b + s), m(a, b + s), MORTAR);
      }
    }
    // Dressed stones round each door.
    for (const u of doorsAt) {
      const R = DOOR.half + 0.17;
      for (const side of [-1, 1]) {
        let y = 0;
        for (let i = 0; y < DOOR.spring - 0.05; i++) {
          const h = Math.min(DOOR.spring - y, lerp(0.34, 0.5, q())),
            wide = i % 2 ? 0.36 : 0.44;
          stone.add(
            chunk(wide, h - 0.03, 0.62, 0.06, 0.035, q() * 90),
            M.clone().multiply(at(u + side * (DOOR.half - 0.02 + wide / 2), y + h / 2, -0.12)),
            vary(ARCH, q, 0.1)
          );
          y += h;
        }
      }
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * ((i + 0.5) / n),
          key = i === (n - 1) / 2;
        stone.add(
          chunk(
            (Math.PI * R) / n - 0.025,
            key ? 0.46 : 0.37,
            key ? 0.72 : 0.62,
            0.06,
            0.035,
            q() * 90
          ),
          M.clone().multiply(
            at(
              u + Math.cos(a) * (R + (key ? 0.04 : 0)),
              DOOR.spring + Math.sin(a) * (R + (key ? 0.04 : 0)),
              -0.12,
              0,
              0,
              a - Math.PI / 2
            )
          ),
          vary(ARCH, q, 0.1)
        );
      }
      // And what they are bedded in, so that nothing shows between them.
      const back = DOOR.half + 0.1,
        line: [number, number][] = [[-back, 0]];
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI * (1 - i / 14);
        line.push([Math.cos(a) * back, DOOR.spring + Math.sin(a) * back]);
      }
      line.push([back, 0]);
      for (let i = 1; i < line.length; i++) {
        const p = (k: number, n: number): Vector3 =>
          V(u + line[k]![0], line[k]![1], n).applyMatrix4(M);
        stone.quad(p(i - 1, -0.42), p(i, -0.42), p(i, -0.1), p(i - 1, -0.1), MORTAR);
      }
      // Two worn steps.
      stone.add(
        chunk(2.0, 0.09, 0.42, 0.04, 0.03, q() * 90, 5, 2, 2),
        M.clone().multiply(at(u, 0.02, 0.12)),
        vary(ARCH, q, 0.08)
      );
    }
    const mid = w.len / 2;
    if (opening) {
      for (const sgn of [-1, 1])
        block(M.clone().multiply(at(mid + sgn * (OPENING.half + 0.3), 3, -0.35)), 0.28, 3, 0.3);
      block(M.clone().multiply(at(mid, OPENING.sill / 2, -0.35)), mid, OPENING.sill / 2, 0.3);
    } else {
      block(M.clone().multiply(at(mid, 3, -0.4)), mid + 0.2, 3, 0.3);
    }
  };
  const onWall = (w: Wall): number[] => DOORS.filter((d) => d.wall === w).map((d) => d.u);
  lay(WALLS.farLeft, [], false, 11);
  lay(
    WALLS.left,
    onWall(WALLS.left).map((u) => u),
    false,
    23
  );
  await breath();
  lay(WALLS.back, [], true, 31);
  await breath();
  lay(WALLS.right, onWall(WALLS.right), false, 47);
  lay(WALLS.farRight, [], false, 59);

  await breath();

  // Piers either side of the opening, and coping along the sill.
  for (const s of [-1, 1]) {
    let y = OPENING.sill - 0.1;
    for (let i = 0; y < 5.6; i++) {
      const h = lerp(0.34, 0.52, r()),
        w = i % 2 ? 0.5 : 0.62;
      stone.add(
        chunk(w, h - 0.03, 0.78, 0.09, 0.07, r() * 90),
        at(
          s * (OPENING.half - 0.04 + w / 2 - 0.12),
          y + h / 2,
          BACK_Z - 0.06,
          0,
          0,
          (r() - 0.5) * 0.04
        ),
        mossy(vary(pick(STONE, r), r, 0.12), 1.1)
      );
      y += h;
    }
  }
  for (let x = -OPENING.half; x < OPENING.half;) {
    const w = lerp(0.32, 0.6, r());
    if (Math.abs(x + w / 2) > HEARTH.half - 0.1) {
      stone.add(
        chunk(w - 0.03, 0.2, 0.7, 0.08, 0.07, r() * 90),
        at(x + w / 2, OPENING.sill + 0.04 + r() * 0.05, BACK_Z - 0.08, (r() - 0.5) * 0.1),
        mossy(vary(pick(STONE, r), r, 0.12), 1.6)
      );
    }
    x += w;
  }

  /* ---------- hearth ---------- */
  // Subtle peat-smoke patina near the firebox mouth stops the stonework clipping under firelight.
  const smoked =
    (base: Color) =>
    (p: Vector3): Color => {
      const near = Math.hypot(p.x * 0.85, p.y - 0.62, (p.z + 3.25) * 1.15);
      return base
        .clone()
        .lerp(paint(0x3a261e), smooth(1.45, 0.52, near) * 0.42)
        .multiplyScalar(0.88);
    };
  for (const s of [-1, 1]) {
    let y = 0;
    for (let i = 0; y < 1.24; i++) {
      const h = Math.min(1.26 - y, lerp(0.26, 0.38, r()));
      const split = i % 2 ? 0.46 : 0.3,
        whole = 0.76;
      hearth.add(
        chunk(split - 0.03, h - 0.03, 1.1, 0.06, 0.05, r() * 90),
        at(s * (HEARTH.mouth + split / 2), y + h / 2, -3.5),
        smoked(vary(pick(STONE, r), r, 0.12))
      );
      hearth.add(
        chunk(whole - split - 0.03, h - 0.03, 1.06, 0.06, 0.05, r() * 90),
        at(s * (HEARTH.mouth + split + (whole - split) / 2), y + h / 2, -3.5),
        smoked(vary(pick(STONE, r), r, 0.12))
      );
      y += h;
    }
  }
  // Flat arch over the fire.
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) / 3;
    hearth.add(
      chunk(0.27, 0.34, 1.04, 0.05, 0.03, r() * 90),
      at(a * 0.79, 1.11 - a * a * 0.07, -3.5, 0, 0, -a * 0.2),
      smoked(vary(ARCH, r, 0.1))
    );
  }
  // Firebox, sooty.
  const soot = (p: Vector3): Color => paint(0x3c2a24).lerp(paint(0x120d0e), clamp(p.y * 0.9));
  const fb = (a: Vector3, b: Vector3, c: Vector3, d: Vector3): void => {
    hearth.quad(a, b, c, d, soot);
  };
  const m = HEARTH.mouth,
    bz = -4.45;
  fb(V(-m, 0, bz), V(m, 0, bz), V(m, 1.3, bz), V(-m, 1.3, bz));
  fb(V(-m, 0, -3), V(-m, 0, bz), V(-m, 1.3, bz), V(-m, 1.3, -3));
  fb(V(m, 0, bz), V(m, 0, -3), V(m, 1.3, -3), V(m, 1.3, bz));
  fb(V(-m, 1.28, bz), V(m, 1.28, bz), V(m, 1.28, -3), V(-m, 1.28, -3));
  hearth.add(
    chunk(2.0, 0.07, 0.62, 0.03, 0.03, 3, 6, 1, 2),
    at(0, 0.02, -2.86),
    smoked(vary(paint(0x7c6d64), r, 0.06))
  );
  // Mantel: one great oak beam.
  wood.add(chunk(3.9, 0.22, 1.06, 0.05, 0.06, 5, 14, 2, 4), at(0, 1.4, -3.5), grainy(OAK, 0));
  // Brass bosses between the carved diamonds on the front of the beam.
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.205;
    metal.add(
      new OctahedronGeometry(i % 2 ? 0.036 : 0.071),
      at(x, 1.4, -2.963),
      paint(i % 2 ? 0x9e623a : 0xe7ad58)
    );
  }
  block(at(0, 0.65, -3.5), 1.62, 0.65, 0.5);

  /* ---------- floor ---------- */
  flagstones(floor, r);

  group.add(buildRoof(roof, green, r));
  // A wheel of brass petals where the two braces meet the ridge post.
  const zBoss = BACK_Z + 0.55;
  for (const s of [-1, 1])
    roof.add(
      chunk(2.66, 0.15, 0.13, 0.02, 0.03, 4, 6, 1, 1),
      at(s * 1.2, 5.39, zBoss - 0.18, 0, 0, s * 0.43),
      grainy(OAK, 0)
    );
  roof.add(
    chunk(0.22, 1.98, 0.2, 0.02, 0.03, 2, 1, 6, 1),
    at(0, 5.8, zBoss - 0.16),
    grainy(OAK, 1)
  );
  wood.add(
    new CylinderGeometry(0.46, 0.48, 0.13, 16),
    at(0, 4.99, zBoss, Math.PI / 2),
    paint(0x642331)
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    metal.add(
      new OctahedronGeometry(0.105).scale(0.68, 1.55, 0.42),
      at(-Math.sin(a) * 0.28, 4.99 + Math.cos(a) * 0.28, zBoss + 0.07, 0, 0, a),
      paint(i % 2 ? 0xc67b2e : 0xffd982)
    );
  }
  metal.add(new OctahedronGeometry(0.13), at(0, 4.99, zBoss + 0.08), paint(0xffda85));
  // Leaded fanlight behind the king post. Each ray ends on the sloping
  // timber, leaving the full view of the loch below the tie beam.
  const glass = new Mesher();
  const pane = (a: number, reach: number): Vector3 => {
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const r = reach * Math.min(1.92 / (dy + 0.44 * Math.abs(dx)), OPENING.half / Math.abs(dx));
    return new Vector3(r * dx, 4.77 + r * dy, BACK_Z + 0.14);
  };
  // Highland cathedral-glass tones: amber, dawn rose, heather amethyst and loch teal.
  const rays = [0x2c6372, 0x3b8085, 0x769f92, 0xe8a54c, 0xd46750, 0x9c4568, 0x4b477e];
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 24,
      b = ((i + 1) * Math.PI) / 24;
    const j = Math.min(i, 23 - i);
    glass.tri(pane(a, 0), pane(a, 1), pane(b, 1), paint(0x231420));
    for (const [lo, hi, c] of [
      [0.035, 0.46, 0xeea33e],
      [0.49, 0.8, rays[j % 7]!],
      [0.83, 0.99, rays[(j + 3) % 7]!],
    ] as const) {
      const q = (angle: number, r: number) => pane(angle, r).add(new Vector3(0, 0, 0.007));
      glass.quad(q(a + 0.007, lo), q(a + 0.007, hi), q(b - 0.007, hi), q(b - 0.007, lo), paint(c));
    }
  }
  group.add(
    new Mesh(
      glass.build([], false),
      new ShaderMaterial({
        uniforms: { dark, t: time, grit },
        side: DoubleSide,
        vertexShader: /* glsl */ `attribute vec3 color; varying vec3 vCol, vPos;
          void main() { vCol = color; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `uniform float dark, t; varying vec3 vCol, vPos; ${NOISE}
          void main() {
            float lead = step(dot(vCol, vec3(1.)), .08);
            float radial = length((vPos.xy - vec2(0., 4.77)) * vec2(.42, .62));
            // Frosted antique glass texture and warm sunrise glow behind the centre boss.
            float mottle = .82 + .34 * vnoise(vec3(vPos.xy * 5.5, 2.));
            float dawnBack = mix(1.48, .66, smoothstep(.05, 1.05, radial));
            vec3 dayCol = vCol * mottle * dawnBack + vec3(.32, .14, .03) * exp(-radial * 2.6);
            // At night, dim into jewel-toned moonlit glass catching aurora and hearth firelight.
            float shimmer = .5 + .5 * vnoise(vec3(vPos.x * .6 + t * .04, vPos.y * .4, 3.));
            vec3 aurora = mix(vec3(.07, .34, .22), vec3(.26, .12, .42), shimmer);
            vec3 nightCol = vCol * mottle * (.16 + .12 * (1. - smoothstep(.1, 1.1, radial)))
              + vCol * aurora * .55
              + vec3(.14, .055, .018) * smoothstep(1.2, .15, radial);
            vec3 c = mix(mix(dayCol, nightCol, dark), vCol * mix(.9, .35, dark), lead);
            gl_FragColor = vec4(c, 1.);
          }`,
      })
    )
  );
  hangings({ soft, green, metal, glaze });

  /* ---------- furniture ---------- */
  await breath();
  furnish({ wood, soft, green, metal, glaze, r, block });

  const walls = blocks.slice(0, -1); // All but the hearth, which is a solid as well.
  for (const s of SOLIDS) {
    if (s.kind === 'round') block(at(s.x, 0.4, s.z), s.r * 0.75, 0.4, s.r * 0.75);
    else block(at(s.x, 0.4, s.z, s.yaw), s.hx * 0.95, 0.4, s.hz * 0.95);
  }

  /** What throws a shadow: from the sun and the fire, from the sun alone, or from neither. */
  type Throws = 'both' | 'sun' | 'none';
  const put = (
    mesher: Mesher,
    mat: MeshStandardMaterial,
    throws: Throws,
    corners: readonly Block[] = blocks
  ): void => {
    const o = new Mesh(mesher.build(corners), mat);
    // What stands in front of the walls is drawn first, so nobody works out the stones behind it.
    o.renderOrder = 1;
    o.castShadow = throws !== 'none';
    o.receiveShadow = true;
    if (throws === 'sun') {
      // The fire looks six ways, and from it the walls and roof have nothing behind them.
      o.onBeforeShadow = (_gl, _o, _c, from) => {
        if (from instanceof PerspectiveCamera) o.geometry.setDrawRange(0, 0);
      };
      o.onAfterShadow = () => {
        o.geometry.setDrawRange(0, Infinity);
      };
    }
    group.add(o);
  };
  const stoneMat = matter({ kind: 'stone', grain: 0.62, software });
  stoneMat.side = DoubleSide;
  const oak = matter({ kind: 'wood', grain: 0.62, rough: 0.74, software });
  // Not `blocks`: what stands on the floor darkens it pixel by pixel, not corner by corner.
  put(
    floor,
    matter({ kind: 'stone', grain: 0.6, relief: 0.7, house: HOUSE, software }),
    'none',
    walls
  );
  await breath();
  put(stone, stoneMat, 'sun');
  await breath();
  put(hearth, matter({ kind: 'stone', grain: 0.62, relief: 0.35, software }), 'both');
  put(roof, oak, 'sun');
  await breath();
  put(wood, oak, 'both');
  const cloth = matter({ grain: 0.3, scale: 16, rough: 1 });
  put(soft, cloth, 'both');
  put(green, cloth, 'sun');
  put(metal, matter({ grain: 0.25, scale: 12, rough: 0.42, metal: 0.75 }), 'both');
  const glazed = matter({ grain: 0.12, scale: 6, rough: 0.28 });
  put(glaze, glazed, 'both');
  const plates = crockery(glazed);
  group.add(...plates);

  group.add(rug(maxAnisotropy), plaid(maxAnisotropy));
  return { group, lanterns: lanterns(group), plates, kettle: kettle(group), hands: hands(group) };
}
/** Stones are worn: only their sharpest edges are left. As a cosine. */
const RIM = 0.45;
const MOSS = paint(0x6d7a34),
  ARCH = paint(0xa39182);

/* ------------------------------------------------------------------ */

function flagstones(out: Mesher, r: () => number): void {
  // Voronoi cells on a loose grid, each cut into its own slab with a worn edge.
  const sites: Vector2[] = [];
  const step = 1.02;
  for (let i = -10; i <= 10; i++)
    for (let j = -5; j <= 8; j++) {
      sites.push(
        new Vector2(
          (i + (j & 1) * 0.5 + (r() - 0.5) * 0.85) * step,
          (j + (r() - 0.5) * 0.85) * step * 0.86
        )
      );
    }
  const tones = [0x9c7f6b, 0x8b7468, 0xaa8a6d, 0x7d6c69, 0xa07a5e, 0x927e74].map(paint);
  for (const s of sites) {
    let poly = [
      new Vector2(s.x - 2, s.y - 2),
      new Vector2(s.x + 2, s.y - 2),
      new Vector2(s.x + 2, s.y + 2),
      new Vector2(s.x - 2, s.y + 2),
    ];
    for (const o of sites) {
      if (o === s || o.distanceToSquared(s) > 9) continue;
      const n = new Vector2().subVectors(o, s),
        mid = new Vector2().addVectors(o, s).multiplyScalar(0.5);
      const side = (p: Vector2): number => (p.x - mid.x) * n.x + (p.y - mid.y) * n.y;
      const next: Vector2[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!,
          b = poly[(i + 1) % poly.length]!,
          da = side(a),
          db = side(b);
        if (da <= 0) next.push(a);
        if (da * db < 0) next.push(a.clone().lerp(b, da / (da - db)));
      }
      poly = next;
    }
    const inset = (d: number): Vector2[] =>
      poly.map((p) => {
        const v = new Vector2().subVectors(p, s),
          l = v.length();
        return s.clone().addScaledVector(v, Math.max(0.1, (l - d) / l));
      });
    const y = -0.012 + (r() - 0.5) * 0.03,
      outer = inset(0.03),
      edge = inset(0.085);
    const tx = (r() - 0.5) * 0.02,
      tz = (r() - 0.5) * 0.02;
    const base = vary(pick(tones, r), r, 0.14);
    const up = (p: Vector2, h: number): Vector3 =>
      V(p.x, h + (p.x - s.x) * tx + (p.y - s.y) * tz, p.y);
    const c = up(s, y + 0.004);
    const worn = (p: Vector3): Color =>
      base.clone().multiplyScalar(0.86 + 0.3 * fbm(p.x * 1.4, p.z * 1.4, 3));
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      out.tri(c, up(edge[j]!, y), up(edge[i]!, y), worn);
      out.quad(
        up(edge[i]!, y),
        up(edge[j]!, y),
        up(outer[j]!, y - 0.035),
        up(outer[i]!, y - 0.035),
        base.clone().multiplyScalar(0.8)
      );
    }
  }
  out.quad(
    V(-11, -0.055, 8),
    V(11, -0.055, 8),
    V(11, -0.055, -5),
    V(-11, -0.055, -5),
    paint(0x2c2220)
  );
}

interface Shop {
  wood: Mesher;
  soft: Mesher;
  green: Mesher;
  metal: Mesher;
  glaze: Mesher;
  r: () => number;
  block: (m: Matrix4, hx: number, hy: number, hz: number) => void;
}

function furnish({ wood, soft, green, metal, glaze, r }: Shop): void {
  const plank = (
    w: number,
    h: number,
    d: number,
    m: Matrix4,
    c: Color,
    axis: 0 | 1 | 2,
    seed = r() * 50
  ): void => {
    wood.add(
      chunk(
        w,
        h,
        d,
        0.018,
        0.018,
        seed,
        axis === 0 ? 6 : 1,
        axis === 1 ? 5 : 1,
        axis === 2 ? 5 : 1
      ),
      m,
      grainy(vary(c, r, 0.12), axis)
    );
  };
  const log = (m: Matrix4, radius: number, len: number): void => {
    const g = new CylinderGeometry(radius, radius * 0.94, len, 9, 1);
    const bark = vary(paint(0x5a3b28), r, 0.2),
      cut = vary(paint(0xd29a5c), r, 0.12);
    const along = new Vector3().setFromMatrixColumn(m, 1).normalize();
    wood.add(g, m, (_, n) => (Math.abs(n.dot(along)) > 0.9 ? cut : bark));
  };
  const turn = (
    profile: [number, number][],
    m: Matrix4,
    c: Color | ((p: Vector3) => Color),
    into: Mesher,
    seg = 14
  ): void => {
    into.add(
      new LatheGeometry(
        profile.map(([x, y]) => new Vector2(x, y)),
        seg
      ),
      m,
      c
    );
  };

  // Log store.
  {
    const x = -2.5,
      z = -3.44;
    for (const dx of [-0.5, 0.5]) plank(0.07, 1.02, 0.66, at(x + dx, 0.51, z), OAK, 1);
    for (const y of [0.06, 0.54, 1.03]) plank(1.1, 0.06, 0.7, at(x, y, z), OAK, 0);
    plank(1.02, 1.0, 0.04, at(x, 0.52, z - 0.32), OLD_OAK, 1);
    for (const y0 of [0.09, 0.57])
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 5 - (row % 2); i++) {
          const rad = lerp(0.068, 0.088, r());
          log(
            at(
              x - 0.38 + (row % 2) * 0.09 + i * 0.185,
              y0 + 0.085 + row * 0.14,
              z + 0.04 + r() * 0.07,
              0,
              Math.PI / 2,
              0
            ).multiply(at(0, 0, 0, r() * 6)),
            rad,
            0.6
          );
        }
    // Heather in a stoneware jug.
    turn(
      [
        [0.001, 0],
        [0.11, 0],
        [0.17, 0.09],
        [0.18, 0.2],
        [0.12, 0.3],
        [0.1, 0.34],
        [0.125, 0.38],
      ],
      at(x - 0.18, 1.06, z + 0.04),
      vary(paint(0x9a8a62), r),
      glaze
    );
    heather(green, x - 0.18, 1.4, z + 0.04, r, 60);
    turn(
      [
        [0.001, 0],
        [0.075, 0],
        [0.085, 0.12],
        [0.08, 0.17],
      ],
      at(x + 0.26, 1.06, z + 0.1),
      paint(0x6e7f8c),
      glaze
    );
  }
  // Peat basket, tucked beside the hearth.
  {
    const x = -1.86,
      z = -2.72;
    for (let i = 0; i < 7; i++) {
      const y = 0.035 + i * 0.062,
        rad = 0.245 + i * 0.012 + Math.sin(i * 0.5) * 0.01;
      soft.add(new TorusGeometry(rad, 0.036, 5, 18), at(x, y, z, 0, Math.PI / 2), (p) =>
        paint(0xb98a4e).multiplyScalar(
          0.65 + 0.6 * (0.5 + 0.5 * Math.sin(Math.atan2(p.z - z, p.x - x) * 18 + i * Math.PI))
        )
      );
    }
    for (let i = 0; i < 9; i++)
      soft.add(
        chunk(0.2, 0.11, 0.13, 0.025, 0.05, i * 9),
        at(
          x + (r() - 0.5) * 0.27,
          0.43 + r() * 0.11,
          z + (r() - 0.5) * 0.27,
          r() * 6,
          r() * 0.7,
          r() * 0.7
        ),
        vary(paint(0x43302a), r, 0.25)
      );
  }
  // On the mantel: two mugs, a clock, a candle stub.
  for (const [x, c] of [
    [-0.85, 0x7b5a45],
    [-0.58, 0x5e7480],
  ] as const) {
    turn(
      [
        [0.001, 0],
        [0.08, 0],
        [0.088, 0.09],
        [0.082, 0.17],
        [0.068, 0.165],
        [0.066, 0.02],
      ],
      at(x, 1.51, -3.24),
      vary(paint(c), r),
      glaze,
      12
    );
    glaze.add(new TorusGeometry(0.048, 0.013, 5, 10), at(x + 0.095, 1.6, -3.24), paint(c), {
      round: true,
    });
  }
  wood.add(chunk(0.34, 0.36, 0.17, 0.05, 0.01, 2), at(0.86, 1.69, -3.3, -0.12), grainy(OAK, 0));
  glaze.add(
    new CylinderGeometry(0.12, 0.12, 0.02, 20),
    CLOCK.clone().multiply(at(0, 0, -0.01, 0, Math.PI / 2)),
    paint(0xf1e4c4)
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    metal.add(
      chunk(0.007, i % 3 ? 0.013 : 0.024, 0.004, 0.001, 0, 0, 1, 1, 1),
      CLOCK.clone().multiply(at(Math.sin(a) * 0.098, Math.cos(a) * 0.098, 0.001, 0, 0, -a)),
      paint(0x20181a)
    );
  }
  // Kettle on a crane over the fire.
  metal.add(chunk(0.03, 0.03, 0.56, 0.008, 0), at(-0.62, 0.98, -3.5, 0.9), paint(0x2b2524));

  // Dresser.
  {
    const s = SOLIDS.find((q) => q.kind === 'box' && q.x === 6.05)!;
    const M = at(s.x, 0, s.z, s.kind === 'box' ? s.yaw : 0);
    const on = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): Matrix4 =>
      M.clone().multiply(at(x, y, z, ry, rx, rz));
    plank(1.92, 0.07, 0.62, on(0, 0.92, 0), PINE, 0);
    plank(1.84, 0.84, 0.5, on(0, 0.47, -0.02), PINE, 1);
    for (const x of [-0.47, 0.47]) {
      plank(0.8, 0.22, 0.05, on(x, 0.76, 0.26), PINE, 0);
      plank(0.8, 0.5, 0.05, on(x, 0.35, 0.26), PINE, 1);
      metal.add(new SphereGeometry(0.032, 8, 6), on(x, 0.76, 0.31), paint(0xb98a3a), {
        round: true,
      });
      metal.add(
        new SphereGeometry(0.028, 8, 6),
        on(x - Math.sign(x) * 0.32, 0.38, 0.31),
        paint(0xb98a3a)
      );
    }
    for (const x of [-0.9, 0.9]) plank(0.06, 1.2, 0.26, on(x, 1.54, -0.15), PINE, 1);
    for (const y of [1.36, 1.78, 2.14]) plank(1.86, 0.05, 0.28, on(0, y, -0.15), PINE, 0);
    plank(1.8, 1.2, 0.03, on(0, 1.54, -0.27), OAK, 1);
    // The joiner's best work. Stepped cornice, plate stops and two sunbursts
    // cut from lighter wood. Keep the stops below the painted part of each plate.
    const honey = paint(0xdb994f),
      brass = paint(0xefbc62);
    wood.add(chunk(2, 0.09, 0.38, 0.02, 0), on(0, 2.2, -0.15), grainy(OAK, 0));
    wood.add(chunk(1.94, 0.035, 0.36, 0.01, 0), on(0, 2.15, -0.15), honey);
    for (const y of [1.41, 1.83])
      wood.add(new BoxGeometry(1.8, 0.05, 0.045), on(0, y, -0.116), grainy(OAK, 0));
    for (const x of [-0.47, 0.47]) {
      wood.add(chunk(0.65, 0.41, 0.04, 0.014, 0), on(x, 0.35, 0.293), grainy(OAK, 1));
      wood.add(chunk(0.59, 0.35, 0.035, 0.012, 0), on(x, 0.35, 0.312), grainy(PINE, 1));
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const petal = on(x, 0.35, 0.33, 0, 0, a)
          .multiply(at(0, 0.088, 0))
          .scale(new Vector3(0.034, 0.073, 0.018));
        wood.add(new OctahedronGeometry(), petal, honey);
      }
      metal.add(new SphereGeometry(0.04, 8, 5), on(x, 0.35, 0.33), brass);
      metal.add(new TorusGeometry(0.052, 0.012, 5, 12), on(x, 0.715, 0.329), brass);
      for (const side of [-1, 1]) {
        wood.add(new BoxGeometry(0.2, 0.022, 0.018), on(x + side * 0.21, 0.76, 0.289), honey);
        metal.add(
          new BoxGeometry(0.043, 0.043, 0.02),
          on(x + side * 0.31, 0.76, 0.294, 0, 0, Math.PI / 4),
          brass
        );
      }
    }
    // Books that have been read, and a loaf nobody will admit to.
    let x = -0.82;
    for (const c of [0x7a2f2a, 0x2f4a3b, 0xb0813c, 0x3a3f66, 0x6d3b52, 0x8a5a33]) {
      const w = lerp(0.05, 0.09, r()),
        h = lerp(0.23, 0.3, r());
      soft.add(
        chunk(w, h, 0.2, 0.012, 0, 0, 1, 1, 1),
        on(x, 0.96 + h / 2, -0.12, 0, 0, x > -0.55 ? -0.1 : 0),
        paint(c)
      );
      x += w + 0.012;
    }
    soft.add(
      new IcosahedronGeometry(0.16, 1),
      on(0.6, 1.05, 0.05).multiply(new Matrix4().makeScale(1.4, 0.72, 0.9)),
      (p) => paint(0xc78338).lerp(paint(0x7a4218), noise(p.x * 14, p.y * 14, p.z * 14))
    );
    // A plate of shortbread.
    turn(
      [
        [0.001, 0],
        [0.13, 0.0],
        [0.19, 0.03],
      ],
      on(-0.12, 0.955, 0.2),
      paint(0xf2ead8),
      glaze
    );
    for (let i = 0; i < 4; i++)
      soft.add(
        chunk(0.17, 0.035, 0.055, 0.008, 0),
        on(-0.14 + i * 0.012, 0.99 + i * 0.033, 0.2 + (i % 2 ? 0.02 : -0.02), i * 0.8),
        paint(0xe2b56c)
      );
  }
  // Kist with cushions.
  {
    const M = at(7.35, 0, 1.75, 0.14);
    const on = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): Matrix4 =>
      M.clone().multiply(at(x, y, z, ry, rx, rz));
    plank(0.8, 0.44, 1.84, on(0, 0.28, 0), OAK, 2);
    plank(0.9, 0.08, 1.94, on(0, 0.54, 0), PINE, 2);
    for (const z of [-0.6, 0.6])
      metal.add(chunk(0.92, 0.1, 0.07, 0.01, 0), on(-0.01, 0.53, z), paint(0x3a3230));
    for (const [z, c, d] of [
      [-0.45, 0x5b2f63, 0x9b7a3f],
      [0.35, 0x2f5540, 0x8b2f3a],
    ] as const) {
      const C = on(0.12, 0.83, z, 0.1, 0, -0.5),
        inv = C.clone().invert(),
        q = new Vector3();
      const g = new SphereGeometry(0.34, 12, 9);
      g.scale(0.5, 1, 1);
      const p = g.attributes.position!;
      for (let i = 0; i < p.count; i++) {
        // pull the corners out: a ball becomes a cushion
        const y = p.getY(i),
          zz = p.getZ(i),
          k = 1 + (1.4 * Math.abs(y * zz)) / 0.116;
        p.setXYZ(i, p.getX(i), y * k * 0.86, zz * k * 0.86);
      }
      soft.add(g, C, (v) => {
        q.copy(v).applyMatrix4(inv);
        const s = Math.min(Math.abs(Math.sin(q.y * 14)), Math.abs(Math.sin(q.z * 14)));
        return paint(s < 0.28 ? d : c);
      });
    }
  }
  // Barrel.
  {
    const M = at(-7.35, 0, 0.55);
    turn(
      [
        [0.001, 0.02],
        [0.36, 0.02],
        [0.44, 0.3],
        [0.46, 0.5],
        [0.44, 0.7],
        [0.36, 0.98],
        [0.33, 0.98],
        [0.32, 0.93],
        [0.001, 0.93],
      ],
      M,
      (p) => {
        const a = Math.atan2(p.z - 0.55, p.x + 7.35);
        return OAK.clone().multiplyScalar(
          0.75 + 0.5 * noise(Math.floor(a * 3) * 7, 0.5, p.y * 0.7)
        );
      },
      wood,
      18
    );
    for (const y of [0.14, 0.34, 0.68, 0.87])
      metal.add(
        new CylinderGeometry(
          0.475 - Math.abs(y - 0.5) * 0.17,
          0.475 - Math.abs(y - 0.5) * 0.17,
          0.055,
          18,
          1,
          true
        ),
        at(-7.35, y, 0.55),
        paint(0x4a4240)
      );
  }
  // Creepie stool, with the bothy book on it.
  {
    const x = 2.3,
      z = -3.05;
    wood.add(new CylinderGeometry(0.31, 0.28, 0.07, 14), at(x, 0.46, z), grainy(PINE, 0));
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 0.4;
      plank(
        0.055,
        0.46,
        0.055,
        at(
          x + Math.cos(a) * 0.2,
          0.22,
          z + Math.sin(a) * 0.2,
          0,
          Math.sin(a) * 0.2,
          -Math.cos(a) * -0.2
        ),
        PINE,
        1
      );
    }
    // The bothy book, open, and propped up so that it can be seen from across the room.
    const page = BOOK.clone().multiply(at(0, 0.02, 0)),
      cream = paint(0xe2d2aa),
      ink = paint(0x4a3440);
    soft.add(chunk(0.7, 0.03, 0.46, 0.012, 0), BOOK, paint(0x6b1f24));
    for (const s of [-1, 1]) {
      const leaf = new BoxGeometry(0.31, 0.03, 0.41, 5, 1, 1),
        p = leaf.attributes.position!;
      // Open pages rise from the spine, and fall away again.
      for (let i = 0; i < p.count; i++) {
        const out = (p.getX(i) * s + 0.155) / 0.31;
        if (p.getY(i) > 0) p.setY(i, 0.012 + Math.sin(Math.min(1, out * 1.35) * Math.PI) * 0.028);
      }
      soft.add(leaf, page.clone().multiply(at(s * 0.16, 0.012, 0)), cream);
      for (let i = 0; i < 7; i++)
        soft.add(
          chunk(0.2 - ((i * 3 + (s > 0 ? 2 : 0)) % 5) * 0.018, 0.004, 0.012, 0.001, 0, 0, 1, 1, 1),
          page.clone().multiply(at(s * 0.165, 0.049, -0.14 + i * 0.046, 0, 0, s * -0.05)),
          ink
        );
    }
    soft.add(
      chunk(0.026, 0.006, 0.52, 0.002, 0),
      page.clone().multiply(at(0.02, 0.03, 0.04)),
      paint(0xc23b2e)
    );
    // What it leans on.
    plank(0.5, 0.05, 0.05, at(x, 0.52, z + 0.17), OAK, 0);
    plank(0.06, 0.3, 0.06, at(x, 0.62, z - 0.13), OAK, 1);
  }
  // Shelf high on the back-left pier wall: jars and a trailing fern.
  for (const [x, z, ry] of [
    [-3.72, -3.42, 0.567],
    [3.72, -3.42, -0.567],
  ] as const) {
    const M = at(x, 3.3, z, ry);
    wood.add(
      chunk(1.0, 0.07, 0.3, 0.015, 0.02, x, 6, 1, 2),
      M.clone().multiply(at(0, 0, 0.12)),
      grainy(OAK, 0)
    );
    fern(green, M.clone().multiply(at(-0.22, 0.2, 0.12)), r);
    turn(
      [
        [0.001, 0],
        [0.09, 0],
        [0.12, 0.1],
        [0.12, 0.17],
        [0.1, 0.19],
      ],
      M.clone().multiply(at(-0.22, 0.03, 0.12)),
      paint(0xa5603c),
      glaze
    );
    turn(
      [
        [0.001, 0],
        [0.07, 0],
        [0.075, 0.15],
        [0.05, 0.2],
        [0.055, 0.24],
      ],
      M.clone().multiply(at(0.2, 0.03, 0.12)),
      paint(x < 0 ? 0x5f7f86 : 0x8a6a92),
      glaze
    );
  }
  // Heather spilling over the sill, inside and out.
  for (const [x, n] of [
    [-2.35, 110],
    [-1.95, 50],
    [2.42, 90],
  ] as const)
    heather(green, x, OPENING.sill + 0.2, BACK_Z - 0.28, r, n);
}

export function heather(
  out: Mesher,
  x: number,
  y: number,
  z: number,
  r: () => number,
  n: number
): void {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28,
      lean = r() * 0.6,
      len = lerp(0.18, 0.42, r());
    const top = V(
        x + Math.cos(a) * lean * len * 1.3,
        y + len * (1 - lean * 0.45),
        z + Math.sin(a) * lean * len * 1.3
      ),
      foot = V(x + Math.cos(a) * 0.03, y - 0.05, z + Math.sin(a) * 0.03);
    const side = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.008);
    out.tri(foot.clone().sub(side), foot.clone().add(side), top, paint(0x4f5a2c));
    const bloom = vary(paint(r() < 0.75 ? 0xa14d9c : 0xd38ab8), r, 0.25);
    for (let k = 0; k < 5; k++) {
      const p = foot.clone().lerp(top, 0.5 + k * 0.125),
        s = 0.026 * (1.25 - k * 0.14);
      const o = V((r() - 0.5) * s, 0, (r() - 0.5) * s);
      out.add(OCTA, new Matrix4().makeScale(s, s * 1.5, s).setPosition(p.add(o)), bloom);
    }
  }
}
const OCTA = new OctahedronGeometry(1, 0);

function fern(out: Mesher, m: Matrix4, r: () => number): void {
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      reach = lerp(0.25, 0.5, r()),
      drop = lerp(0.1, 0.55, r()),
      c = vary(paint(0x64893f), r, 0.3);
    const p = (t: number): Vector3 =>
      V(
        Math.cos(a) * reach * t,
        0.18 * Math.sin(t * 2.2) - drop * t * t,
        Math.abs(Math.sin(a)) * reach * t
      );
    for (let k = 0; k < 9; k++) {
      const t = k / 9,
        q = p(t),
        q2 = p(t + 0.11),
        side = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.07 * Math.sin((t + 0.08) * 2.9));
      const f = (v: Vector3): Vector3 => v.clone().applyMatrix4(m);
      out.tri(f(q), f(q.clone().add(side).lerp(q2, 0.4)), f(q2), c);
      out.tri(f(q2), f(q.clone().sub(side).lerp(q2, 0.4)), f(q), c);
      out.tri(f(q2), f(q.clone().add(side).lerp(q2, 0.4)), f(q), c);
    }
  }
}

/* ---------- cloth ---------- */

type Sett = [string, number][];
const DAWN: Sett = [
  ['#822439', 26],
  ['#6d2f73', 10],
  ['#3b1f4a', 6],
  ['#ffb74d', 5],
  ['#3b1f4a', 6],
  ['#6d2f73', 10],
  ['#2f4a34', 22],
  ['#e69c62', 5],
  ['#2f4a34', 22],
];

/** Weave a tartan: the same stripes both ways, crossed in a twill. */
export function tartan(sett: Sett, repeat: number, aniso: number): CanvasTexture {
  const line = [...sett, ...[...sett].reverse()].flatMap(([c, n]) =>
    Array.from({ length: n }, () => new Color(c).convertLinearToSRGB())
  );
  const n = line.length,
    cv = document.createElement('canvas');
  cv.width = cv.height = n * 2;
  const g = cv.getContext('2d', ONCE)!,
    img = g.createImageData(n * 2, n * 2);
  for (let y = 0; y < n * 2; y++)
    for (let x = 0; x < n * 2; x++) {
      const s = (x + y) % 4 < 2 ? line[x >> 1]! : line[y >> 1]!;
      const k = (0.86 + 0.2 * hash2(x, y)) * 255,
        i = (y * n * 2 + x) * 4;
      img.data[i] = s.r * k;
      img.data[i + 1] = s.g * k;
      img.data[i + 2] = s.b * k;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = aniso;
  t.repeat.setScalar(repeat);
  return t;
}
const hash2 = (x: number, y: number): number => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

function rug(aniso: number): Group {
  const g = new Group(),
    w = 5.0,
    d = 2.15;
  const geo = new PlaneGeometry(w, d, 40, 16);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position!,
    uv = geo.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const curl = smooth(0.42, 0.5, Math.abs(x) / w) * smooth(0.3, 0.5, z / d) * 0.05;
    p.setXYZ(
      i,
      x + (noise(z * 2, 3) - 0.5) * 0.06,
      0.03 + fbm(x * 0.9, z * 1.3, 4) * 0.03 + curl,
      z + (noise(x * 1.3, 8) - 0.5) * 0.07
    );
    uv.setXY(i, x * 0.62, z * 0.62);
  }
  geo.computeVertexNormals();
  // Rows of stepped lozenges follow the folds on the long edges.
  const thread = new Color(2.1, 1.38, 0.7);
  const dye = new Color(0.68, 0.35, 0.35);
  const stitch = [];
  for (let i = 0; i < p.count; i++) {
    const a = Math.abs(p.getZ(i));
    const edge = Math.abs(a - 0.8) + Math.abs(((i % 41) % 4) - 2) * 0.1;
    const colour = a < 0.55 ? new Color() : edge < 0.08 || edge > 0.31 ? thread : dye;
    stitch.push(colour.r, colour.g, colour.b);
  }
  geo.setAttribute('color', new Float32BufferAttribute(stitch, 3));
  const top = new Mesh(
    geo,
    new MeshStandardMaterial({ map: tartan(DAWN, 1, aniso), vertexColors: true, roughness: 1 })
  );
  top.receiveShadow = true;
  top.material.onBeforeCompile = shaded;
  const r = rng(5),
    f = new Mesher();
  for (const s of [-1, 1])
    for (let i = 0; i < 62; i++) {
      const z = -d / 2 + (i + 0.5) * (d / 62),
        l = 0.16 + r() * 0.06,
        sk = (r() - 0.5) * 0.07;
      f.tri(
        V((s * w) / 2 - s * 0.02, 0.04, z - 0.013),
        V((s * w) / 2 - s * 0.02, 0.04, z + 0.013),
        V(s * (w / 2 + l), 0.014, z + sk),
        pick([paint(0xc78a35), paint(0x6d2f73), paint(0x59713e)], r)
      );
    }
  const fringe = new Mesh(
    f.build([], false),
    new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide })
  );
  fringe.receiveShadow = true;
  g.add(top, fringe);
  g.position.set(0, 0, -1.05);
  g.rotation.y = 0.018;
  return g;
}

function plaid(aniso: number): Mesh {
  // Hung on a peg beside the big opening.
  const geo = new PlaneGeometry(1.0, 1.75, 34, 30),
    p = geo.attributes.position!,
    uv = geo.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = 1 - uv.getY(i);
    const gather = lerp(0.3, 1, smooth(-0.1, 0.4, v) * (1 - 0.18 * v));
    const x = (u - 0.5) * 1.0 * gather,
      fold = Math.sin(u * 19 + v * 1.5) * 0.055 * (0.5 + v * 0.6);
    p.setXYZ(
      i,
      x + v * 0.03,
      -v * 1.7 - Math.abs(u - 0.5) * 0.25 * (1 - v) + Math.sin(u * 9) * 0.03 * v,
      0.1 + fold + 0.05 * (1 - v)
    );
    uv.setXY(i, u * 0.7, v * 1.5);
  }
  geo.computeVertexNormals();
  const m = new Mesh(
    geo,
    new MeshStandardMaterial({
      map: tartan(
        [
          ['#4a2a63', 24],
          ['#1f3157', 14],
          ['#4a2a63', 5],
          ['#d8c9a0', 2],
          ['#7a3b6b', 9],
          ['#1f3157', 18],
        ],
        1,
        aniso
      ),
      roughness: 1,
      side: DoubleSide,
    })
  );
  m.position.set(3.32, 2.98, BACK_Z + 0.26);
  m.rotation.y = -0.4;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** The bothy book, on the stool by the fire. */
export const BOOK = at(2.3, 0.72, -3.03, -0.16).multiply(at(0, 0, 0, 0, 0.95));
/** The middle of the clock's face, on the mantel. */
const CLOCK = at(0.848, 1.71, -3.2, -0.12);

/** Black iron, on a chain. It hangs from its own origin, so that it can swing. */
function kettle(group: Group): Mesh {
  const m = new Mesher(),
    iron = paint(0x352926),
    worn = paint(0x885838);
  for (let i = 0; i < 3; i++)
    m.add(
      new TorusGeometry(0.016, 0.005, 5, 9),
      at(0, -0.02 - i * 0.026, 0, i % 2 ? Math.PI / 2 : 0),
      worn
    );
  m.add(new TorusGeometry(0.115, 0.008, 6, 16, Math.PI), at(0, -0.205, 0), worn);
  m.add(
    new LatheGeometry(
      [
        [0.001, -0.4],
        [0.105, -0.4],
        [0.135, -0.37],
        [0.145, -0.31],
        [0.125, -0.25],
        [0.08, -0.215],
        [0.076, -0.205],
        [0.05, -0.19],
        [0.001, -0.185],
      ].map(([x, y]) => new Vector2(x, y)),
      20
    ),
    at(0, 0, 0),
    iron
  );
  m.add(new SphereGeometry(0.016, 8, 6), at(0, -0.175, 0), worn);
  m.add(
    new TubeGeometry(
      new CatmullRomCurve3([
        V(0.12, -0.33, 0),
        V(0.18, -0.31, 0),
        V(0.2, -0.25, 0),
        V(0.235, -0.215, 0),
      ]),
      8,
      0.021,
      8
    ),
    at(0, 0, 0),
    iron
  );
  const o = new Mesh(
    m.build([], false),
    matter({ rough: 0.42, metal: 0.55, grain: 0.3, scale: 22 })
  );
  o.castShadow = o.receiveShadow = true;
  o.position.set(-0.43, 0.965, -3.35);
  o.rotation.y = 0.35;
  group.add(o);
  return o;
}

function hands(group: Group): [Mesh, Mesh] {
  const black = new MeshStandardMaterial({ color: 0x20181a, roughness: 0.5 });
  const hand = (len: number, wide: number, z: number, turn: number): Mesh => {
    const g = chunk(wide, len, 0.005, 0.001, 0, 0, 1, 1, 1).translate(0, len * 0.36, z),
      o = new Mesh(g, black);
    CLOCK.decompose(o.position, o.quaternion, o.scale);
    o.rotateZ(turn);
    group.add(o);
    return o;
  };
  return [hand(0.07, 0.013, 0.004, -0.55), hand(0.105, 0.009, 0.009, -2.6)];
}

/** Blue and white, stood on edge along the dresser. Each is its own thing, so it can rattle. */
function crockery(mat: MeshStandardMaterial): Mesh[] {
  const s = SOLIDS.find((q) => q.is === 'dresser')!,
    M = at(s.x, 0, s.z, s.kind === 'box' ? s.yaw : 0),
    out: Mesh[] = [];
  const white = paint(0xe9dfca),
    blue = paint(0x2c4f8c);
  for (const [y, n, rad] of [
    [1.39, 4, 0.17],
    [1.81, 5, 0.14],
  ] as const)
    for (let i = 0; i < n; i++) {
      const m = new Mesher(),
        band = i % 2 ? 0.42 : 0.3;
      m.add(
        new LatheGeometry(
          [
            [0.001, 0.0],
            [band - 0.14, 0.0],
            [band, 0.0],
            [0.66, 0.02],
            [0.83, 0.09],
            [0.94, 0.13],
            [1, 0.14],
          ]
            .reverse()
            .map(([a, b]) => new Vector2(a! * rad, b! * rad)),
          22
        ),
        at(0, 0, 0),
        (p) => {
          const k = Math.hypot(p.x, p.z) / rad;
          if (k > 0.98) return paint(0xe9b353);
          return k > 0.92 || Math.abs(k - band) < 0.02 ? blue : white;
        }
      );
      const o = new Mesh(m.build([], false), mat);
      M.clone()
        .multiply(at(-0.72 + (i * 1.44) / (n - 1), y + rad, -0.18, 0, Math.PI / 2 - 0.2))
        .decompose(o.position, o.quaternion, o.scale);
      o.receiveShadow = true;
      out.push(o);
    }
  return out;
}

/** A lantern on its hook. */
export interface Lantern {
  /** Turns about the hook. */
  hang: Group;
  flame: Mesh;
}

function lanterns(group: Group): Lantern[] {
  const out: Lantern[] = [],
    fixed = new Mesher(),
    iron = matter({ rough: 0.5, metal: 0.6, grain: 0.1 }),
    c = paint(0x2c2523),
    HOOK = 0.41;
  // One lantern, hung from the origin.
  const cage = new Mesher();
  cage.add(new CylinderGeometry(0.008, 0.008, 0.16, 5), at(0, 0.33 - HOOK, 0), c);
  cage.add(new CylinderGeometry(0.03, 0.13, 0.1, 6), at(0, 0.21 - HOOK, 0), c);
  cage.add(new CylinderGeometry(0.12, 0.13, 0.035, 6), at(0, -0.15 - HOOK, 0), c);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    cage.add(
      chunk(0.014, 0.32, 0.014, 0.003, 0, 0, 1, 1, 1),
      at(Math.sin(a) * 0.112, 0.01 - HOOK, Math.cos(a) * 0.112),
      c
    );
  }
  const body = cage.build([], false),
    wick = new SphereGeometry(0.045, 8, 8),
    glass = new CylinderGeometry(0.1, 0.1, 0.3, 6, 1, true),
    hot = new MeshBasicMaterial({ color: new Color(9, 4.2, 1.2) }),
    pane = new MeshBasicMaterial({
      color: new Color(1.5, 0.72, 0.24),
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
  const peg = V(3.05, 2.55, 0.42).applyMatrix4(wallMatrix(WALLS.right));
  for (const [x, y, z] of [
    [-3.0, 3.0, BACK_Z + 0.62],
    [3.0, 3.42, BACK_Z + 0.62],
    [peg.x, peg.y, peg.z],
  ] as const) {
    fixed.add(chunk(0.03, 0.03, 0.42, 0.008, 0), at(x, y + 0.42, z - 0.2), c);
    const hang = new Group(),
      flame = new Mesh(wick, hot),
      sides = new Mesh(glass, pane);
    hang.position.set(x, y + HOOK, z);
    flame.position.y = -0.03 - HOOK;
    flame.scale.y = 1.9;
    sides.position.y = 0.01 - HOOK;
    hang.add(new Mesh(body, iron), flame, sides);
    group.add(hang);
    out.push({ hang, flame });
  }
  group.add(new Mesh(fixed.build([], false), iron));
  return out;
}
