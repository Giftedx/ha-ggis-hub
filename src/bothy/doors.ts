// Three doors, and what you see through them is really there.
import {
  type BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  HalfFloatType,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { Occasion } from '../app/almanac.ts';
import { compile } from './compile.ts';
import { DOOR, DOORS, type DoorPlan } from './plan.ts';
import {
  ONCE,
  at,
  grainy,
  Mesher,
  chunk,
  clamp,
  ease,
  fbm,
  lerp,
  matter,
  paint,
  rng,
  smooth,
  vary,
} from './kit.ts';
import type { Beyond } from './beyond.ts';
import { Bedroom } from './bedroom.ts';
import { Moor } from './moor.ts';
import { Summit } from './summit.ts';

const LEAF_Z = -0.24;
/** Where the room stops and the other place starts, in the door's own space. */
export const SILL_Z = -0.4;
const archTop = (x: number): number =>
  DOOR.spring + Math.sqrt(Math.max(0, (DOOR.half - 0.01) ** 2 - x * x));

/** A door that opens: the leaf, the hole, and the place behind it. */
export interface Portal {
  plan: DoorPlan;
  frame: Group;
  beyond: Beyond;
  /** How far the place is tipped right now; it levels out as you go in. */
  tip: number;
  hinge: Group;
  /** Which side the hinge is on, so the leaf never stands in the way of the view. */
  side: 1 | -1;
  swing: number;
  spill: PointLight;
  /** Which part of the shared picture is this door's: offset, then scale, from screen pixels. */
  part: Vector4;
}

export class Doors {
  group = new Group();
  portals = new Map<string, Portal>();
  private target: WebGLRenderTarget;
  private eye = new PerspectiveCamera();
  private size = new Vector2(1, 1);
  private sharp = 1;
  private shudder = new Map<string, number>();
  private him = new Vector3();
  /** How many doors are still being held shut, counting from the last one hung. */
  held = 0;
  /** The door being pointed at. It opens the rest of the way, to show it has noticed. */
  pointed: string | null = null;

  /** Takes a breath between doors, so the page can answer while they are being built. */
  static async hang(
    quality: number,
    day: Occasion | null,
    breath: () => Promise<void>,
    software = false
  ): Promise<Doors> {
    const all = new Doors(quality);
    if (software) all.target.samples = 0;
    for (const d of DOORS) {
      await breath();
      const beyond = all.beyond(d, quality, day);
      await breath();
      all.hang(d, beyond);
    }
    return all;
  }

  private constructor(quality: number) {
    this.target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      samples: quality > 1 ? 4 : 2,
    });
  }

  private beyond(d: DoorPlan, quality: number, day: Occasion | null): Beyond {
    const made: Record<DoorPlan['id'], () => Beyond> = {
      'wild-haggis-survivors': () => new Moor([3500, 8000, 15000][quality]!),
      'just-five-more-minutes': () => new Bedroom(),
      'roll-n-haggis': () => new Summit(quality, day === 'yule'),
    };
    return made[d.id]();
  }

  private hang(d: DoorPlan, b: Beyond): void {
    const part = new Vector4(),
      hole = this.hole(part);
    const wood = matter({ kind: 'wood', grain: 0.55, rough: 0.7 }),
      iron = matter({ grain: 0.3, scale: 14, rough: 0.45, metal: 0.7 });
    const frame = new Group();
    frame.position.set(d.x, 0, d.z);
    frame.rotation.y = d.yaw;
    this.group.add(frame);
    const side = d.x < 0 ? 1 : -1,
      hinge = new Group(),
      leafOf = new Group();
    hinge.position.set(side * (DOOR.half - 0.02), 0, LEAF_Z + 0.06);
    leafOf.position.x = -side * (DOOR.half - 0.02);
    if (d.id === 'just-five-more-minutes') leafOf.add(...bedroomDoor());
    else {
      const icy = d.id === 'roll-n-haggis';
      const [planks, straps] = icy
        ? leaf([0x9fb2b8, 0x8ba3ad, 0xb1bfc0], 0x39434c, false)
        : leaf([0x5b3060, 0x693a6e, 0x4b2652], 0x2c2523, true);
      leafOf.add(new Mesh(planks, wood), new Mesh(straps, iron));
      if (icy) frame.add(snow());
    }
    leafOf.traverse((m) => {
      m.castShadow = !m.userData.flat;
      m.receiveShadow = true;
    });
    hinge.add(leafOf);
    const spill = new PointLight(b.spill.colour, 0, 5, 1.6);
    spill.position.set(0, 1.05, 0.35);
    const w = new Mesh(hole.geometry, hole.material);
    w.position.z = SILL_Z;
    frame.add(board(d), hinge, spill, w);
    this.portals.set(d.id, {
      plan: d,
      frame,
      beyond: b,
      tip: b.tip,
      hinge,
      side,
      swing: d.route === null ? 0 : 0.42,
      spill,
      part,
    });
  }

  private hole(part: Vector4): { geometry: ShapeGeometry; material: ShaderMaterial } {
    const s = new Shape(),
      R = DOOR.half + 0.1;
    s.moveTo(-R, -0.05);
    s.lineTo(R, -0.05);
    s.lineTo(R, DOOR.spring);
    s.absarc(0, DOOR.spring, R, 0, Math.PI, false);
    return {
      geometry: new ShapeGeometry(s, 24),
      material: new ShaderMaterial({
        uniforms: { seen: { value: this.target.texture }, part: { value: part } },
        side: DoubleSide,
        vertexShader:
          'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'uniform sampler2D seen; uniform vec4 part; void main() { gl_FragColor = vec4(texture2D(seen, gl_FragCoord.xy * part.zw + part.xy).rgb, 1.); }',
      }),
    };
  }

  releaseTarget(): void {
    this.target.dispose();
  }

  resize(w: number, h: number, scale: number): void {
    // Three doors take up little of the picture. When he is nearly through one it takes up all of
    // it, and for that half second it can be a shade softer.
    this.target.setSize(Math.ceil(w * 0.7 * scale), Math.ceil(h * 0.8 * scale));
    this.size.set(w, h);
    this.sharp = scale;
  }
  /** Shut, for now, so that they can be seen to open. */
  close(): void {
    this.held = this.portals.size;
    for (const p of this.portals.values()) p.swing = 0;
  }
  chap(id: string): void {
    this.shudder.set(id, 1);
  }

  /** Put a camera on the far side in the same place relative to the door. */
  through(p: Portal, eye: PerspectiveCamera, out: PerspectiveCamera): void {
    p.frame.updateWorldMatrix(true, false);
    out.projectionMatrix.copy(eye.projectionMatrix);
    out.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    out.matrixAutoUpdate = false;
    out.matrix.copy(p.frame.matrixWorld).invert().multiply(eye.matrixWorld);
    out.matrixWorld.copy(out.matrix);
    out.matrixWorldInverse.copy(out.matrix).invert();
    out.matrixWorldNeedsUpdate = false;
  }

  update(dt: number, near: Vector3, entering: string | null): void {
    let n = this.portals.size;
    for (const p of this.portals.values()) {
      const d = p.plan,
        shut = d.route === null || n-- <= this.held,
        far = Math.hypot(near.x - d.x, near.z - d.z);
      p.swing = ease(
        p.swing,
        shut ? 0 : entering === d.id || this.pointed === d.id || far < 3.4 ? 1 : 0.6,
        3.2,
        dt
      );
      p.hinge.rotation.y = p.side * p.swing * 1.95;
      // It comes forward as it opens, or it would swing through the stones at its side.
      p.hinge.position.z = lerp(LEAF_Z + 0.06, 0.2, smooth(0.1, 0.8, p.swing));
      // The patch of light reaches further over the flags as the door swings clear.
      const { low, high } = p.beyond.spill;
      p.spill.intensity = smooth(0, 0.32, p.swing) * lerp(low, high, p.swing);
      p.spill.position.z = lerp(0.35, 1.18, p.swing);
      p.beyond.world.rotation.x = -p.tip;
      p.beyond.world.position.set(0, 0, SILL_Z);
      const v = this.shudder.get(d.id);
      if (v === undefined) continue;
      const k = v - dt * 2.2;
      p.hinge.rotation.y += Math.sin(k * 46) * Math.max(0, k) ** 2 * 0.03;
      if (k <= 0) this.shudder.delete(d.id);
      else this.shudder.set(d.id, k);
    }
  }

  /** Get every place ready to draw before anyone looks through a door at it. */
  async ready(gl: WebGLRenderer, camera: PerspectiveCamera): Promise<void> {
    const previous = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    const all = [...this.portals.values()].map((p) => compile(gl, p.beyond.scene, camera));
    gl.setRenderTarget(previous);
    await Promise.all(all);
  }

  /** Move things on one far side, seen from `eye` in that place's space. */
  stir(p: Portal, eye: Vector3, near: Vector3, dt: number, share = 1): void {
    p.beyond.update(eye, p.frame.worldToLocal(this.him.copy(near)), dt, share);
  }

  /** The part of the screen a door takes up, in whole pixels, or null if it is out of sight. */
  private frameOf(
    p: Portal,
    camera: PerspectiveCamera
  ): [x: number, y: number, w: number, h: number] | null {
    const v = this.v,
      { x: W, y: H } = this.size;
    let x0 = 1,
      x1 = -1,
      y0 = 1,
      y1 = -1,
      behind = 0;
    p.frame.updateWorldMatrix(true, false);
    for (const x of [-1, 1])
      for (const y of [-0.05, DOOR.spring + DOOR.half + 0.1]) {
        v.set(x * (DOOR.half + 0.1), y, SILL_Z).applyMatrix4(p.frame.matrixWorld);
        v.applyMatrix4(camera.matrixWorldInverse);
        if (v.z > -0.1) behind++;
        v.applyMatrix4(camera.projectionMatrix);
        x0 = Math.min(x0, v.x);
        x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y);
        y1 = Math.max(y1, v.y);
      }
    if (behind === 4) return null;
    if (behind) {
      x0 = y0 = -1;
      x1 = y1 = 1;
    }
    const px = (a: number, of: number, by: number): number =>
      Math.round(clamp(((a + 1) / 2) * of + by, 0, of));
    const l = px(x0, W, -1.5),
      b = px(y0, H, -1.5),
      w = px(x1, W, 1.5) - l,
      h = px(y1, H, 1.5) - b;
    return w < 3 || h < 3 ? null : [l, b, w, h];
  }

  /**
   * Draw what can be seen through each door, and no more of it than that. They go side by side in
   * one picture, and each is drawn through a lens that takes in the doorway and nothing round it,
   * so whatever is out of sight past the door frame is never drawn at all.
   */
  render(gl: WebGLRenderer, camera: PerspectiveCamera, near: Vector3, dt: number): void {
    const T = this.target,
      { x: W, y: H } = this.size;
    const seen = [...this.portals.values()].flatMap((p) => {
      const r = p.swing < 0.01 ? null : this.frameOf(p, camera);
      return r ? [{ p, r }] : [];
    });
    // The two-pixel gutters stay full size even when the pictures shrink.
    const wide = seen.reduce((s, { r }) => s + r[2], 0),
      tall = Math.max(1, ...seen.map(({ r }) => r[3])),
      k = Math.min(this.sharp, (T.width - 2 * (seen.length - 1)) / wide, T.height / tall);
    let left = 0;
    T.scissorTest = true;
    for (const { p, r } of seen) {
      const [x, y, w, h] = r,
        tw = Math.max(1, Math.floor(w * k)),
        th = Math.max(1, Math.floor(h * k));
      this.through(p, camera, this.eye);
      const e = this.eye.projectionMatrix.elements,
        cx = (2 * x + w) / W - 1,
        cy = (2 * y + h) / H - 1;
      for (let c = 0; c < 16; c += 4) {
        e[c] = ((e[c]! - cx * e[c + 3]!) * W) / w;
        e[c + 1] = ((e[c + 1]! - cy * e[c + 3]!) * H) / h;
      }
      this.eye.projectionMatrixInverse.copy(this.eye.projectionMatrix).invert();
      T.viewport.set(left, 0, tw, th);
      T.scissor.set(left, 0, tw, th);
      const sx = tw / w / T.width,
        sy = th / h / T.height;
      p.part.set(left / T.width - x * sx, -y * sy, sx, sy);
      left += tw + 2;
      this.stir(p, this.v.setFromMatrixPosition(this.eye.matrixWorld), near, dt, h / H);
      gl.setRenderTarget(T);
      gl.clear();
      gl.render(p.beyond.scene, this.eye);
    }
    gl.setRenderTarget(null);
  }
  private v = new Vector3();
}

