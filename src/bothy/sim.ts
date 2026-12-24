// The room's physics: one haggis, some neeps and a curling stone. No rendering in here.
//
// The haggis is an egg lying on its side. It can only roll about its long axis, so to go
// somewhere it first has to swing round until that axis lies across the way it wants to go.
// It is bottom-heavy: left alone it rocks back and forth and comes to rest right way up.
import {
  BOUNDS,
  DOOR,
  DOORS,
  HEARTH,
  HOUSE,
  NOOK,
  SOLIDS,
  type DoorPlan,
  type Shape,
  type Solid,
  type Wall,
} from './plan.ts';

/** What a loose thing may roll up against. */
const THINGS = [...SOLIDS, NOOK],
  STILL = [...BOUNDS, ...THINGS];

export const HAGGIS = { long: 0.74, short: 0.5, hit: 0.56 };
const GRAVITY = 17;
const TAU = Math.PI * 2;
/** Seconds alone before he gets restless. */
const FIDGET = 17;

export interface Wish {
  x: number;
  z: number;
  hop: boolean;
}

export interface Loose {
  kind: 'neep' | 'stone';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  mass: number;
  /** Rolling, kept as an orientation quaternion. */
  q: [number, number, number, number];
  /** Seconds left before a burnt neep is replaced. */
  away: number;
  homeX: number;
  homeZ: number;
  /** It has come to rest, and has been looked at to see whether he can get behind it. */
  lying?: boolean;
  /** He cannot, so it is on its way out of its corner. */
  rolling?: boolean;
}

export type Happening =
  | { kind: 'hop' }
  | { kind: 'land'; force: number }
  | { kind: 'bump'; force: number; what: Solid['is'] | 'wall' }
  | { kind: 'chap'; door: DoorPlan }
  | { kind: 'knock'; what: Loose['kind'] | 'both'; force: number }
  /** A stone he sent has come to rest in the house: 0 is the button, 3 is the edge. */
  | { kind: 'house'; ring: number }
  | { kind: 'burn' }
  | { kind: 'hot' }
  | { kind: 'enter'; door: DoorPlan };

