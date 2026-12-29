// Bench tools: seeded randomness, noise, and a mesher that builds everything in the room
// out of coloured facets and then darkens the corners.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  Matrix4,
  Quaternion,
  MeshStandardMaterial,
  RGFormat,
  RepeatWrapping,
  ShaderChunk,
  Vector2,
  Vector3,
  Vector4,
} from 'three';

// A lamp lights nothing past its reach, but three.js works out its shine there all the same.
// With eight lamps in the room that is most of the cost of a wall, so leave early.
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(
  /(getPointLightInfo[\s\S]*?)(RE_Direct\()/,
  '$1if ( directLight.visible ) $2'
);

/**
 * For a picture that is painted once and then handed to the card. Left to itself the browser
 * paints it on the card, and everything waits while it is fetched back to be sent there again.
 */
export const ONCE: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/** `renderOrder` for a sky. It is the dearest thing to draw, so only where nothing has hidden it. */
export const LAST = 10;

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
/** Value noise, 0..1. Written out in full, because building the bothy asks for it a million times. */
export const noise = (x: number, y: number, z = 0): number => {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  let fx = x - ix,
    fy = y - iy,
    fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, iz),
    b = hash(ix, iy + 1, iz),
    p = a + (hash(ix + 1, iy, iz) - a) * fx,
    q = b + (hash(ix + 1, iy + 1, iz) - b) * fx,
    near = p + (q - p) * fy;
  if (fz === 0) return near;
  fz = fz * fz * (3 - 2 * fz);
  const c = hash(ix, iy, iz + 1),
    d = hash(ix, iy + 1, iz + 1),
    v = c + (hash(ix + 1, iy, iz + 1) - c) * fx,
    w = d + (hash(ix + 1, iy + 1, iz + 1) - d) * fx;
  return near + (v + (w - v) * fy - near) * fz;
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

/**
 * Random numbers for the card to look up, which is far cheaper than working them out there.
 * One flat picture does for all three directions: each layer up is the same picture shifted by
 * STEP, and the second channel holds the layer above, so a single look-up blends all eight corners.
 */
export const grit = ((): { value: DataTexture } => {
  const n = 256,
    r = rng(1759),
    one = Uint8Array.from({ length: n * n }, () => r() * 256),
    two = new Uint8Array(n * n * 2);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 2;
      two[i] = one[y * n + x]!;
      two[i + 1] = one[((y + 17) % n) * n + ((x + 37) % n)]!;
    }
  const t = new DataTexture(two, n, n, RGFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return { value: t };
})();

/** GLSL value noise, for shaders. Whatever uses it needs `grit` among its uniforms. */
export const NOISE = /* glsl */ `
  uniform sampler2D grit;
  float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = p - i;
    f = f * f * (3. - 2. * f);
    vec2 two = textureLod(grit, (i.xy + vec2(37., 17.) * i.z + f.xy + .5) / 256., 0.).rg;
    return mix(two.x, two.y, f.z);
  }
  float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 7.7; a *= .5; } return v; }
`;

/** Somewhere, turned, and maybe bigger. */
export const at = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1): Matrix4 =>
  new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion()
      .setFromAxisAngle(new Vector3(0, 1, 0), ry)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), rx))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rz)),
    new Vector3(s, s, s)
  );

/** Colour that runs along a plank: 0 = along x, 2 = along z, 1 = up. */
export const grainy =
  (base: Color, axis: 0 | 1 | 2) =>
  (p: Vector3): Color => {
    const s = [9, 9, 9];
    s[axis] = 0.8;
    const k = noise(p.x * s[0]!, p.y * s[1]!, p.z * s[2]!);
    return base.clone().multiplyScalar(0.72 + k * 0.6);
  };

type Paint = Color | ((p: Vector3, n: Vector3) => Color);
export const paint = (hex: number): Color => {
  // It is not free to work out, and some of these are asked for ten thousand times.
  let c = mixed.get(hex);
  if (!c) mixed.set(hex, (c = new Color(hex)));
  return c.clone();
};
const mixed = new Map<number, Color>();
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

const TURNED = new Set(
  ['Sphere', 'Cylinder', 'Cone', 'Lathe', 'Torus', 'Tube', 'Icosahedron'].map((s) => `${s}Geometry`)
);