/* ------------------------------------------------------------------ */

/** Cut the top of a plank to the curve of the arch. */
function arched(g: BufferGeometry, x: number, w: number, h: number): void {
  const p = g.attributes.position!;
  for (let k = 0; k < p.count; k++)
    if (p.getY(k) > h / 2 - 0.06)
      p.setY(k, p.getY(k) + archTop(clamp(x + p.getX(k), x - w / 2, x + w / 2)) - h);
}

function leaf(tones: number[], ironHex: number, ring: boolean) {
  const w = new Mesher(),
    m = new Mesher(),
    r = rng(tones[0]!),
    n = 6,
    iron = paint(ironHex);
  for (let i = 0; i < n; i++) {
    const pw = (DOOR.half * 2 - 0.02) / n,
      x = -DOOR.half + 0.01 + pw * (i + 0.5),
      h = Math.min(archTop(x - pw / 2), archTop(x + pw / 2));
    const g = chunk(pw - 0.002, h - 0.02, 0.09, 0.014, 0.011, i * 9, 2, 9, 1);
    arched(g, x, pw, h);
    w.add(g, at(x, h / 2 + 0.01, 0), grainy(vary(paint(tones[i % tones.length]!), r, 0.16), 1));
  }
  for (const y of [0.42, 1.62]) {
    // Wrap iron straps through both faces so swung-open doors keep forged ironwork on the back.
    m.add(chunk(1.46, 0.085, 0.125, 0.012, 0.01, y, 8, 1, 1), at(-0.06, y, 0), vary(iron, r));
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1])
        m.add(new SphereGeometry(0.022, 6, 4), at(-0.68 + i * 0.25, y, s * 0.068), iron);
  }
  if (ring)
    m.add(new TorusGeometry(0.075, 0.014, 6, 16), at(0.58, 1.05, 0.085, 0, 0.12), paint(0x5a4a3a));
  else m.add(chunk(0.2, 0.26, 0.05, 0.02, 0.01), at(0.55, 1.05, 0.06), iron);
  m.add(chunk(0.13, 0.13, 0.03, 0.03, 0), at(0.58, 1.12, 0.055), iron);
  return [w.build([], true), m.build([], false)] as const;
}