const wrap = (a: number): number => a - TAU * Math.round(a / TAU);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export class Room {
  x = 0;
  y = 0;
  z = 1.5;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Direction of the long axis: 0 means it lies left to right and the name faces the audience. */
  yaw = 0;
  yawV = 0;
  /** Angle rolled about the long axis; 0 is name-outwards. */
  roll = 0;
  /** Vertical squash: 1 is at rest, below 1 is flattened. */
  squash = 1;
  squashV = 0;
  grounded = true;
  idle = 0;
  loose: Loose[] = [];
  happenings: Happening[] = [];
  /** Doors that will let you through. */
  open = new Set<string>(DOORS.filter((d) => d.route !== null).map((d) => d.id));
  /** On his way through a door: walls and furniture no longer apply. */
  passing = false;
  private quiet = 0;
  private thrown = false;
  /** How fast he was rolling, and which way, a moment ago. */
  private along = 0;
  /** Nobody is pushing, and he has gone from rolling one way to rolling the other. */
  private rocking = false;

  constructor() {
    const neep = (x: number, z: number): Loose => ({
      kind: 'neep',
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      r: 0.23,
      mass: 0.35,
      q: [0, 0, 0, 1],
      away: 0,
      homeX: x,
      homeZ: z,
    });
    this.loose = [
      neep(-3.3, -1.7),
      neep(3.4, 0.6),
      neep(4.1, 1.3),
      neep(-5.4, 1.9),
      {
        kind: 'stone',
        x: -2.4,
        y: 0,
        z: 2.5,
        vx: 0,
        vy: 0,
        vz: 0,
        r: 0.36,
        mass: 1.6,
        q: [0, 0, 0, 1],
        away: 0,
        homeX: -2.4,
        homeZ: 2.5,
      },
    ];
  }

  /** Where everything is lying, for a room that has to be put back the way it was. */
  get lying(): string {
    return this.loose
      .map((t) => (t.away > 0 ? [t.homeX, t.homeZ, 0, 0, 0, 1] : [t.x, t.z, ...t.q]))
      .map((spot) => spot.map((n) => n.toFixed(3)).join())
      .join(' ');
  }

  /** Puts everything back where it was lying. Anything that could not have been there goes home. */
  putBack(lying: string): void {
    const spots = lying.split(' ').map((spot) => spot.split(',').map(Number));
    if (spots.length !== this.loose.length) return;
    this.loose.forEach((t, i) => {
      const [x, z, ...q] = spots[i] as [number, number, ...number[]];
      if (q.length !== 4 || !(Math.abs(Math.hypot(...q) - 1) < 0.1)) return;
      const grate = Math.abs(x) < HEARTH.mouth && Math.abs(z - HEARTH.front) < 0.4;
      // Comes out false for anything that is not a number as well.
      const inside = BOUNDS.every((w) => (x - w.ax) * w.nx + (z - w.az) * w.nz > t.r / 2);
      if (inside || grate) Object.assign(t, { x, z, q });
    });
    this.things(0); // Nothing may be left halfway into a wall.
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  step(dt: number, wish: Wish): void {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < n; i++) this.tick(dt / n, wish, i === 0 && wish.hop);
  }

  private tick(dt: number, wish: Wish, hop: boolean): void {
    this.quiet = Math.max(0, this.quiet - dt);
    const want = Math.min(1, Math.hypot(wish.x, wish.z));
    const before = this.idle;
    this.idle = want > 0.05 || !this.grounded ? 0 : this.idle + dt;
    // Left to himself he fidgets now and then: a nudge one way, and next time the other.
    const turn = Math.floor(this.idle / FIDGET);
    if (turn > Math.floor(before / FIDGET)) {
      const nudge = turn % 2 ? 1.25 : -1.25;
      this.vx += Math.sin(this.yaw) * nudge;
      this.vz += Math.cos(this.yaw) * nudge;
    }

    // Which way is forwards for a body that lies along `yaw`.
    const fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw);
    let along = this.vx * fx + this.vz * fz;
    let across = this.vx * fz - this.vz * fx;

    if (want > 0.05) {
      // Swing round to whichever end of the axis is nearer, then roll.
      const aim = Math.atan2(wish.x, wish.z);
      let turn = wrap(aim - this.yaw);
      if (Math.abs(turn) > Math.PI / 2) turn = wrap(turn + Math.PI);
      this.yawV += (turn * 150 - this.yawV * 19) * dt;
      const ux = wish.x / Math.hypot(wish.x, wish.z),
        uz = wish.z / Math.hypot(wish.x, wish.z);
      const grip = this.grounded ? 1 : 0.3;
      const top = 6.4 * want;
      // Push towards the wanted speed as one shove, not one per axis, or leaning on an
      // angled wall would slide him along it.
      const ex = ux * top - this.vx,
        ez = uz * top - this.vz,
        push = (18.75 * grip * dt) / Math.max(1, Math.hypot(ex, ez));
      this.vx += ex * push;
      this.vz += ez * push;
      along = this.vx * fx + this.vz * fz;
    } else if (this.grounded) {
      // Gravity on a bottom-heavy egg, plus a bit of friction. The rocking is real:
      // the body travels as it rocks, because it is rolling without slipping.
      const slow = Math.abs(along) < 2.2 ? 1 : 0;
      along += -Math.sin(this.roll) * 5.2 * slow * dt;
      along *= Math.exp(-(slow ? 1.5 : 1.9) * dt);
      across *= Math.exp(-7 * dt);
      const face = this.speed < 1.6 ? wrap(-this.yaw) * 13 : 0;
      this.yawV += (face - this.yawV * 5.2) * dt;
      this.vx = along * fx + across * fz;
      this.vz = along * fz - across * fx;
    }
    if (want > 0.05) this.rocking = false;
    else if (along * this.along < 0) this.rocking = true;
    this.along = along;
    this.yaw += this.yawV * dt;
    if (this.grounded) this.roll += (along / HAGGIS.short) * dt;
    // Leaning on a wall it would stick half over, so let it slip the last of the way.
    if (this.idle > 0.6) this.roll -= Math.sin(this.roll) * 1.1 * dt;
    if (!this.grounded) this.roll += (along / HAGGIS.short) * dt * 0.8;

    if (hop && this.grounded) {
      this.vy = 6.1;
      this.grounded = false;
      this.squashV += 5;
      this.happenings.push({ kind: 'hop' });
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        const force = -this.vy;
        this.y = 0;
        this.grounded = true;
        this.squashV -= force * 1.15;
        this.vy = 0;
        this.happenings.push({ kind: 'land', force });
      }
    }
    this.squashV += ((1 - this.squash) * 260 - this.squashV * 13) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, 0.55, 1.4);

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    if (this.passing) return;
    this.walls(want > 0.3 ? wish : null);
    this.solids();
    this.things(dt);
  }

  /** The door whose opening the point (x, z) is squarely in front of, if any. */
  static doorAt(x: number, z: number, reach: number): DoorPlan | null {
    for (const d of DOORS) {
      const px = x - d.x,
        pz = z - d.z;
      const out = px * d.wall.nx + pz * d.wall.nz;
      const side = Math.abs(px * d.wall.dx + pz * d.wall.dz);
      if (side < DOOR.half && out < reach) return d;
    }
    return null;
  }

  private bump(force: number, what: Solid['is'] | 'wall'): void {
    if (force < 1.2 || this.quiet > 0) return;
    this.quiet = 0.3;
    this.squashV += force * 0.55;
    this.happenings.push({ kind: 'bump', force, what });
  }

  private walls(wish: Wish | null): void {
    const r = HAGGIS.hit;
    for (const w of BOUNDS) {
      const out = (this.x - w.ax) * w.nx + (this.z - w.az) * w.nz;
      if (out >= r) continue;
      const d = Room.doorAt(this.x, this.z, r + 0.02);
      if (d !== null && d.wall === w) {
        const inward = wish !== null && wish.x * w.nx + wish.z * w.nz < -0.25;
        if (this.open.has(d.id)) {
          // He rocks as he comes to rest. That may take him up to a door, but not in at it.
          if (inward || (!this.rocking && this.vx * w.nx + this.vz * w.nz < -1.5)) {
            this.passing = true;
            this.happenings.push({ kind: 'enter', door: d });
            return;
          }
        } else if (this.quiet <= 0 && this.vx * w.nx + this.vz * w.nz < -1.3) {
          this.quiet = 1.5;
          this.happenings.push({ kind: 'chap', door: d });
        }
      }
      const into = this.vx * w.nx + this.vz * w.nz;
      this.x += w.nx * (r - out);
      this.z += w.nz * (r - out);
      if (into < 0) {
        this.vx -= w.nx * into * 1.35;
        this.vz -= w.nz * into * 1.35;
        this.bump(-into, 'wall');
      }
    }
  }

  private solids(): void {
    for (const s of SOLIDS) {
      const hit = putOut(this, s, HAGGIS.hit);
      if (hit === null) continue;
      const into = this.vx * hit.nx + this.vz * hit.nz;
      if (into < 0) {
        this.vx -= hit.nx * into * 1.35;
        this.vz -= hit.nz * into * 1.35;
        this.bump(-into, s.is);
      }
    }
    // The fire itself. No.
    const edge = HEARTH.front + HAGGIS.hit * 0.9;
    if (this.z < edge && Math.abs(this.x) < HEARTH.mouth) {
      if (this.vz < -0.8 && this.quiet <= 0) {
        this.quiet = 1;
        this.happenings.push({ kind: 'hot' });
      }
      this.z = edge;
      this.vz = Math.max(this.vz, 2.6);
    }
  }

  private things(dt: number): void {
    const was = this.loose.map((t) =>
      t.away > 0 ? { x: t.homeX, z: t.homeZ } : { x: t.x, z: t.z }
    );
    for (const [i, t] of this.loose.entries()) {
      if (t.away > 0) {
        t.away -= dt;
        if (t.away <= 0) {
          t.away = 0;
          t.x = t.homeX;
          t.z = t.homeZ;
          t.y = 4.2;
          t.vx = t.vy = t.vz = 0;
        }
        continue;
      }
      const slide = t.kind === 'stone' ? 0.55 : 1.05;
      const v = Math.hypot(t.vx, t.vz);
      if (t.y <= 0.001 && v > 0) {
        const left = Math.max(0, v - slide * (t.kind === 'stone' ? 1 : 0.55 + v * 0.4) * dt) / v;
        t.vx *= left;
        t.vz *= left;
      } else if (t.kind === 'stone' && this.thrown) {
        this.thrown = false;
        const off = Math.hypot(t.x - HOUSE.x, t.z - HOUSE.z),
          ring = HOUSE.rings.findIndex((r) => off < r);
        // As in the real thing, touching the edge counts.
        if (off < HOUSE.rings[3] + t.r)
          this.happenings.push({ kind: 'house', ring: ring < 0 ? 3 : ring });
      }
      this.outOfCorner(t, v, dt);
      t.vy -= GRAVITY * dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.z += t.vz * dt;
      if (t.y < 0) {
        if (t.vy < -1.4) this.happenings.push({ kind: 'knock', what: t.kind, force: -t.vy * 0.5 });
        t.y = 0;
        t.vy = t.vy < -1.4 ? -t.vy * (t.kind === 'neep' ? 0.42 : 0.12) : 0;
      }
      spin(t, dt);

      // A neep that goes in the fire feeds it.
      const mouth = Math.abs(t.x) < HEARTH.mouth,
        fire = t.kind === 'neep' && t.z < HEARTH.front - 0.05 && mouth;
      if (fire && t.z < HEARTH.front - 0.4) {
        t.away = 5;
        this.happenings.push({ kind: 'burn' });
        continue;
      }
      for (const s of fire ? THINGS : STILL) this.bounce(t, push(s, t.x, t.z, t.r));
      if (t.kind === 'stone' && t.z < HEARTH.front + t.r && Math.abs(t.x) < HEARTH.mouth)
        this.bounce(t, { nx: 0, nz: 1, by: HEARTH.front + t.r - t.z });

      // Two of them in one corner do not hold each other there.
      if (t.rolling && this.sunk(t.x, t.z, t) <= 0.01) was[i] = { x: t.x, z: t.z };

      const [nx, nz, gap] = towards(t.x - this.x, t.z - this.z),
        near = HAGGIS.hit + t.r;
      if (gap < near && Math.abs(t.y - this.y) < 0.6) {
        const rel = (this.vx - t.vx) * nx + (this.vz - t.vz) * nz;
        t.x += nx * (near - gap);
        t.z += nz * (near - gap);
        if (rel > 0) {
          const mine = 1,
            j = (rel * 1.5) / (1 / mine + 1 / t.mass);
          t.vx += (nx * j) / t.mass;
          t.vz += (nz * j) / t.mass;
          this.vx -= nx * j;
          this.vz -= nz * j;
          if (t.kind === 'neep' && rel > 1.5) t.vy = Math.min(3.8, rel * 0.6);
          if (t.kind === 'stone' && rel > 0.7) this.thrown = true;
          if (rel > 0.7) this.happenings.push({ kind: 'knock', what: t.kind, force: rel });
        }
      }
    }
    for (let i = 0; i < this.loose.length; i++) {
      for (let j = i + 1; j < this.loose.length; j++) {
        const a = this.loose[i]!,
          b = this.loose[j]!;
        if (a.away > 0 || b.away > 0) continue;
        const [nx, nz, gap] = towards(b.x - a.x, b.z - a.z),
          near = a.r + b.r;
        if (gap >= near || Math.abs(a.y - b.y) > near) continue;
        const m = a.mass + b.mass;
        a.x -= nx * (near - gap) * (b.mass / m);
        a.z -= nz * (near - gap) * (b.mass / m);
        b.x += nx * (near - gap) * (a.mass / m);
        b.z += nz * (near - gap) * (a.mass / m);
        const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (rel <= 0) continue;
        const k = (rel * 1.8) / (1 / a.mass + 1 / b.mass);
        a.vx -= (nx * k) / a.mass;
        a.vz -= (nz * k) / a.mass;
        b.vx += (nx * k) / b.mass;
        b.vz += (nz * k) / b.mass;
        if (rel > 0.5) this.happenings.push({ kind: 'knock', what: 'both', force: rel });
      }
    }
    // Pushed by him or by each other, they go nowhere that they do not fit. Then nor does he.
    for (const [i, t] of this.loose.entries()) {
      if (t.away > 0) continue;
      const { x, z } = was[i]!;
      const moved = t.x !== x || t.z !== z;
      if (moved && this.sunk(t.x, t.z, t) > Math.max(0.01, this.sunk(x, z, t))) {
        t.x = x;
        t.z = z;
        if (!t.rolling) t.vx = t.vz = 0;
      }
      const [nx, nz, gap] = towards(t.x - this.x, t.z - this.z),
        near = HAGGIS.hit + t.r;
      if (gap > near - 0.001 || Math.abs(t.y - this.y) >= 0.6) continue;
      const into = Math.max(0, this.vx * nx + this.vz * nz);
      this.vx -= nx * into;
      this.vz -= nz * into;
      // Straight back out of it. With something behind him, round it to the nearest place he fits.
      for (let turn = 0; turn < 3.2; turn += 0.05) {
        const spot = [turn, -turn]
          .map((by) => Math.atan2(-nz, -nx) + by)
          .map((way) => [t.x + Math.cos(way) * near, t.z + Math.sin(way) * near] as const)
          .find(([x, z]) => this.sunk(x, z) <= 0.01);
        if (spot === undefined) continue;
        [this.x, this.z] = spot;
        break;
      }
    }
  }

  /**
   * The old floor dips towards the middle of the room. A thing that he cannot get behind would lie
   * where it is for good, so once he is out of its way it rolls to where he can.
   */
  private outOfCorner(t: Loose, v: number, dt: number): void {
    const his = Math.hypot(t.x - this.x, t.z - this.z) < HAGGIS.hit + t.r + 0.25;
    if (his || (v > 0 && !t.rolling)) t.lying = t.rolling = false;
    else if (t.rolling || (!t.lying && t.y === 0)) {
      t.lying = true;
      t.rolling = this.cornered(t);
    }
    if (!t.rolling) return;
    // Away from all that is near it, and towards the middle.
    const [mx, mz] = towards(-t.x, 1 - t.z),
      way = { x: mx * 0.2, z: mz * 0.2 };
    for (const s of STILL) {
      const hit = push(s, t.x, t.z, t.r + 0.6);
      way.x += hit ? hit.nx * hit.by : 0;
      way.z += hit ? hit.nz * hit.by : 0;
    }
    const [nx, nz] = towards(way.x, way.z),
      k = Math.min(1, 2.5 * dt);
    t.vx += (nx - t.vx) * k;
    t.vz += (nz - t.vz) * k;
  }
  /** Wherever he fits beside it, he cannot push it towards the middle of the room. */
  private cornered(t: Loose): boolean {
    const near = HAGGIS.hit + t.r + 0.02,
      [mx, mz] = towards(-t.x, 1 - t.z);
    return WAYS.every(([nx, nz]) => {
      if (this.sunk(t.x - nx * near, t.z - nz * near) > 0.01) return true;
      // It slides along whatever it is up against.
      const p = { x: t.x + nx * 0.2, z: t.z + nz * 0.2 };
      for (const s of [...STILL, ...STILL]) putOut(p, s, t.r);
      return (p.x - t.x) * mx + (p.z - t.z) * mz < 0.1;
    });
  }

  /** How far he, or a loose thing, would be into a wall or something solid at (x, z). */
  private sunk(x: number, z: number, t?: Loose): number {
    const r = t?.r ?? HAGGIS.hit,
      door = t === undefined ? null : Room.doorAt(x, z, r),
      mouth = t !== undefined && Math.abs(x) < HEARTH.mouth;
    // An open door is not a wall, and a neep may go in the fire.
    const walls =
      mouth && t.kind === 'neep' && z < HEARTH.front - 0.05
        ? []
        : BOUNDS.filter((w) => door?.wall !== w || !this.open.has(door.id));
    return Math.max(
      mouth && t.kind === 'stone' ? HEARTH.front + r - z : 0,
      ...[...walls, ...(t ? THINGS : SOLIDS)].map((s) => push(s, x, z, r)?.by ?? 0)
    );
  }

  private bounce(t: Loose, hit: Hit | null): void {
    if (hit === null) return;
    const { nx, nz, by } = hit;
    t.x += nx * by;
    t.z += nz * by;
    const into = t.vx * nx + t.vz * nz;
    if (into >= 0) return;
    t.vx -= nx * into * 1.6;
    t.vz -= nz * into * 1.6;
    if (into < -0.8) this.happenings.push({ kind: 'knock', what: t.kind, force: -into });
  }
}