/** Long rows that a finished piece has no more use for. New memory is slow the first time. */
const spare: Float32Array[] = [];
/** Lets go of them, once everything is built. */
export const tidy = (): void => {
  spare.length = 0;
};
/** Numbers in a row, with room to grow. Everything is written three corners at a time. */
class Row {
  at: Float32Array = spare.pop() ?? new Float32Array(9 * 4096);
  length = 0;
  corners(a: Triple, b: Triple, c: Triple): void {
    const n = this.length;
    if (n === this.at.length) {
      const i = spare.findIndex((s) => s.length > n),
        more = i < 0 ? new Float32Array(Math.max(n * 2, 9 * 4096)) : spare.splice(i, 1)[0]!;
      more.set(this.at);
      spare.push(this.at);
      this.at = more;
    }
    const { at } = this;
    at[n] = a.x;
    at[n + 1] = a.y;
    at[n + 2] = a.z;
    at[n + 3] = b.x;
    at[n + 4] = b.y;
    at[n + 5] = b.z;
    at[n + 6] = c.x;
    at[n + 7] = c.y;
    at[n + 8] = c.z;
    this.length = n + 9;
  }
  colours(a: Color, b: Color, c: Color): void {
    const n = this.length;
    this.corners(tmpN, tmpN, tmpN); // Makes the room.
    const { at } = this;
    at[n] = a.r;
    at[n + 1] = a.g;
    at[n + 2] = a.b;
    at[n + 3] = b.r;
    at[n + 4] = b.g;
    at[n + 5] = b.b;
    at[n + 6] = c.r;
    at[n + 7] = c.g;
    at[n + 8] = c.b;
  }
  get cut(): Float32Array<ArrayBuffer> {
    return new Float32Array(this.at.subarray(0, this.length));
  }
  /** Its numbers, for good. */
  finish(): Float32Array<ArrayBuffer> {
    const all = this.cut;
    spare.push(this.at);
    this.at = NOTHING;
    this.length = 0;
    return all;
  }
}
const NOTHING = new Float32Array(0);
interface Triple {
  x: number;
  y: number;
  z: number;
}

export class Mesher {
  private pos = new Row();
  private col = new Row();
  private nor = new Row();
  /** Where each corner is within its own piece, longest way first: the way the grain runs. */
  private own = new Row();
  /** Runs of corners to be polished, and how sharp a rim has to be to stay one. */
  private runs: { from: number; to: number; rim: number }[] = [];
  private pieces = 0;

  /** `rim`: how sharp an edge has to be to stay one, for things that were not turned. */
  constructor(private rim: number | false = false) {}

