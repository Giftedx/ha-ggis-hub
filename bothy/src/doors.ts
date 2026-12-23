// Three doors. One of them is open, and what you see through it is really there.
import {
  type BufferGeometry, Camera, CanvasTexture, Color, DoubleSide, Group, HalfFloatType, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PointLight, Scene, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { DOOR, DOORS, type DoorPlan } from './plan.ts';
import { Mesher, chunk, clamp, ease, fbm, lerp, matter, noise, paint, rng, smooth, vary } from './kit.ts';
import { at, grainy } from './room.ts';
import { Moor } from './moor.ts';
import { time } from './outside.ts';

const LEAF_Z = -0.24;
export const TIP = 0.225;
/** Where the room stops and the other place starts, in the door's own space. */
export const SILL_Z = -0.4;
const archTop = (x: number): number => DOOR.spring + Math.sqrt(Math.max(0, (DOOR.half - 0.01) ** 2 - x * x));

export class Doors {
  group = new Group();
  frames = new Map<string, Group>();
  moor: Moor;
  private hinge = new Group();
  private swing = 0.42;
  private target: WebGLRenderTarget;
  private window: Mesh;
  private eye = new PerspectiveCamera();
  private size = { value: new Vector2(1, 1) };
  private spill: PointLight;
  private crt: PointLight;
  private crtGlow: MeshBasicMaterial;
  private shudder = new Map<string, number>();
  private leaves = new Map<string, Group>();
  /** How far the other world is tipped down, so its sky shows through a low door seen from above. */
  tip = TIP;

  constructor(quality: number) {
    this.moor = new Moor([3500, 8000, 15000][quality]!);
    this.target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
    for (const d of DOORS) {
      const f = new Group();
      f.position.set(d.x, 0, d.z);
      f.rotation.y = d.yaw;
      this.frames.set(d.id, f);
      this.group.add(f);
      f.add(board(d));
      const leaf = new Group();
      this.leaves.set(d.id, leaf);
      f.add(leaf);
    }
    const wood = matter({ grain: 0.4, scale: 3.4, rough: 0.72 });
    const iron = matter({ grain: 0.3, scale: 14, rough: 0.45, metal: 0.7 });

    /* ---------- Wild Haggis: heather-painted oak, never shut ---------- */
    const wild = this.frames.get('wild-haggis-survivors')!;
    this.hinge.position.set(DOOR.half - 0.02, 0, LEAF_Z + 0.06);
    const [planks, straps] = leaf([0x6d3a72, 0x7c4680, 0x5d3266], 0x2c2523, true);
    for (const m of [new Mesh(planks, wood), new Mesh(straps, iron)]) { m.position.x = -DOOR.half + 0.02; m.castShadow = m.receiveShadow = true; this.hinge.add(m); }
    wild.add(this.hinge);
    const s = new Shape();
    s.moveTo(-DOOR.half - 0.1, -0.05); s.lineTo(DOOR.half + 0.1, -0.05); s.lineTo(DOOR.half + 0.1, DOOR.spring);
    s.absarc(0, DOOR.spring, DOOR.half + 0.1, 0, Math.PI, false);
    this.window = new Mesh(new ShapeGeometry(s, 24), new ShaderMaterial({
      uniforms: { seen: { value: this.target.texture }, size: this.size }, side: DoubleSide,
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D seen; uniform vec2 size; void main() { gl_FragColor = vec4(texture2D(seen, gl_FragCoord.xy / size).rgb, 1.); }',
    }));
    this.window.position.z = SILL_Z;
    wild.add(this.window);
    this.spill = new PointLight(new Color(1, 0.38, 0.42), 16, 6.5, 1.6);
    this.spill.position.set(0.1, 1.25, 0.35);
    wild.add(this.spill);

    /* ---------- Roll 'n' Haggis: a mountain is leaning on it ---------- */
    const roll = this.frames.get('roll-n-haggis')!, rl = this.leaves.get('roll-n-haggis')!;
    const [rp, rs] = leaf([0x9fb2b8, 0x8ba3ad, 0xb1bfc0], 0x39434c, false);
    for (const m of [new Mesh(rp, wood), new Mesh(rs, iron)]) { m.castShadow = m.receiveShadow = true; rl.add(m); }
    rl.position.z = LEAF_Z;
    const cold = new MeshBasicMaterial({ color: new Color(0.7, 1.3, 2.0) });
    leaks(rl, cold);
    roll.add(snow());
    const coldLight = new PointLight(new Color(0.45, 0.75, 1), 1.0, 3.6, 1.5);
    coldLight.position.set(0, 0.35, 0.35);
    roll.add(coldLight);

    /* ---------- Just Five More Minutes: somebody's bedroom door, 2004 ---------- */
    const five = this.frames.get('just-five-more-minutes')!, fl = this.leaves.get('just-five-more-minutes')!;
    fl.position.z = LEAF_Z;
    const p = new Mesher(), white = paint(0xe9e2d2);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const w = (DOOR.half * 2) / n, x = -DOOR.half + w * (i + 0.5), h = archTop(Math.abs(x) + w / 2);
      const g = chunk(w + 0.004, h, 0.06, 0.002, 0, i, 2, 8, 1);
      arched(g, x, w, h);
      p.add(g, at(x, h / 2, 0), white);
    }
    for (const [y, h] of [[0.52, 0.66], [1.48, 0.86]] as const) for (const x of [-0.34, 0.34]) {
      p.add(chunk(0.5, h, 0.03, 0.02, 0, 0, 1, 1, 1), at(x, y, 0.03), white.clone().multiplyScalar(0.8));
      p.add(chunk(0.38, h - 0.12, 0.04, 0.02, 0, 0, 1, 1, 1), at(x, y, 0.038), white);
    }
    const painted = new Mesh(p.build([], false), matter({ grain: 0.06, scale: 3, rough: 0.45 }));
    painted.castShadow = painted.receiveShadow = true;
    const knob = new Mesh(new SphereGeometry(0.052, 14, 10), new MeshStandardMaterial({ color: 0xd8a848, metalness: 0.9, roughness: 0.25 }));
    knob.position.set(-0.66, 1.0, 0.1);
    fl.add(painted, knob, note());
    this.crtGlow = new MeshBasicMaterial({ color: new Color(1, 2, 2) });
    leaks(fl, this.crtGlow, false);
    this.crt = new PointLight(new Color(0.5, 0.95, 1), 5, 4, 1.7);
    this.crt.position.set(0, 0.25, 0.3);
    five.add(this.crt);
  }

  resize(w: number, h: number, scale: number): void {
    this.target.setSize(Math.max(2, Math.round(w * scale)), Math.max(2, Math.round(h * scale)));
    this.size.value.set(w, h);
  }
  chap(id: string): void { this.shudder.set(id, 1); }

  /** Put a camera on the far side in the same place relative to the door. */
  through(eye: Camera, out: PerspectiveCamera): void {
    const f = this.frames.get('wild-haggis-survivors')!;
    f.updateWorldMatrix(true, false);
    out.projectionMatrix.copy((eye as PerspectiveCamera).projectionMatrix);
    out.projectionMatrixInverse.copy((eye as PerspectiveCamera).projectionMatrixInverse);
    out.matrixAutoUpdate = false;
    out.matrix.copy(f.matrixWorld).invert().multiply(eye.matrixWorld);
    out.matrixWorld.copy(out.matrix);
    out.matrixWorldInverse.copy(out.matrix).invert();
    out.matrixWorldNeedsUpdate = false;
  }

  update(dt: number, near: Vector3, entering: boolean): void {
    const d = DOORS.find((q) => q.id === 'wild-haggis-survivors')!;
    const far = Math.hypot(near.x - d.x, near.z - d.z);
    this.swing = ease(this.swing, entering || far < 3.4 ? 1 : 0.6, 3.2, dt);
    this.hinge.rotation.y = this.swing * 1.95;
    this.spill.intensity = lerp(3, 7, this.swing);
    this.moor.world.rotation.x = -this.tip;
    this.moor.world.position.set(0, 0, SILL_Z);
    const t = time.value, f = noise(Math.floor(t * 9), 3) * 0.5 + noise(t * 2, 5) * 0.7;
    this.crt.intensity = 0.3 + f * 0.8;
    this.crtGlow.color.setRGB(0.2 + f * 0.3, 0.5 + f * 0.6, 0.6 + f * 0.6);
    for (const [id, v] of this.shudder) {
      const leafOf = this.leaves.get(id)!, k = v - dt * 2.2;
      leafOf.position.z = LEAF_Z + Math.sin(k * 46) * Math.max(0, k) ** 2 * 0.035;
      if (k <= 0) this.shudder.delete(id); else this.shudder.set(id, k);
    }
  }

  /** Draw the far side, only as much of it as the door shows. */
  render(gl: WebGLRenderer, camera: PerspectiveCamera): void {
    const f = this.frames.get('wild-haggis-survivors')!, v = new Vector3();
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1, behind = false;
    for (const x of [-1, 1]) for (const y of [0, 1]) {
      v.set(x * (DOOR.half + 0.1), y ? DOOR.spring + DOOR.half + 0.1 : -0.05, SILL_Z).applyMatrix4(f.matrixWorld);
      if (v.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.1) behind = true;
      v.project(camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    if (behind) { x0 = y0 = -1; x1 = y1 = 1; }
    x0 = clamp(x0, -1, 1); x1 = clamp(x1, -1, 1); y0 = clamp(y0, -1, 1); y1 = clamp(y1, -1, 1);
    if (x1 - x0 < 0.002 || y1 - y0 < 0.002) return;
    this.through(camera, this.eye);
    const T = this.target;
    T.scissorTest = true;
    T.scissor.set(Math.floor(((x0 + 1) / 2) * T.width) - 1, Math.floor(((y0 + 1) / 2) * T.height) - 1, Math.ceil(((x1 - x0) / 2) * T.width) + 3, Math.ceil(((y1 - y0) / 2) * T.height) + 3);
    this.moor.update(v.setFromMatrixPosition(this.eye.matrixWorld));
    gl.setRenderTarget(T);
    gl.clear();
    gl.render(this.moor.scene, this.eye);
    gl.setRenderTarget(null);
  }
  get scene(): Scene { return this.moor.scene; }
}

/* ------------------------------------------------------------------ */

/** Cut the top of a plank to the curve of the arch. */
function arched(g: BufferGeometry, x: number, w: number, h: number): void {
  const p = g.attributes.position!;
  for (let k = 0; k < p.count; k++) if (p.getY(k) > h / 2 - 0.06) p.setY(k, p.getY(k) + archTop(clamp(x + p.getX(k), x - w / 2, x + w / 2)) - h);
}

function leaf(tones: number[], ironHex: number, ring: boolean) {
  const w = new Mesher(), m = new Mesher(), r = rng(tones[0]!), n = 6, iron = paint(ironHex);
  for (let i = 0; i < n; i++) {
    const pw = (DOOR.half * 2 - 0.02) / n, x = -DOOR.half + 0.01 + pw * (i + 0.5), h = Math.min(archTop(x - pw / 2), archTop(x + pw / 2));
    const g = chunk(pw - 0.012, h - 0.02, 0.09, 0.014, 0.012, i * 9, 2, 9, 1);
    arched(g, x, pw, h);
    w.add(g, at(x, h / 2 + 0.01, 0), grainy(vary(paint(tones[i % tones.length]!), r, 0.16), 1));
  }
  for (const y of [0.42, 1.62]) {
    m.add(chunk(1.46, 0.085, 0.03, 0.012, 0.012, y, 8, 1, 1), at(-0.06, y, 0.055), vary(iron, r));
    for (let i = 0; i < 6; i++) m.add(new SphereGeometry(0.024, 7, 5), at(-0.68 + i * 0.25, y, 0.072), iron);
  }
  if (ring) m.add(new TorusGeometry(0.075, 0.014, 6, 16), at(0.58, 1.05, 0.085, 0, 0.12), paint(0x5a4a3a));
  else m.add(chunk(0.2, 0.26, 0.05, 0.02, 0.01), at(0.55, 1.05, 0.06), iron);
  m.add(chunk(0.13, 0.13, 0.03, 0.03, 0), at(0.58, 1.12, 0.055), iron);
  return [w.build([], true), m.build([], false)] as const;
}

/** Light finding its way round a shut door. */
function leaks(g: Group, mat: MeshBasicMaterial, cracks = true): void {
  const strip = (w: number, h: number, x: number, y: number, z: number, rz = 0): void => { const m = new Mesh(new PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); };
  strip(DOOR.half * 2, 0.045, 0, 0.018, 0.052);
  strip(0.018, 1.6, -DOOR.half + 0.012, 0.82, 0.04);
  if (cracks) { strip(0.009, 1.1, -0.27, 0.9, 0.047, 0.004); strip(0.007, 0.8, 0.272, 1.5, 0.047, -0.003); }
  strip(0.022, 0.04, 0.55, 0.98, 0.089);
}

function snow(): Mesh {
  const m = new Mesher(), white = paint(0xeaf2ff), r = rng(12);
  const h = (x: number, z: number): number => (0.42 * Math.exp(-((x + 0.35) ** 2) * 1.6) * Math.max(0, 1 - z / 0.95) ** 1.5 + (fbm(x * 3, z * 3, 5) - 0.5) * 0.12 + 0.05) * smooth(1, 0.55, Math.hypot((x + 0.1) / 1.12, z / 0.92)) - 0.012;
  const nx = 26, nz = 13;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const p = (a: number, b: number): Vector3 => { const x = -1.15 + (a / nx) * 2.2, z = (b / nz) * 0.93; return new Vector3(x, h(x, z), z - 0.22); };
    m.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), white);
  }
  for (let i = 0; i < 9; i++) { // icicles
    const a = lerp(0.35, 2.8, i / 8), len = lerp(0.12, 0.34, r()), x = Math.cos(a) * (DOOR.half - 0.03), y = DOOR.spring + Math.sin(a) * (DOOR.half - 0.03);
    for (let k = 0; k < 5; k++) { const q = (t: number): Vector3 => new Vector3(x + Math.cos(t) * 0.026, y, 0.06 + Math.sin(t) * 0.026); m.tri(q((k + 1) * 1.257), q(k * 1.257), new Vector3(x, y - len, 0.06), paint(0xcfe6ff)); }
  }
  const o = new Mesh(m.build([], false), new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0x3a5a80, emissiveIntensity: 0.28, side: DoubleSide }));
  o.receiveShadow = true;
  return o;
}

