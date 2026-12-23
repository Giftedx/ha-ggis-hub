// Bench tools: seeded randomness, noise, and a mesher that builds everything in the room
// out of coloured facets and then darkens the corners.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  MeshStandardMaterial,
  Vector3,
} from 'three';

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent approach. */
export const ease = (from: number, to: number, rate: number, dt: number): number =>
  lerp(to, from, Math.exp(-rate * dt));

const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Value noise, 0..1. */
export const noise = (x: number, y: number, z = 0): number => {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  const s = (t: number): number => t * t * (3 - 2 * t);
  const fx = s(x - ix),
    fy = s(y - iy),
    fz = s(z - iz);
  const at = (a: number, b: number, c: number): number => hash(ix + a, iy + b, iz + c);
  return lerp(
    lerp(lerp(at(0, 0, 0), at(1, 0, 0), fx), lerp(at(0, 1, 0), at(1, 1, 0), fx), fy),
    lerp(lerp(at(0, 0, 1), at(1, 0, 1), fx), lerp(at(0, 1, 1), at(1, 1, 1), fx), fy),
    fz
  );
};
export const fbm = (x: number, y: number, z = 0, n = 4): number => {
  let v = 0,
    a = 0.5;
  for (let i = 0; i < n; i++) {
    v += a * noise(x, y, z);
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.1;
    a *= 0.5;
  }
  return v / (1 - 0.5 ** n);
};

/** GLSL value noise, for shaders. */
export const NOISE = /* glsl */ `
  float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 7.7; a *= .5; } return v; }
`;

type Paint = Color | ((p: Vector3, n: Vector3) => Color);
export const paint = (hex: number): Color => new Color(hex);
/** A colour nudged a little lighter, darker, warmer or cooler. */
export const vary = (c: Color, r: () => number, amount = 0.12): Color => {
  const k = 1 + (r() - 0.5) * 2 * amount,
    w = (r() - 0.5) * amount * 0.6;
  return new Color(c.r * k * (1 + w), c.g * k, c.b * k * (1 - w));
};

/** A box with softened edges, then knocked about a bit so no two are alike. */
export function chunk(
  w: number,
  h: number,
  d: number,
  edge: number,
  rough: number,
  seed = 0,
  nx = 3,
  ny = 3,
  nz = 2
): BufferGeometry {
  const g = new BoxGeometry(w, h, d, nx, ny, nz);
  const p = g.attributes.position as BufferAttribute;
  const v = new Vector3(),
    q = new Vector3();
  edge = Math.min(edge, w * 0.45, h * 0.45, d * 0.45);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    q.set(
      clamp(v.x, edge - w / 2, w / 2 - edge),
      clamp(v.y, edge - h / 2, h / 2 - edge),
      clamp(v.z, edge - d / 2, d / 2 - edge)
    );
    v.sub(q);
    if (v.lengthSq() > 1e-9) v.setLength(edge);
    v.add(q);
    if (rough > 0) {
      const s = 2.6;
      v.x += (noise(v.x * s + seed, v.y * s, v.z * s) - 0.5) * rough;
      v.y += (noise(v.x * s, v.y * s + seed, v.z * s + 9) - 0.5) * rough;
      v.z += (noise(v.x * s + 5, v.y * s, v.z * s + seed) - 0.5) * rough * 1.5;
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Something that blocks light getting into corners. */
export interface Block {
  m: Matrix4;
  hx: number;
  hy: number;
  hz: number;
}

export class Mesher {
  private pos: number[] = [];
  private col: number[] = [];

  tri(a: Vector3, b: Vector3, c: Vector3, colour: Paint): void {
    const n = tmpN.subVectors(b, a).cross(tmpE.subVectors(c, a)).normalize();
    for (const p of [a, b, c]) {
      const k = typeof colour === 'function' ? colour(p, n) : colour;
      this.pos.push(p.x, p.y, p.z);
      this.col.push(k.r, k.g, k.b);
    }
  }
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, colour: Paint): void {
    this.tri(a, b, c, colour);
    this.tri(a, c, d, colour);
  }
  add(g: BufferGeometry, m: Matrix4, colour: Paint): void {
    const p = g.attributes.position as BufferAttribute,
      ix = g.index;
    const n = ix ? ix.count : p.count;
    const at = (i: number): Vector3 =>
      new Vector3().fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m);
    for (let i = 0; i < n; i += 3) this.tri(at(i), at(i + 1), at(i + 2), colour);
  }
  /** Facets with contact shading baked into the colours. */
  build(blocks: readonly Block[] = [], floor = true): BufferGeometry {
    const g = new BufferGeometry();
    const pos = new Float32Array(this.pos),
      col = new Float32Array(this.col);
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.computeVertexNormals();
    const nor = g.attributes.normal as BufferAttribute;
    const inv = blocks.map((b) => new Matrix4().copy(b.m).invert());
    const p = new Vector3(),
      n = new Vector3(),
      q = new Vector3(),
      l = new Vector3();
    for (let i = 0; i < pos.length / 3; i++) {
      p.fromArray(pos, i * 3);
      n.fromBufferAttribute(nor, i);
      let dark = floor ? Math.exp(-Math.max(0, p.y) / 0.42) * clamp(0.62 - n.y * 0.62) * 0.8 : 0;
      for (let b = 0; b < blocks.length; b++) {
        const k = blocks[b]!;
        l.copy(p).applyMatrix4(inv[b]!);
        if (Math.abs(l.x) > k.hx + 1.3 || Math.abs(l.y) > k.hy + 1.3 || Math.abs(l.z) > k.hz + 1.3)
          continue;
        q.set(clamp(l.x, -k.hx, k.hx), clamp(l.y, -k.hy, k.hy), clamp(l.z, -k.hz, k.hz))
          .applyMatrix4(k.m)
          .sub(p);
        const d = q.length();
        if (d < 0.03) continue; // part of the block itself
        dark += Math.exp(-d / 0.34) * clamp(n.dot(q) / d + 0.12) * 0.75;
      }
      const lit = 1 - clamp(dark, 0, 0.82);
      col[i * 3] = col[i * 3]! * lit;
      col[i * 3 + 1] = col[i * 3 + 1]! * lit * (0.94 + 0.06 * lit);
      col[i * 3 + 2] = col[i * 3 + 2]! * lit * (0.94 + 0.06 * lit);
    }
    return g;
  }
}
const tmpN = new Vector3(),
  tmpE = new Vector3();

/** Painted facets with grain: the one material most of the room is made of. */
export function matter(
  opts: {
    rough?: number;
    metal?: number;
    grain?: number;
    scale?: number;
    stretch?: [number, number, number];
  } = {}
): MeshStandardMaterial {
  const m = new MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.rough ?? 0.92,
    metalness: opts.metal ?? 0,
  });
  const s = opts.scale ?? 9,
    st = opts.stretch ?? [1, 1, 1],
    grain = opts.grain ?? 0.3;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 gp = vAt * vec3(${st.map((v) => (v * s).toFixed(2)).join(',')});
        float grit = vnoise(gp) * .5 + vnoise(gp * 2.03 + 7.7) * .3 + vnoise(gp * 6.) * .42;
        diffuseColor.rgb *= 1. + (grit - .62) * ${(grain * 2).toFixed(2)};`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (grit - .6) * .35, .08, 1.);`
      );
  };
  m.customProgramCacheKey = () => JSON.stringify(opts);
  return m;
}