/** Somebody's bedroom door, 2004. */
function bedroomDoor(): Mesh[] {
  const p = new Mesher(),
    white = paint(0xe0d6c2),
    n = 8;
  for (let i = 0; i < n; i++) {
    const w = (DOOR.half * 2) / n,
      x = -DOOR.half + w * (i + 0.5),
      h = archTop(Math.abs(x) + w / 2);
    const g = chunk(w + 0.004, h, 0.06, 0.002, 0, i, 2, 8, 1);
    arched(g, x, w, h);
    p.add(g, at(x, h / 2, 0), white);
  }
  for (const s of [-1, 1])
    for (const [y, h] of [
      [0.52, 0.66],
      [1.48, 0.86],
    ] as const)
      for (const x of [-0.34, 0.34]) {
        p.add(
          chunk(0.5, h, 0.03, 0.02, 0, 0, 1, 1, 1),
          at(x, y, s * 0.03),
          white.clone().multiplyScalar(0.74)
        );
        p.add(chunk(0.38, h - 0.12, 0.04, 0.02, 0, 0, 1, 1, 1), at(x, y, s * 0.038), white);
      }
  const brass = new MeshStandardMaterial({ color: 0xd8a848, metalness: 0.9, roughness: 0.25 }),
    km = new Mesher(),
    one = paint(0xffffff);
  for (const s of [-1, 1]) km.add(new SphereGeometry(0.052, 14, 10), at(0.66, 1.0, s * 0.1), one);
  const knobs = new Mesh(km.build([], false), brass);
  // The front says one thing. The side you see once it is open says the other.
  const inside = note('SHUT', 'the door', '(were you born', 'in a barn)');
  inside.position.z = -0.066;
  inside.rotation.y = Math.PI;
  return [
    new Mesh(p.build([], false), matter({ grain: 0.06, scale: 3, rough: 0.45 })),
    knobs,
    note('KEEP OUT', 'homework', '(actual homework)'),
    inside,
  ];
}