/** Which way something lies, and how far. Two things in one place still need a way apart. */
function towards(dx: number, dz: number): [nx: number, nz: number, far: number] {
  const far = Math.hypot(dx, dz);
  return far > 0 ? [dx / far, dz / far, far] : [1, 0, 0];
}

const WAYS = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * TAU;
  return [Math.cos(a), Math.sin(a)] as const;
});

export interface Hit {
  nx: number;
  nz: number;
  by: number;
}
/** Put something back beside what it is partly in, and say which way that was. */
export function putOut(p: { x: number; z: number }, s: Shape | Wall, r: number): Hit | null {
  const hit = push(s, p.x, p.z, r);
  if (hit === null) return null;
  p.x += hit.nx * hit.by;
  p.z += hit.nz * hit.by;
  return hit;
}
/** Push a circle out of something solid. */
export function push(s: Shape | Wall, x: number, z: number, r: number): Hit | null {
  if ('len' in s) {
    const by = r - (x - s.ax) * s.nx - (z - s.az) * s.nz;
    return by > 0 ? { nx: s.nx, nz: s.nz, by } : null;
  }
  const dx = x - s.x,
    dz = z - s.z;
  if (s.kind === 'round') {
    const [nx, nz, d] = towards(dx, dz);
    return d < s.r + r ? { nx, nz, by: s.r + r - d } : null;
  }
  const c = Math.cos(s.yaw),
    n = Math.sin(s.yaw);
  const lx = dx * c - dz * n,
    lz = dx * n + dz * c;
  const qx = clamp(lx, -s.hx, s.hx),
    qz = clamp(lz, -s.hz, s.hz);
  let ox = lx - qx,
    oz = lz - qz,
    d = Math.hypot(ox, oz),
    by = r - d;
  if (d >= r) return null;
  if (d < 1e-6) {
    // Centre is inside: leave by the nearest side.
    if (s.hx - Math.abs(lx) < s.hz - Math.abs(lz)) {
      ox = Math.sign(lx) || 1;
      oz = 0;
      by = r + s.hx - Math.abs(lx);
    } else {
      ox = 0;
      oz = Math.sign(lz) || 1;
      by = r + s.hz - Math.abs(lz);
    }
    d = 1;
  }
  ox /= d;
  oz /= d;
  return { nx: ox * c + oz * n, nz: -ox * n + oz * c, by };
}

function spin(t: Loose, dt: number): void {
  if (t.kind === 'stone') {
    // Curling stones turn slowly about the vertical as they run.
    const a = Math.min(1.4, Math.hypot(t.vx, t.vz)) * dt * 0.5;
    t.q = mul([0, Math.sin(a), 0, Math.cos(a)], t.q);
    return;
  }
  const v = Math.hypot(t.vx, t.vz);
  if (v < 1e-3) return;
  const a = (v / t.r) * dt * 0.5,
    s = Math.sin(a);
  t.q = mul([(t.vz / v) * s, 0, (-t.vx / v) * s, Math.cos(a)], t.q);
}

function mul(a: Loose['q'], b: Loose['q']): Loose['q'] {
  const [ax, ay, az, aw] = a,
    [bx, by, bz, bw] = b;
  const q: Loose['q'] = [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
