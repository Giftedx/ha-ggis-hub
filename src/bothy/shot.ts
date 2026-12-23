// The camera: the opening, following him about the room, and going with him through a door.
// Where the room is best seen from is worked out in view.ts; this only takes it there.
import { Vector3, type PerspectiveCamera } from 'three';
import type { Portal } from './doors.ts';
import { SILL_Z } from './doors.ts';
import { clamp, ease, lerp, smooth } from './kit.ts';
import type { DoorPlan } from './plan.ts';
import type { Room } from './sim.ts';
import { openingAt, openingSecs, viewOf } from './view.ts';

/** How long it takes to go through a door, in seconds: with the camera going too, and without. */
const PASSAGE = { full: 3.1, calm: 0.9 };

/** A place in front of a door: along its wall, up, and out from it. */
const local = (d: DoorPlan, [u, y, n]: readonly [number, number, number]): Vector3 =>
  new Vector3(d.x + d.wall.dx * u + d.wall.nx * n, y, d.z + d.wall.dz * u + d.wall.nz * n);

export class Shot {
  readonly eye = new Vector3(0, 3.1, 12.4);
  readonly gaze = new Vector3(0, 1.8, -2);
  /** How far through the opening it is; 1 once it is over. */
  opening = 1;
  /** Somebody would like to be there already. */
  hurry = false;
  private from = new Vector3();
  private look = new Vector3();
  private there = new Vector3();
  private aim = new Vector3();
  private t = 0;

  constructor(
    private camera: PerspectiveCamera,
    /** Whoever is looking has asked for less motion. */
    private calm: boolean
  ) {}

  /** Straight to where he is, with no gliding over. */
  cut(x: number): void {
    this.eye.set(x * 0.3, 3.1, 12.4);
    this.gaze.set(x * 0.2, 1.8, -2);
  }

  /** Him, in the room. Returns how many doors the opening still wants shut. */
  room(room: Room, aspect: number, dt: number, now: number, hurry: boolean, snap = false): number {
    const { camera, eye, gaze, there, aim } = this;
    let view = viewOf(room.x, room.y, room.z, aspect),
      shut = 0;
    if (this.opening < 1) {
      // Anyone in a hurry can be: it is over in a second once they touch something.
      this.opening = Math.min(1, this.opening + dt / (hurry ? 1.1 : openingSecs(aspect)));
      ({ view, shut } = openingAt(this.opening, room.x, room.y, room.z, aspect));
      snap = true;
    }
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    there.fromArray(view.eye);
    aim.fromArray(view.gaze);
    if (!this.calm) {
      there.x += Math.sin(now * 0.23) * 0.07;
      there.y += Math.sin(now * 0.31) * 0.035;
    }
    const k = snap ? 1 : 1 - Math.exp(-3.2 * dt);
    eye.lerp(there, k);
    gaze.lerp(aim, k);
    camera.position.copy(eye);
    camera.lookAt(gaze);
    return shut;
  }

  /** He has gone in at a door, and the camera goes after him from where it is. */
  follow(): void {
    this.t = 0;
    this.hurry = false;
    this.from.copy(this.eye);
    this.look.copy(this.gaze);
  }

  /** On through the door. Returns how far through they are, from 0 to 1. */
  through(way: Portal, room: Room, aspect: number, dt: number): number {
    const { plan: d, beyond } = way,
      { camera, calm, aim } = this;
    if (this.hurry) dt *= 2.6;
    this.t += dt;
    const t = clamp(this.t / (calm ? PASSAGE.calm : PASSAGE.full));
    way.tip = lerp(beyond.tip, 0, smooth(0.25, 0.85, t));
    onward(way, room, dt);
    if (calm) {
      camera.position.copy(this.from);
      camera.lookAt(this.look);
      return t;
    }
    const e = t * t * (3 - 2 * t),
      { shots } = beyond;
    bez(
      this.from,
      shots.from.map((s) => local(d, s)),
      e,
      camera.position
    );
    bez(
      this.look,
      shots.to.map((s) => local(d, s)),
      Math.min(1, e * 1.12),
      aim
    );
    camera.lookAt(aim);
    camera.fov = ease(camera.fov, aspect < 0.8 ? shots.fov + 16 : shots.fov, 1.6, dt);
    camera.updateProjectionMatrix();
    return t;
  }
}

/** He keeps rolling, over the sill and on into the place. */
function onward(way: Portal, room: Room, dt: number): void {
  const { plan: d, beyond } = way,
    { walk, ground, lift } = beyond,
    { dx, dz, nx, nz } = d.wall;
  const n = (room.x - d.x) * nx + (room.z - d.z) * nz,
    u = (room.x - d.x) * dx + (room.z - d.z) * dz;
  const du = (n > -0.6 ? 0 : walk.u) - u,
    dn = walk.n - n,
    far = Math.hypot(du, dn),
    go = far > 0.4 ? clamp(far / 2.5, 0.2, 0.68) / far : 0;
  room.step(dt, { x: (du * dx + dn * nx) * go, z: (du * dz + dn * nz) * go, hop: false });
  if (n > -0.7) {
    // Into the middle of the doorway, not the side of it.
    const over = -u * Math.min(1, dt * 7);
    room.x += dx * over;
    room.z += dz * over;
  }
  if (n < SILL_Z) {
    const z = n - SILL_Z;
    room.y = ground(u, z) * Math.cos(way.tip) + z * Math.sin(way.tip) + lift * smooth(0, -2, z);
  }
}

/** Along a bend from `a`, by way of the first two of `to`, to the third. */
function bez(a: Vector3, to: Vector3[], t: number, out: Vector3): void {
  const s = 1 - t;
  out
    .copy(a)
    .multiplyScalar(s * s * s)
    .addScaledVector(to[0]!, 3 * s * s * t)
    .addScaledVector(to[1]!, 3 * s * t * t)
    .addScaledVector(to[2]!, t * t * t);
}