  tri(a: Vector3, b: Vector3, c: Vector3, colour: Paint): void {
    this.facet(a, b, c, colour);
    this.own.corners(a, b, c);
  }
  /** Leaves the way it faces in `tmpN`. */
  private facet(a: Vector3, b: Vector3, c: Vector3, colour: Paint): void {
    const n = tmpN.subVectors(b, a).cross(tmpE.subVectors(c, a)).normalize();
    if (typeof colour === 'function') {
      // The three may be the same one, written over: they are copied before the next is asked for.
      tmpA.copy(colour(a, n));
      tmpB.copy(colour(b, n));
      this.col.colours(tmpA, tmpB, colour(c, n));
    } else this.col.colours(colour, colour, colour);
    this.pos.corners(a, b, c);
    this.nor.corners(n, n, n);
  }
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, colour: Paint): void {
    this.tri(a, b, c, colour);
    this.tri(a, c, d, colour);
  }
  /**
   * `keep` can leave out facets nobody will see, by the way they face. Light runs smoothly over
   * anything made on a wheel or a lathe, except round a sharp rim. `round` asks for that, or for
   * none of it, or says how sharp: facets closer than this (as a cosine) are one surface.
   */
  add(
    g: BufferGeometry,
    m: Matrix4,
    colour: Paint,
    {
      keep,
      round = TURNED.has(g.type) || this.rim,
    }: { keep?: ((n: Vector3) => boolean) | undefined; round?: boolean | number } = {}
  ): void {
    const p = g.attributes.position as BufferAttribute,
      ix = g.index;
    const n = ix ? ix.count : p.count;
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new Vector3()),
      scale = new Vector3().setFromMatrixScale(m),
      piece = ++this.pieces,
      // No two boards from the same bit of the tree.
      shift = (hash(piece, 7, 1) * 60 + 1) | 0,
      // A log has its rings round its own middle. A board is from somewhere off to one side.
      aside = g.type === 'CylinderGeometry' ? 0 : 0.3,
      ny = (hash(piece, 3, 2) - 0.5) * aside,
      nz = (hash(piece, 5, 3) - 0.5) * aside;
    size.multiply(scale);
    const long = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
    // Every corner is moved once, however many facets meet there.
    const own: Vector3[] = [],
      there: Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      const v = new Vector3().fromBufferAttribute(p, i),
        o = v.clone().multiply(scale);
      if (long === 1) o.set(o.y, o.z, o.x);
      else if (long === 2) o.set(o.z, o.x, o.y);
      o.x += shift;
      o.y += ny;
      o.z += nz;
      own.push(o);
      there.push(v.applyMatrix4(m));
    }
    const from = this.pos.length / 3;
    for (let i = 0; i < n; i += 3) {
      const ia = ix ? ix.getX(i) : i,
        ib = ix ? ix.getX(i + 1) : i + 1,
        ic = ix ? ix.getX(i + 2) : i + 2,
        a = there[ia]!,
        b = there[ib]!,
        c = there[ic]!;
      if (keep && !keep(tmpN.subVectors(b, a).cross(tmpE.subVectors(c, a)).normalize())) continue;
      this.facet(a, b, c, colour);
      this.own.corners(own[ia]!, own[ib]!, own[ic]!);
    }
    if (round !== false)
      this.runs.push({ from, to: this.pos.length / 3, rim: round === true ? 0.6 : round });
  }
  /** Share the way neighbouring facets face, wherever something round has them meet gently. */
  private polish(): void {
    const pos = this.pos.at,
      face = this.nor.cut,
      nor = this.nor.at;
    for (const { from, to, rim } of this.runs) {
      const meet = new Map<number, number[]>();
      let x0 = Infinity,
        y0 = Infinity,
        z0 = Infinity;
      for (let i = from * 3; i < to * 3; i += 3) {
        x0 = Math.min(x0, pos[i]!);
        y0 = Math.min(y0, pos[i + 1]!);
        z0 = Math.min(z0, pos[i + 2]!);
      }
      for (let i = from; i < to; i++) {
        // Half a millimetre apart is the same place.
        const x = Math.round((pos[i * 3]! - x0) * 2000),
          y = Math.round((pos[i * 3 + 1]! - y0) * 2000),
          z = Math.round((pos[i * 3 + 2]! - z0) * 2000),
          key = x + (y + z * 131072) * 131072,
          here = meet.get(key);
        if (here) here.push(i * 3);
        else meet.set(key, [i * 3]);
      }
      for (const here of meet.values())
        for (const i of here) {
          const ax = face[i]!,
            ay = face[i + 1]!,
            az = face[i + 2]!;
          let x = 0,
            y = 0,
            z = 0;
          for (const j of here) {
            const bx = face[j]!,
              by = face[j + 1]!,
              bz = face[j + 2]!;
            if (ax * bx + ay * by + az * bz > rim) {
              x += bx;
              y += by;
              z += bz;
            }
          }
          const l = Math.hypot(x, y, z) || 1;
          nor[i] = x / l;
          nor[i + 1] = y / l;
          nor[i + 2] = z / l;
        }
    }
  }
  /** Facets with contact shading baked into the colours. */
  build(blocks: readonly Block[] = [], floor = true): BufferGeometry {
    const g = new BufferGeometry();
    this.polish();
    const pos = this.pos.finish(),
      col = this.col.finish(),
      nor = this.nor.finish();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.setAttribute('own', new BufferAttribute(this.own.finish(), 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    const near = blocks.map((b) => ({ ...b, inv: new Matrix4().copy(b.m).invert() }));
    const l = new Vector3();
    for (let i = 0; i < pos.length; i += 3) {
      const px = pos[i]!,
        py = pos[i + 1]!,
        pz = pos[i + 2]!,
        nx = nor[i]!,
        ny = nor[i + 1]!,
        nz = nor[i + 2]!;
      let dark = floor ? Math.exp(-Math.max(0, py) / 0.42) * clamp(0.62 - ny * 0.62) * 0.8 : 0;
      for (const { m, inv, hx, hy, hz } of near) {
        l.set(px, py, pz).applyMatrix4(inv);
        if (Math.abs(l.x) > hx + 1.3 || Math.abs(l.y) > hy + 1.3 || Math.abs(l.z) > hz + 1.3)
          continue;
        l.set(clamp(l.x, -hx, hx), clamp(l.y, -hy, hy), clamp(l.z, -hz, hz)).applyMatrix4(m);
        const x = l.x - px,
          y = l.y - py,
          z = l.z - pz,
          d = Math.sqrt(x * x + y * y + z * z);
        if (d < 0.03) continue; // part of the block itself
        dark += Math.exp(-d / 0.34) * clamp((nx * x + ny * y + nz * z) / d + 0.12) * 0.75;
      }
      const lit = 1 - clamp(dark, 0, 0.82);
      col[i] = col[i]! * lit;
      col[i + 1] = col[i + 1]! * lit * (0.94 + 0.06 * lit);
      col[i + 2] = col[i + 2]! * lit * (0.94 + 0.06 * lit);
    }
    return g;
  }
}
const tmpN = new Vector3(),
  tmpE = new Vector3(),
  tmpA = new Color(),
  tmpB = new Color();

/** Old paint: thin where feet go, and none at all down the cracks. */
const HOUSE_PAINT = /* glsl */ `
  float hr = distance(vAt.xz, house) + (vnoise(vAt * 9.) - .5) * .02;
  float soft = fwidth(hr) + .004;
  vec4 past = smoothstep(rings - soft, rings + soft, vec4(hr));
  vec3 coat = mix(mix(mix(vec3(.80, .72, .56), vec3(.50, .055, .045), past.x), vec3(.74, .66, .52), past.y), vec3(.05, .16, .36), past.z);
  float worn = smoothstep(.30, .62, vnoise(vAt * 3.1 + 4.) * .55 + gritty * .5);
  diffuseColor.rgb = mix(diffuseColor.rgb, coat * (.55 + .6 * gritty),
    worn * .8 * (1. - past.w) * smoothstep(-.045, -.03, vAt.y));
`;

/** What each kind of thing is like close up. All give `gritty`, about .6, and `high`, in metres. */
const CLOSE_UP = {
  // Cloth, metal, glaze, paint: a little unevenness, the size given.
  plain: /* glsl */ `
    vec3 gp = vAt * gSize;
    float gritty = vnoise(gp) * .5 + vnoise(TURN * gp * 2.03 + 7.7) * .3 + vnoise(gp.zxy * 6.) * .42 * seen(6. * gSize.x), high = 0.;
    diffuseColor.rgb *= 1. + (gritty - .62) * gDeep;`,
  // Bands that follow the length of the plank, and fibres between them.
  wood: /* glsl */ `
    vec3 q = vOwn;
    float bend = vnoise(vec3(q.x * 1.3, q.yz * 5.)) + .35 * vnoise(vec3(q.x * 5., q.yz * 11.) + 9.);
    float ring = length(q.yz * vec2(1., 1.25) + bend * .035) * 46.;
    float band = ring - floor(ring); band = smoothstep(0., .72, band) * smoothstep(1., .86, band);
    band = mix(.5, band, seen(46.));
    float fibre = mix(.5, vnoise(vec3(q.x * 9., q.yz * 170.)), seen(170.));
    float blot = vnoise(q * vec3(1.6, 7., 7.) + 3.);
    float gritty = .22 + band * .3 + fibre * .26 + blot * .26, high = (band * .5 + fibre * .5) * .0022;
    diffuseColor.rgb *= 1. + (gritty - .62) * gDeep * vec3(.92, 1.06, 1.16);`,
  // Lumps, pits and specks.
  stone: /* glsl */ `
    vec3 q = vOwn, q2 = TURN * q;
    float lump = vnoise(q * 5.), rough = vnoise(q2 * 17.), fine = mix(.5, vnoise(q * 61.), seen(61.));
    float pit = smoothstep(.74, .97, vnoise(q2 * 27. + 5.) * .8 + rough * .3) * seen(27.);
    float speck = mix(.5, vnoise(q2 * 190.), seen(190.));
    float gritty = .1 + lump * .38 + rough * .3 + fine * .2 + speck * .16 - pit * .2;
    float high = (lump * .5 + rough * .34 + fine * .1 - pit * .16) * .017;
    diffuseColor.rgb *= 1. + (gritty - .62) * gDeep;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1., .90), rough);`,
} as const;

/** Where things stand on the floor, so that it can be dark under them: see `Contacts`. */
const UNDER = /* glsl */ `
  uniform vec4 balls[5]; uniform vec4 egg; uniform vec4 eggAt; uniform vec4 boxes[8]; uniform vec4 boxWay[8];
  float under(vec3 p) {
    float open = 1.;
    for (int i = 0; i < 5; i++) {
      vec3 d = balls[i].xyz - p; float l = dot(d, d), r = balls[i].w;
      open *= 1. - clamp(d.y / sqrt(l) * r * r / l, 0., 1.) * .85;
    }
    vec3 d = eggAt.xyz - p;
    d = vec3((d.x * egg.x - d.z * egg.y) * egg.z, d.y, d.x * egg.y + d.z * egg.x);
    float l = dot(d, d);
    open *= 1. - clamp(d.y / sqrt(l) * egg.w * egg.w / l, 0., 1.) * .85;
    for (int i = 0; i < 8; i++) {
      vec2 e = p.xz - boxes[i].xy; vec3 w = boxWay[i].xyz;
      e = abs(vec2(e.x * w.x - e.y * w.y, e.x * w.y + e.y * w.x)) - boxes[i].zw;
      float off = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - w.z;
      open *= 1. - .62 * exp(-max(off, 0.) * 5.5);
    }
    return open;
  }
`;
/** Everything standing on the floor. The page keeps the moving ones up to date. */
export const contacts = {
  balls: { value: Array.from({ length: 5 }, () => new Vector4(0, -9, 0, 0.001)) },
  /** Cosine and sine of the way he points, how much longer he is than wide, and half his height. */
  egg: { value: new Vector4(1, 0, 1, 0.001) },
  eggAt: { value: new Vector4(0, -9, 0, 0) },
  boxes: { value: Array.from({ length: 8 }, () => new Vector4(0, 99, 0, 0)) },
  /** Cosine and sine of the way it is turned, and how round its corners are. */
  boxWay: { value: Array.from({ length: 8 }, () => new Vector4(1, 0, 0, 0)) },
};
type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
/** Make a floor, or something lying on it, dark under whatever stands there. */
export function shaded(sh: Shader): void {
  Object.assign(sh.uniforms, contacts);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFloor;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvFloor = (modelMatrix * vec4(position, 1.)).xyz;'
    );
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vFloor;\n${UNDER}`)
    .replace(
      '#include <roughnessmap_fragment>',
      'diffuseColor.rgb *= under(vFloor);\n#include <roughnessmap_fragment>'
    );
}

/** Tilts the light by `high`, in metres, times `gHigh`. */
export const RELIEF = /* glsl */ `{
  vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition),
    rx = cross(sy, normal), ry = cross(normal, sx);
  float flat_ = dot(sx, rx);
  vec3 slope = sign(flat_) * (dFdx(high) * rx + dFdy(high) * ry);
  normal = normalize(abs(flat_) * normal + slope * gHigh);
}`;
/** Detail finer than a pixel only sparkles, so it goes before then. Needs `vec3 vAt`, in metres. */
export const SEEN = /* glsl */ `
  float dot_ = max(length(dFdx(vAt)), length(dFdy(vAt)));
  #define seen(f) (1. - smoothstep(.16, .5, dot_ * (f)))
