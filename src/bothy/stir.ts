// The things in the room that answer when something is bumped: lanterns swing on their hooks,
// the good plates rattle, and dust gets up off the floor.
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  PlaneGeometry,
  Points,
  type Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Lantern } from './room.ts';

const MOTES = 48;

export class Stir {
  dust: Points;
  /** Where he has been asked to go. */
  spot = new Mesh(
    new PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { k: { value: 1 } },
      vertexShader:
        'varying vec2 u; void main() { u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float k; varying vec2 u; void main() {
        float r = length(u), ring = smoothstep(.075, .0, abs(r - mix(.18, .62, 1. - (1. - k) * (1. - k))));
        gl_FragColor = vec4(1.5, .95, .45, ring * (1. - k) * .8); }`,
    })
  );
  private swings: { l: Lantern; x: number; z: number; vx: number; vz: number }[];
  private plates: { m: Mesh; rest: Quaternion; at: number }[];
  private rattle = 0;
  private motes = Array.from({ length: MOTES }, () => ({ vx: 0, vy: 0, vz: 0, left: 0, span: 1 }));
  private where = new BufferAttribute(new Float32Array(MOTES * 3), 3);
  /** How big and how thick each mote is. */
  private look = new BufferAttribute(new Float32Array(MOTES * 2), 2);
  private next = 0;
  private stirred = false;

  private lurch = 0;
  private lurchV = 0;
  private hung: number;

  constructor(
    lanterns: Lantern[],
    plates: Mesh[],
    private kettle: Mesh
  ) {
    this.hung = kettle.rotation.y;
    this.swings = lanterns.map((l) => ({ l, x: 0, z: 0, vx: 0, vz: 0 }));
    this.plates = plates.map((m, i) => ({ m, rest: m.quaternion.clone(), at: i * 1.7 }));
    const g = new BufferGeometry();
    this.where.setUsage(DynamicDrawUsage);
    this.look.setUsage(DynamicDrawUsage);
    g.setAttribute('position', this.where);
    g.setAttribute('look', this.look);
    this.dust = new Points(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec2 look; varying float a; void main() { a = look.y; vec4 v = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * v; gl_PointSize = look.x * projectionMatrix[1][1] * 420. / -v.z; }`,
        fragmentShader:
          'varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.62, .40, .25, a * pow(max(1. - d, 0.), 1.4)); }',
      })
    );
    this.dust.frustumCulled = false;
    this.dust.visible = false;
    this.dust.renderOrder = 4;
    this.spot.visible = false;
    this.spot.position.y = 0.035;
  }

  /** Something hit something at (x, z). `floor`: he came down on it, so dust comes up. */
  jolt(x: number, z: number, force: number, floor: boolean): void {
    for (const s of this.swings) {
      const p = s.l.hang.position,
        dx = p.x - x,
        dz = p.z - z,
        d = Math.hypot(dx, dz) + 0.01,
        k = Math.min(4, force * (floor ? 0.25 : 0.7) * Math.exp(-d / 2));
      s.vx += (dz / d) * k;
      s.vz -= (dx / d) * k;
    }
    if (floor && force > 3.5) {
      const n = Math.min(14, Math.round(force * 1.8));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5,
          fast = 0.5 + Math.random() * 0.9,
          m = this.motes[this.next]!;
        this.where.setXYZ(this.next, x + Math.cos(a) * 0.45, 0.05, z + Math.sin(a) * 0.32);
        m.vx = Math.cos(a) * fast;
        m.vz = Math.sin(a) * fast;
        m.vy = 0.2 + Math.random() * 0.35;
        m.left = m.span = 0.6 + Math.random() * 0.7;
        this.next = (this.next + 1) % MOTES;
      }
    }
  }
  mark(x: number, z: number): void {
    this.spot.position.x = x;
    this.spot.position.z = z;
    this.spot.material.uniforms.k!.value = 0;
    this.spot.visible = true;
  }
  /** The kettle, when the hearth is knocked. */
  swing(force: number): void {
    this.lurchV += Math.min(4, force * 0.9);
  }
  clatter(force: number): void {
    this.rattle = Math.min(1, this.rattle + force * 0.2);
  }

  update(dt: number, t: number): void {
    for (const s of this.swings) {
      // A pendulum, with a breath of draught from the window to keep it alive.
      s.vx +=
        (-22 * Math.sin(s.x) - 0.9 * s.vx + 0.35 * Math.sin(t * 1.1 + s.l.hang.position.x)) * dt;
      s.vz += (-22 * Math.sin(s.z) - 0.9 * s.vz + 0.2 * Math.sin(t * 0.7)) * dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.l.hang.rotation.set(s.x, 0, s.z);
    }
    this.lurchV += (-30 * this.lurch - 1.1 * this.lurchV) * dt;
    this.lurch += this.lurchV * dt;
    this.kettle.rotation.set(
      this.lurch * 0.5,
      this.hung + Math.sin(t * 0.6) * 0.05,
      this.lurch * 0.3 + Math.sin(t * 1.3) * 0.012
    );
    if (this.spot.visible) {
      const k = this.spot.material.uniforms.k as { value: number };
      k.value += dt * 1.7;
      this.spot.visible = k.value < 1;
    }
    if (this.rattle > 0) {
      this.rattle = Math.max(0, this.rattle - dt * 1.1);
      const k = this.rattle ** 1.5;
      for (const p of this.plates) {
        p.m.quaternion.copy(p.rest);
        p.m.rotateX(Math.sin(t * 41 + p.at * 3) * 0.1 * k);
        p.m.rotateY(Math.sin(t * 23 + p.at) * 0.3 * k);
      }
    }
    const live = this.motes.some((m) => m.left > 0);
    this.motes.forEach((m, i) => {
      if (m.left <= 0) return;
      m.left = Math.max(0, m.left - dt);
      const slow = Math.exp(-3 * dt),
        k = m.left / m.span;
      m.vx *= slow;
      m.vz *= slow;
      m.vy *= slow;
      this.where.setXYZ(
        i,
        this.where.getX(i) + m.vx * dt,
        this.where.getY(i) + m.vy * dt,
        this.where.getZ(i) + m.vz * dt
      );
      this.look.setXY(i, 0.35 + (1 - k) * 0.75, 0.3 * k * Math.min(1, (1 - k) * 8));
    });
    if (live || this.stirred) this.where.needsUpdate = this.look.needsUpdate = true;
    this.dust.visible = live;
    this.stirred = live;
  }

  /** Where a lantern's light comes from: just in front of its flame. */
  static readonly GLOW = new Vector3(0, -0.39, 0.2);
}
