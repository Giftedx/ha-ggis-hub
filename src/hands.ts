// Keys, pointer and pad: everything somebody can do to the picture itself.
import { Plane, Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { DOORS, type DoorPlan } from './bothy/plan.ts';
import { HAGGIS, type Wish } from './bothy/sim.ts';
import { after, leanOf, level, onward, steers, type Goal } from './bothy/steer.ts';

/** Something in the room that answers when it is clicked. */
export interface Target {
  /** Its middle, now. */
  at: () => Vector3;
  reach: number;
  use: () => void;
  /** How near he has to be, for somebody with no mouse. */
  near: number;
  /** She is always near, so she waits until there is nothing else. */
  last?: boolean;
}
interface House {
  canvas: HTMLElement;
  camera: PerspectiveCamera;
  him: { x: number; z: number };
  targets: readonly Target[];
  /** Nothing in the picture can be used just now. */
  busy: () => boolean;
  /** The book is open, and the keys are for that. */
  reading: () => boolean;
  read: () => void;
  /** The mouse is over this door. */
  point: (door: DoorPlan | null) => void;
  visit: (door: DoorPlan) => void;
  /** He has been sent to a place on the floor. */
  sent: (x: number, z: number) => void;
}

/** A press shorter and stiller than this is a tap. */
const TAP = { ms: 260, px: 14 };

export class Hands {
  goal: Goal | null = null;
  held = false;
  private keys = new Set<string>();
  private hop = false;
  private padHop = false;
  private padUse = false;
  private pointer: number | null = null;
  private ray = new Raycaster();
  private floor = new Plane(new Vector3(0, 1, 0), 0);
  private spot = new Vector3();
  private down = { at: 0, x: 0, y: 0 };
  private finger = { x: 0, y: 0 };
  private wall = new Plane();
  private probe = new Vector3();
  private hit = new Vector3();

  constructor(private house: House) {
    const { canvas } = house;
    addEventListener('keydown', (e) => {
      // A Mac never says that a key was let go if Cmd was down at the time.
      if (e.metaKey) this.letGo();
      if (e.ctrlKey || e.metaKey || e.altKey || house.reading()) return;
      const onButton = e.target instanceof Element && e.target.closest('button, a');
      if (steers(e.code)) {
        this.keys.add(e.code);
        this.goal = null;
        e.preventDefault();
      } else if (e.code === 'Space' && !onButton) {
        if (!e.repeat && !house.busy()) this.hop = true;
        e.preventDefault();
      } else if ((e.code === 'KeyE' || (e.code === 'Enter' && !onButton)) && !e.repeat) {
        this.useNearest();
      } else if (e.code === 'KeyB' && !e.repeat) house.read();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.letGo();
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (house.busy() || house.reading() || this.held || !e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      this.pointer = e.pointerId;
      this.aim(e);
      this.down = { at: performance.now(), x: e.clientX, y: e.clientY };
      this.held = true;
      this.goal = null;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!e.isPrimary) return;
      if (this.held && this.pointer === e.pointerId) this.aim(e);
      else if (e.pointerType === 'mouse' && !house.busy()) {
        // Show what will answer before it is clicked.
        this.aim(e);
        const d = this.doorAt();
        house.point(d);
        canvas.style.cursor = d || this.atHim() || this.targetAt() ? 'pointer' : '';
      }
    });
    canvas.addEventListener('pointerleave', () => {
      house.point(null);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!this.held || this.pointer !== e.pointerId) return;
      this.pointer = null;
      this.held = false;
      const { at, x, y } = this.down;
      if (performance.now() - at > TAP.ms || Math.hypot(e.clientX - x, e.clientY - y) > TAP.px)
        return;
      this.aim(e);
      this.tap();
    });
    const cancel = (e: PointerEvent): void => {
      if (this.pointer !== e.pointerId) return;
      this.pointer = null;
      this.held = false;
    };
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture', cancel);
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
  }

  letGo(): void {
    this.keys.clear();
    this.hop = false;
    this.pointer = null;
    this.held = false;
  }
  /** For keys and pads, which cannot point: whatever he is beside. */
  private useNearest(): void {
    if (this.house.busy()) return;
    const { him, targets, visit } = this.house,
      door = this.nearest(),
      far = (x: number, z: number, near: number): number => Math.hypot(him.x - x, him.z - z) / near;
    let use =
        door &&
        ((): void => {
          visit(door);
        }),
      least = door ? far(door.x, door.z, 2.3) : 1;
    for (const t of targets) {
      const p = t.at(),
        d = far(p.x, p.z, t.near);
      if (d >= least || (t.last && use)) continue;
      use = t.use;
      least = d;
    }
    use?.();
  }
  /** The door he is at, if he is at one. */
  nearest(reach = 2.3): DoorPlan | null {
    const { him } = this.house;
    let best: DoorPlan | null = null;
    for (const d of DOORS) {
      const far = Math.hypot(him.x - d.x, him.z - d.z);
      if (far < reach) [best, reach] = [d, far];
    }
    return best;
  }

  private tap(): void {
    if (this.atHim()) {
      this.hop = true;
      return;
    }
    const target = this.targetAt();
    if (target) {
      target.use();
      return;
    }
    const door = this.doorAt();
    if (door) {
      this.house.visit(door);
      return;
    }
    const { x, z } = this.onFloor();
    this.goal = { x, z, stage: 1, t: 0 };
    this.house.sent(x, z);
  }

  private aim(e: PointerEvent): void {
    this.finger = { x: e.clientX, y: e.clientY };
    this.point();
  }
  private point(): void {
    const { x, y } = this.finger;
    this.ray.setFromCamera(
      new Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2),
      this.house.camera
    );
  }
  /** Where on the floor a finger means, even if it is pointing at a wall. */
  private onFloor(): Vector3 {
    const { spot } = this,
      { ray } = this.ray;
    if (!ray.intersectPlane(this.floor, spot) || spot.z < -5)
      spot.copy(ray.origin).addScaledVector(ray.direction, (-3 - ray.origin.z) / ray.direction.z);
    const within = (v: number, most: number): number => Math.min(most, Math.max(-most, v));
    return spot.set(within(spot.x, 7.4), 0, within(spot.z, 3.4));
  }
  private atHim(): boolean {
    const { x, z } = this.house.him;
    return this.ray.ray.distanceToPoint(this.probe.set(x, HAGGIS.short + 0.15, z)) < 0.85;
  }
  private targetAt(): Target | null {
    return this.house.targets.find((t) => this.ray.ray.distanceToPoint(t.at()) < t.reach) ?? null;
  }
  private doorAt(): DoorPlan | null {
    const { hit, probe, wall } = this;
    return (
      DOORS.find((d) => {
        wall.setFromNormalAndCoplanarPoint(
          probe.set(d.wall.nx, 0, d.wall.nz),
          hit.set(d.x, 1.3, d.z)
        );
        return (
          this.ray.ray.intersectPlane(wall, hit) &&
          Math.abs((hit.x - d.x) * d.wall.dx + (hit.z - d.z) * d.wall.dz) < 1.1 &&
          hit.y > -0.1 &&
          hit.y < 3.3
        );
      }) ?? null
    );
  }

  /** Which way he is wanted to go, now. */
  wish(dt: number): Wish {
    const { him } = this.house;
    let lean = leanOf(this.keys),
      hop = this.hop;
    this.hop = false;
    const pad = firstPad();
    if (pad) {
      const [x = 0, z = 0] = pad.axes,
        pressed = !!pad.buttons[0]?.pressed;
      if (Math.hypot(x, z) > 0.18) {
        lean = { x: lean.x + x, z: lean.z + z };
        this.goal = null;
      }
      hop ||= pressed && !this.padHop;
      this.padHop = pressed;
      const asks = !!pad.buttons[2]?.pressed;
      if (asks && !this.padUse) this.useNearest();
      this.padUse = asks;
    } else {
      this.padHop = this.padUse = false;
    }
    lean = level(lean);
    if (this.held && performance.now() - this.down.at > 110) {
      // The picture follows him, so a finger kept still means somewhere new all the time.
      this.point();
      const { x, z } = this.onFloor();
      lean = after(x - him.x, z - him.z) ?? lean;
    }
    if (this.goal) {
      const [on, left] = onward(this.goal, him.x, him.z, dt);
      this.goal = left;
      lean = on ?? lean;
    }
    return { ...lean, hop };
  }
}

/** The first pad there is. A page inside another may not be allowed to ask. */
export function firstPad(): Gamepad | null {
  try {
    return navigator.getGamepads().find((p) => p?.connected) ?? null;
  } catch {
    return null;
  }
}
