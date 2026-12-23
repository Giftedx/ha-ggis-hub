// What Tattie does. She sleeps by the fire until something is worth getting up for, then keeps him
// company. No drawing in here, no clock and no random numbers: `tattie.ts` draws her.
import { BOUNDS, DOORS, HEARTH, SOLIDS, type DoorPlan } from './plan.ts';
import { HAGGIS, push, type Loose, type Room } from './sim.ts';

/** Where she sleeps: on the end of the rug, out of the way of the neeps. */
export const BED = { x: 1.72, z: -1.72, yaw: -0.85 };
const HIT = 0.32;
/** She sits beside him, where they can both be seen, and this far off from middle to middle. */
const BESIDE = { x: 2.05, z: 0.3 };
/** With her nose at the end he is tied up at. */
const NOSE_AT = 1.72;
/** How far she lets him get before she goes after him. */
const LEAD = 1.2;
const RUN = 4.3;
/** How far her nose reaches, and how hard it pushes a neep. */
const NOSE = 0.5,
  SHOVE = 2;

export type DogNews = 'wuff' | 'step' | 'thump' | 'sniff' | 'lick';

const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const near = (from: number, to: number, rate: number, dt: number): number =>
  to + (from - to) * Math.exp(-rate * dt);

export class Dog {
  x = BED.x;
  y = 0;
  z = BED.z;
  /** Which way she faces: 0 is towards the audience. */
  yaw = BED.yaw;
  speed = 0;
  /** 0 is lying down, 1 is on her feet. */
  up = 0;
  /** 1 is sitting, for as long as she is up. */
  sit = 0;
  /** How hard the tail is going, from 0 to 1. */
  wag = 0;
  /** How far she has run, in strides. */
  stride = 0;
  /** What she is looking at. */
  look = { x: 0, z: 9 };
  /** What has happened since anybody asked. */
  news: DogNews[] = [];

  private asleep = true;
  /** In bed, and not only on the way to it. */
  private abed = true;
  private vy = 0;
  private following = false;
  /** Seconds she has been running at something and got nowhere. */
  private stuck = 0;
  /** Where he was when she could not get to where she wanted to be. She does not try again until he moves. */
  private gaveUp: { x: number; z: number } | null = null;
  private after: Loose | null = null;
  private chased = 0;
  private quiet = 0;
  /** Seconds he has been still, and how many of those she has had her nose at him. */
  private still = 0;
  private nosing = 0;
  private bored = 0;
  private waiting: DoorPlan | null = null;
  private thumps = 0;

  get sleeping(): boolean {
    return this.asleep;
  }
  get sniffing(): boolean {
    return this.nosing > 0;
  }

  /** Something went bump at (x, z). */
  hear(x: number, z: number, force: number): void {
    if (this.asleep && force > 0.9 * Math.hypot(x - this.x, z - this.z)) this.rouse();
  }
  /** Somebody has given her a clap. */
  pat(): void {
    this.rouse();
    this.wag = 1;
    this.bark();
  }
  /** He has gone through a door, or has just come out of it. She was there the whole time. */
  wait(door: DoorPlan, there: boolean): void {
    this.waiting = door;
    this.asleep = false;
    if (!there) return;
    const p = this.post(door);
    this.x = p.x;
    this.z = p.z;
    this.yaw = Math.atan2(door.x - p.x, door.z - p.z);
    this.up = this.sit = 1;
  }
  /** And here he is. */
  welcome(): void {
    this.waiting = null;
    this.wag = 1;
    this.quiet = 0;
    this.bark();
  }

  private rouse(): void {
    this.asleep = false;
    this.bored = 0;
  }
  private bark(): void {
    if (this.quiet > 0) return;
    this.quiet = 1.4;
    this.news.push('wuff');
    this.vy = 1.7;
  }
  /** To one side of a door, so that nobody comes out on top of her. */
  private post(d: DoorPlan): { x: number; z: number } {
    const p = {
      x: d.x + d.wall.nx * 1.15 + d.wall.dx * 1.15 * TO_ONE_SIDE[d.id],
      z: d.z + d.wall.nz * 1.15 + d.wall.dz * 1.15 * TO_ONE_SIDE[d.id],
    };
    // And not in the log basket.
    for (const s of SOLIDS) {
      const hit = push(s, p.x, p.z, HIT + 0.04);
      if (!hit) continue;
      p.x += hit.nx * hit.by;
      p.z += hit.nz * hit.by;
    }
    return p;
  }