function snow(): Mesh {
  const m = new Mesher(),
    white = paint(0xeaf2ff),
    r = rng(12);
  const h = (x: number, z: number): number =>
    (0.42 * Math.exp(-((x + 0.35) ** 2) * 1.6) * Math.max(0, 1 - z / 0.95) ** 1.5 +
      (fbm(x * 3, z * 3, 5) - 0.5) * 0.12 +
      0.05) *
      smooth(1, 0.55, Math.hypot((x + 0.1) / 1.12, z / 0.92)) -
    0.012;
  const nx = 26,
    nz = 13;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const p = (a: number, b: number): Vector3 => {
        const x = -1.15 + (a / nx) * 2.2,
          z = (b / nz) * 0.93;
        return new Vector3(x, h(x, z), z - 0.22);
      };
      m.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), white);
    }
  for (let i = 0; i < 9; i++) {
    // icicles
    const a = lerp(0.35, 2.8, i / 8),
      len = lerp(0.12, 0.34, r()),
      x = Math.cos(a) * (DOOR.half - 0.03),
      y = DOOR.spring + Math.sin(a) * (DOOR.half - 0.03);
    for (let k = 0; k < 5; k++) {
      const q = (t: number): Vector3 =>
        new Vector3(x + Math.cos(t) * 0.026, y, 0.06 + Math.sin(t) * 0.026);
      m.tri(q((k + 1) * 1.257), q(k * 1.257), new Vector3(x, y - len, 0.06), paint(0xcfe6ff));
    }
  }
  const o = new Mesh(
    m.build([], false),
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.55,
      emissive: 0x3a5a80,
      emissiveIntensity: 0.1,
      side: DoubleSide,
    })
  );
  o.receiveShadow = true;
  return o;
}

