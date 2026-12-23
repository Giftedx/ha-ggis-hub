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
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { DOOR, DOORS, type DoorPlan } from './plan.ts';
import { Mesher, chunk, clamp, ease, fbm, lerp, matter, paint, rng, smooth, vary } from './kit.ts';
import { at, grainy } from './room.ts';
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
}

export class Doors {
  group = new Group();
  portals = new Map<string, Portal>();
  private target: WebGLRenderTarget;
  private eye = new PerspectiveCamera();
  private size = { value: new Vector2(1, 1) };
  private shudder = new Map<string, number>();
  private him = new Vector3();

  /** Takes a breath between doors, so the page can answer while they are being built. */
  static async hang(quality: number, breath: () => Promise<void>): Promise<Doors> {
    const all = new Doors(quality);
    for (const d of DOORS) {
      await breath();
      all.hang(d, quality);
    }
    return all;
  }

  private constructor(quality: number) {
    this.target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      samples: quality > 1 ? 4 : 2,
    });
  }

  private hang(d: DoorPlan, quality: number): void {
    const hole = this.hole();
    const beyond: Record<DoorPlan['id'], () => Beyond> = {
      'wild-haggis-survivors': () => new Moor([3500, 8000, 15000][quality]!),
      'just-five-more-minutes': () => new Bedroom(),
      'roll-n-haggis': () => new Summit(quality),
    };
    const wood = matter({ grain: 0.4, scale: 3.4, rough: 0.72 }),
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
        : leaf([0x6d3a72, 0x7c4680, 0x5d3266], 0x2c2523, true);
      leafOf.add(new Mesh(planks, wood), new Mesh(straps, iron));
      if (icy) frame.add(snow());
    }
    leafOf.traverse((m) => {
      m.castShadow = m.receiveShadow = true;
    });
    hinge.add(leafOf);
    const b = beyond[d.id]();
    const spill = new PointLight(b.spill.colour, 16, 6.5, 1.6);
    spill.position.set(0.1, 1.25, 0.35);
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
    });
  }

  private hole(): { geometry: ShapeGeometry; material: ShaderMaterial } {
    const s = new Shape(),
      R = DOOR.half + 0.1;
    s.moveTo(-R, -0.05);
    s.lineTo(R, -0.05);
    s.lineTo(R, DOOR.spring);
    s.absarc(0, DOOR.spring, R, 0, Math.PI, false);
    return {
      geometry: new ShapeGeometry(s, 24),
      material: new ShaderMaterial({
        uniforms: { seen: { value: this.target.texture }, size: this.size },
        side: DoubleSide,
        vertexShader:
          'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'uniform sampler2D seen; uniform vec2 size; void main() { gl_FragColor = vec4(texture2D(seen, gl_FragCoord.xy / size).rgb, 1.); }',
      }),
    };
  }

  resize(w: number, h: number, scale: number): void {
    this.target.setSize(Math.max(2, Math.round(w * scale)), Math.max(2, Math.round(h * scale)));
    this.size.value.set(w, h);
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
    for (const p of this.portals.values()) {
      const d = p.plan,
        far = Math.hypot(near.x - d.x, near.z - d.z);
      p.swing = ease(
        p.swing,
        d.route === null ? 0 : entering === d.id || far < 3.4 ? 1 : 0.6,
        3.2,
        dt
      );
      p.hinge.rotation.y = p.side * p.swing * 1.95;
      p.spill.intensity = lerp(p.beyond.spill.low, p.beyond.spill.high, p.swing);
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
    gl.setRenderTarget(this.target);
    const all = [...this.portals.values()].map((p) => gl.compileAsync(p.beyond.scene, camera));
    gl.setRenderTarget(null);
    await Promise.all(all);
  }

  /** Move things on one far side, seen from `eye` in that place's space. */
  stir(p: Portal, eye: Vector3, near: Vector3, dt: number): void {
    p.beyond.update(eye, p.frame.worldToLocal(this.him.copy(near)), dt);
  }

  /** Draw what can be seen through each door, and no more of it than that. */
  render(gl: WebGLRenderer, camera: PerspectiveCamera, near: Vector3, dt: number): void {
    const v = new Vector3(),
      T = this.target;
    for (const p of this.portals.values()) {
      if (p.swing < 0.01) continue;
      let x0 = 1,
        x1 = -1,
        y0 = 1,
        y1 = -1,
        behind = 0;
      p.frame.updateWorldMatrix(true, false);
      for (const x of [-1, 1])
        for (const y of [0, 1]) {
          v.set(
            x * (DOOR.half + 0.1),
            y ? DOOR.spring + DOOR.half + 0.1 : -0.05,
            SILL_Z
          ).applyMatrix4(p.frame.matrixWorld);
          if (v.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.1) behind++;
          v.project(camera);
          x0 = Math.min(x0, v.x);
          x1 = Math.max(x1, v.x);
          y0 = Math.min(y0, v.y);
          y1 = Math.max(y1, v.y);
        }
      if (behind === 4) continue;
      if (behind) {
        x0 = y0 = -1;
        x1 = y1 = 1;
      }
      x0 = clamp(x0, -1, 1);
      x1 = clamp(x1, -1, 1);
      y0 = clamp(y0, -1, 1);
      y1 = clamp(y1, -1, 1);
      if (x1 - x0 < 0.002 || y1 - y0 < 0.002) continue;
      this.through(p, camera, this.eye);
      T.scissorTest = true;
      T.scissor.set(
        Math.floor(((x0 + 1) / 2) * T.width) - 1,
        Math.floor(((y0 + 1) / 2) * T.height) - 1,
        Math.ceil(((x1 - x0) / 2) * T.width) + 3,
        Math.ceil(((y1 - y0) / 2) * T.height) + 3
      );
      this.stir(p, v.setFromMatrixPosition(this.eye.matrixWorld), near, dt);
      gl.setRenderTarget(T);
      gl.clear();
      gl.render(p.beyond.scene, this.eye);
    }
    gl.setRenderTarget(null);
  }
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
    const g = chunk(pw - 0.012, h - 0.02, 0.09, 0.014, 0.012, i * 9, 2, 9, 1);
    arched(g, x, pw, h);
    w.add(g, at(x, h / 2 + 0.01, 0), grainy(vary(paint(tones[i % tones.length]!), r, 0.16), 1));
  }
  for (const y of [0.42, 1.62]) {
    m.add(chunk(1.46, 0.085, 0.03, 0.012, 0.012, y, 8, 1, 1), at(-0.06, y, 0.055), vary(iron, r));
    for (let i = 0; i < 6; i++)
      m.add(new SphereGeometry(0.024, 7, 5), at(-0.68 + i * 0.25, y, 0.072), iron);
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
    white = paint(0xe9e2d2),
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
          white.clone().multiplyScalar(0.8)
        );
        p.add(chunk(0.38, h - 0.12, 0.04, 0.02, 0, 0, 1, 1, 1), at(x, y, s * 0.038), white);
      }
  const brass = new MeshStandardMaterial({ color: 0xd8a848, metalness: 0.9, roughness: 0.25 });
  const knobs = [-1, 1].map((s) => {
    const k = new Mesh(new SphereGeometry(0.052, 14, 10), brass);
    k.position.set(0.66, 1.0, s * 0.1);
    return k;
  });
  // The front says one thing. The side you see once it is open says the other.
  const inside = note('SHUT', 'the door', '(were you born', 'in a barn)');
  inside.position.z = -0.066;
  inside.rotation.y = Math.PI;
  return [
    new Mesh(p.build([], false), matter({ grain: 0.06, scale: 3, rough: 0.45 })),
    ...knobs,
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
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function board(d: DoorPlan): Group {
  const g = new Group(),
    w = 2.08,
    h = 0.4,
    m = new Mesher();
  m.add(chunk(w, h, 0.07, 0.03, 0.03, d.u, 9, 2, 1), at(0, 0, 0), grainy(paint(0x5a3720), 0));
  const face = new Mesh(m.build([], false), matter({ grain: 0.4, scale: 3.4, rough: 0.8 }));
  face.castShadow = true;
  const t = label(1024, 200, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 112;
    do {
      c.font = `${size}px "Young Serif", Georgia, serif`;
      size -= 2;
    } while (c.measureText(d.title).width > 940);
    c.fillStyle = 'rgba(20,8,4,.75)';
    c.fillText(d.title, 515, 109);
    c.fillStyle = '#ffe3ae';
    c.fillText(d.title, 512, 104);
  });
  const text = new Mesh(
    new PlaneGeometry(w * 0.97, h * 0.97),
    new MeshStandardMaterial({
      map: t,
      transparent: true,
      roughness: 0.6,
      emissiveMap: t,
      emissive: 0xffffff,
      emissiveIntensity: 0.38,
    })
  );
  text.position.z = 0.055;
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
  m.position.set(0.05, 1.62, 0.066);
  m.rotation.z = 0.07;
  return m;
}