  step(dt: number, him: Room): void {
    this.quiet = Math.max(0, this.quiet - dt);
    const dx = him.x - this.x,
      dz = him.z - this.z,
      far = Math.hypot(dx, dz),
      fast = him.speed;
    this.still = fast < 0.4 && him.grounded ? this.still + dt : 0;
    // Going past, that is, and not only fidgeting.
    if (this.asleep && far < 1.7 && fast > 1.3) this.rouse();
    if (this.gaveUp && Math.hypot(him.x - this.gaveUp.x, him.z - this.gaveUp.z) > 0.6)
      this.gaveUp = null;

    // A neep on the run is the best thing there is.
    if (this.after) {
      this.chased += dt;
      const v = Math.hypot(this.after.vx, this.after.vz);
      if (this.after.away > 0 || this.chased > 5 || (v < 0.3 && this.chased > 0.6))
        this.after = null;
    } else if (!this.asleep && !this.waiting) {
      this.after =
        him.loose.find(
          (t) =>
            t.kind === 'neep' &&
            t.away <= 0 &&
            Math.hypot(t.vx, t.vz) > SHOVE + 0.2 &&
            Math.hypot(t.x - this.x, t.z - this.z) < 5
        ) ?? null;
      if (this.after) {
        this.chased = 0;
        this.bark();
      }
    }

    const was = { x: this.x, z: this.z },
      to = this.wants(dt, him, far);
    let pace = 0;
    if (to) {
      const tx = to.x - this.x,
        tz = to.z - this.z,
        d = Math.hypot(tx, tz);
      if (d > to.stop) {
        const turn = wrap(Math.atan2(tx, tz) - this.yaw);
        this.yaw += clamp(turn, -1, 1) * Math.min(1, 9 * dt);
        pace = Math.min(RUN, 1 + (d - to.stop) * 2.2) * Math.max(0, Math.cos(turn));
        this.bored = 0;
        this.abed = false;
      } else to.done();
    }
    // On her feet before she goes anywhere.
    if (this.up < 0.8) pace = 0;
    this.speed = near(this.speed, pace, 8, dt);
    if (this.speed < 0.02) this.speed = 0;
    this.x += Math.sin(this.yaw) * this.speed * dt;
    this.z += Math.cos(this.yaw) * this.speed * dt;
    const strides = Math.floor(this.stride * 2);
    this.stride += (this.speed / 0.62) * dt;
    if (Math.floor(this.stride * 2) > strides && this.y === 0) this.news.push('step');

    this.dodge(him);
    this.fence(him.loose);
    // Squeezed between two things there is nowhere to go but back.
    if (squeezed(this.x, this.z)) [this.x, this.z] = [was.x, was.z];
    // Up against something, she does not run on the spot for long.
    const got = Math.hypot(this.x - was.x, this.z - was.z);
    if (pace > 0.5 && got < 0.3 * this.speed * dt) {
      this.stuck += dt;
      if (this.stuck > 0.4) {
        this.stuck = 1.5;
        this.following = false;
        if (!this.after) this.gaveUp = { x: him.x, z: him.z };
        this.after = null;
      }
    } else this.stuck = Math.max(0, this.stuck - dt);

    // Jumping.
    if (this.vy !== 0) {
      this.vy -= 14 * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y === 0) this.vy = 0;
    }

    const down = this.asleep && this.abed,
      seated = this.speed < 0.1 && this.nosing === 0;
    this.up = near(this.up, down ? 0 : 1, down ? 2.4 : 7, dt);
    this.sit = near(this.sit, seated ? 1 : 0, seated ? 3 : 10, dt);
    const glad = this.asleep ? (far < 1.9 ? 0.5 : 0) : this.waiting ? 0.1 : far < 2 ? 0.75 : 0.3;
    this.wag = near(this.wag, glad, this.wag > glad ? 0.5 : 4, dt);
    // Lying down, the tail hits the floor.
    if (this.asleep && this.wag > 0.3) {
      this.thumps += dt * 3.2;
      if (this.thumps >= 1) {
        this.thumps = 0;
        this.news.push('thump');
      }
    }