function label(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', ONCE)!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function board(d: DoorPlan): Group {
  const g = new Group(),
    w = 2.26,
    h = 0.46,
    m = new Mesher();
  m.add(chunk(w, h, 0.07, 0.03, 0.03, d.u, 9, 2, 1), at(0, 0, 0), grainy(paint(0x482617), 0));
  const face = new Mesh(m.build([], false), matter({ kind: 'wood', grain: 0.5, rough: 0.76 }));
  face.castShadow = true;
  const t = label(1024, 200, (c) => {
    // Match the painted rims of the links below the room.
    const link = document.querySelector(`#doors > .${d.id}`)!;
    const trim = getComputedStyle(link).getPropertyValue('--paint').trim();
    c.strokeStyle = 'rgba(20, 8, 4, .45)';
    c.lineWidth = 6;
    c.strokeRect(14, 18, 996, 164);
    c.fillStyle = trim;
    for (const y of [12, 180]) c.fillRect(22, y, 980, 8);
    for (const x of [34, 990]) {
      c.fillStyle = '#170c08';
      c.beginPath();
      c.arc(x, 100, 17, 0, 2 * Math.PI);
      c.fill();
      c.fillStyle = '#f3bf79';
      c.fillRect(x - 7, 91, 11, 8);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 136;
    do {
      c.font = `${size}px "Young Serif", Georgia, serif`;
      size -= 2;
    } while (c.measureText(d.short).width > 900);
    c.fillStyle = 'rgba(20,8,4,.82)';
    c.fillText(d.short, 517, 111);
    c.fillStyle = '#fff2d0';
    c.fillText(d.short, 512, 104);
  });
  const paintwork = new MeshStandardMaterial({
    map: t,
    transparent: true,
    roughness: 0.6,
    emissive: 0xffffff,
    emissiveIntensity: 0.64,
  });
  // Seen from across the room the letters are small, and the card would sooner blur them than let
  // them crawl. They hold still, so it can take the next sharper picture.
  paintwork.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -.5);')
      // Their shadow must not glow along with them.
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;');
  };
  const text = new Mesh(new PlaneGeometry(w * 0.97, h * 0.97), paintwork);
  text.position.z = 0.056;
  g.add(face, text);
  g.position.set(0, DOOR.spring + DOOR.half + 0.5, 0.24);
  g.rotation.set(0.12, 0, ((d.u % 1) - 0.5) * 0.05);
  return g;
}

function note(title: string, ...lines: string[]): Mesh {
  const t = label(420, 320, (c) => {
    c.fillStyle = '#ffe46b';
    c.fillRect(0, 0, 420, 320);
    c.fillStyle = '#2b3a9a';
    c.textAlign = 'center';
    const gap = lines.length > 2 ? 56 : 68;
    c.font = 'bold 78px "Alegreya Sans", sans-serif';
    c.fillText(title, 210, 96);
    c.font = `${gap - 12}px "Alegreya Sans", sans-serif`;
    lines.forEach((l, i) => {
      c.fillText(l, 210, 168 + i * gap);
    });
    c.strokeStyle = '#2b3a9a';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(56, 112);
    c.lineTo(366, 108);
    c.stroke();
  });
  const m = new Mesh(
    new PlaneGeometry(0.5, 0.38),
    new MeshStandardMaterial({ map: t, roughness: 1 })
  );
  m.userData.flat = true;
  m.position.set(0.05, 1.62, 0.066);
  m.rotation.z = 0.07;
  return m;
}