`;

/** What most of the room is made of: painted facets, with something to see close up. */
export function matter(
  opts: {
    kind?: keyof typeof CLOSE_UP;
    /** Skip subpixel grain and relief on the small CPU surface. */
    software?: boolean;
    rough?: number;
    metal?: number;
    grain?: number;
    scale?: number;
    /** How much of its relief is left: 1 as it was cut, 0 polished flat. */
    relief?: number;
    /** Curling rings painted on it, seen from above. */
    house?: { x: number; z: number; rings: readonly number[] };
  } = {}
): MeshStandardMaterial {
  const m = new MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.rough ?? 0.92,
    metalness: opts.metal ?? 0,
  });
  const kind = opts.kind ?? 'plain';
  // The numbers go in as uniforms, so everything of a kind shares one program.
  const uniforms = {
    grit,
    gSize: { value: new Vector3().setScalar(opts.scale ?? 9) },
    gDeep: { value: (opts.grain ?? 0.3) * 2 },
    gHigh: { value: opts.relief ?? 1 },
    house: { value: new Vector2(opts.house?.x, opts.house?.z) },
    rings: { value: new Vector4(...(opts.house?.rings ?? [])) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    if (opts.house) shaded(sh);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 own; varying vec3 vAt, vOwn;'
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vOwn = own;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAt, vOwn; uniform vec3 gSize; uniform float gDeep, gHigh; uniform vec2 house; uniform vec4 rings;
        ${NOISE}
        // Turns the noise, so that its squares do not line up from one size to the next.
        const mat3 TURN = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${SEEN}
        ${opts.software ? 'float gritty = 0.6;' : CLOSE_UP[kind]}
        ${opts.house ? HOUSE_PAINT : ''}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (gritty - .6) * .35, .08, 1.);`
      );
    if (kind !== 'plain' && !opts.software)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${RELIEF}`
      );
  };
  m.customProgramCacheKey = () =>
    `matter ${opts.software ? 'smooth' : kind}${opts.house ? ', painted' : ''}`;
  return m;
}