    const at = this.after ?? (this.waiting ? this.waiting : him);
    this.look.x = near(this.look.x, at.x, 9, dt);
    this.look.z = near(this.look.z, at.z, 9, dt);
  }

  /** Where she would like to be, and how near to it is near enough. Null: here is fine. */
  private wants(
    dt: number,
    him: Room,
    far: number
  ): { x: number; z: number; stop: number; done: () => void } | null {
    if (this.waiting) {
      const p = this.post(this.waiting),
        door = this.waiting;
      return {
        ...p,
        stop: 0.12,
        done: () => {
          this.face(door.x, door.z, dt);
        },
      };
    }
    const neep = this.after;
    if (neep)
      return {
        x: neep.x,
        z: neep.z,
        stop: neep.r + NOSE,
        // Got it. A shove with the nose, not so hard that the chase could go on for ever.
        done: () => {
          neep.vx = Math.sin(this.yaw) * SHOVE;
          neep.vz = Math.cos(this.yaw) * SHOVE;
        },
      };
    // Asleep, or on the way there.
    if (this.asleep) {
      // He is on her bed, or in the way of it. The floor will do.
      if (this.gaveUp) {
        this.abed = true;
        return null;
      }
      return {
        ...BED,
        stop: 0.15,
        done: () => {
          this.abed = true;
          this.yaw += wrap(BED.yaw - this.yaw) * Math.min(1, 5 * dt);
        },
      };
    }
    const side = this.x < him.x ? -1 : 1,
      by = (x: number, z: number): { x: number; z: number } => ({
        x: clamp(him.x + x * (Math.abs(him.x + side * x) > 7 ? -side : side), -7.3, 7.3),
        z: clamp(him.z + z, -2.5, 3.7),
      });
    const heel = by(BESIDE.x, BESIDE.z);
    if (Math.hypot(heel.x - this.x, heel.z - this.z) > LEAD && this.stuck === 0 && !this.gaveUp)
      this.following = true;
    if (this.following) return { ...heel, stop: 0.2, done: () => (this.following = false) };
    // He has stopped. He does smell awfully good.
    if (this.still > 2.6 && this.still < 7 && far < 3 && !this.gaveUp) {
      const was = this.nosing;
      return {
        ...by(NOSE_AT, 0.05),
        stop: 0.12,
        done: () => {
          this.nosing += dt;
          this.face(him.x, him.z, dt);
          if (was === 0) this.news.push('sniff');
          if (was < 2.2 && this.nosing >= 2.2) this.news.push('lick');
        },
      };
    }
    this.nosing = 0;
    // Half to him and half to whoever is watching.
    this.face(this.x - side, this.z + 1.05, dt);
    this.bored += dt;
    if (this.bored > 14) {
      this.asleep = true;
      this.gaveUp = null;
    }
    return null;
  }

  private face(x: number, z: number, dt: number): void {
    const turn = wrap(Math.atan2(x - this.x, z - this.z) - this.yaw);
    // A look over the shoulder will do for less.
    if (Math.abs(turn) > 0.5) this.yaw += turn * Math.min(1, 4 * dt);
  }

  /** She gets out of his way. He never has to get out of hers. */
  private dodge(him: Room): void {
    if (him.passing) return;
    const dx = this.x - him.x,
      dz = this.z - him.z,
      d = Math.hypot(dx, dz),
      room = HAGGIS.hit + HIT + 0.12;
    if (d >= room) return;
    const [nx, nz] = d > 0 ? [dx / d, dz / d] : [1, 0];
    this.x += nx * (room - d);
    this.z += nz * (room - d);
    if (him.vx * nx + him.vz * nz > 1.6) {
      this.rouse();
      this.bark();
    }
  }
  private fence(loose: readonly Loose[]): void {
    for (const t of loose) {
      if (t.away > 0 || t.y > 0.6) continue;
      const hit = push({ kind: 'round', x: t.x, z: t.z, r: t.r }, this.x, this.z, HIT * 0.8);
      if (!hit) continue;
      this.x += hit.nx * hit.by;
      this.z += hit.nz * hit.by;
    }
    for (const s of SOLIDS) {
      const hit = push(s, this.x, this.z, HIT);
      if (!hit) continue;
      this.x += hit.nx * hit.by;
      this.z += hit.nz * hit.by;
    }
    for (const w of BOUNDS) {
      const out = (this.x - w.ax) * w.nx + (this.z - w.az) * w.nz;
      if (out >= HIT) continue;
      this.x += w.nx * (HIT - out);
      this.z += w.nz * (HIT - out);
    }
    // Not into the fire.
    if (Math.abs(this.x) < HEARTH.half) this.z = Math.max(this.z, HEARTH.front + HIT + 0.15);
  }
}

const squeezed = (x: number, z: number): boolean =>
  SOLIDS.some((s) => push(s, x, z, HIT - 0.06) !== null) ||
  BOUNDS.some((w) => (x - w.ax) * w.nx + (z - w.az) * w.nz < HIT - 0.06);

/** Which side of each door has room for a dog. */
const TO_ONE_SIDE: Record<DoorPlan['id'], number> = {
  'roll-n-haggis': -1,
  'wild-haggis-survivors': 1,
  'just-five-more-minutes': -1,
};
export const doorOf = (id: string | null): DoorPlan | null =>
  DOORS.find((d) => d.id === id) ?? null;