function label(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function board(d: DoorPlan): Group {
  const g = new Group(), w = 2.08, h = 0.4, m = new Mesher();
  m.add(chunk(w, h, 0.07, 0.03, 0.03, d.u, 9, 2, 1), at(0, 0, 0), grainy(paint(0x5a3720), 0));
  const face = new Mesh(m.build([], false), matter({ grain: 0.4, scale: 3.4, rough: 0.8 }));
  face.castShadow = true;
  const t = label(1024, 200, (c) => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    let size = 112;
    do { c.font = `${size}px "Young Serif", Georgia, serif`; size -= 2; } while (c.measureText(d.title).width > 940);
    c.fillStyle = 'rgba(20,8,4,.75)'; c.fillText(d.title, 515, 109);
    c.fillStyle = '#ffe3ae'; c.fillText(d.title, 512, 104);
  });
  const text = new Mesh(new PlaneGeometry(w * 0.97, h * 0.97), new MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.38 }));
  text.position.z = 0.055;
  g.add(face, text);
  g.position.set(0, DOOR.spring + DOOR.half + 0.5, 0.24);
  g.rotation.set(0.12, 0, (d.u % 1 - 0.5) * 0.05);
  return g;
}

function note(): Mesh {
  const t = label(420, 320, (c) => {
    c.fillStyle = '#ffe46b'; c.fillRect(0, 0, 420, 320);
    c.fillStyle = '#2b3a9a'; c.textAlign = 'center';
    c.font = 'bold 78px "Alegreya Sans", sans-serif'; c.fillText('KEEP OUT', 210, 106);
    c.font = '54px "Alegreya Sans", sans-serif'; c.fillText('homework', 210, 178); c.fillText('(actual homework)', 210, 246);
    c.strokeStyle = '#2b3a9a'; c.lineWidth = 5; c.beginPath(); c.moveTo(56, 122); c.lineTo(366, 118); c.stroke();
  });
  const m = new Mesh(new PlaneGeometry(0.5, 0.38), new MeshStandardMaterial({ map: t, roughness: 1 }));
  m.position.set(0.05, 1.62, 0.066);
  m.rotation.z = 0.07;
  return m;
}
