// What every place on the far side of a door has to provide.
import type { Color, Group, Scene, Vector3 } from 'three';

/** A point in a door's own space: along the wall, up, and out into the bothy (so beyond is negative). */
export type Spot = readonly [u: number, y: number, n: number];

export interface Beyond {
  scene: Scene;
  /** Everything except whoever came through the door. */
  world: Group;
  /** How far the place is tipped down so its sky shows through a low door seen from above. */
  tip: number;
  /** The light it throws back into the bothy. */
  spill: { colour: Color; low: number; high: number };
  /** Where he heads once he is in, and how the camera follows. */
  walk: { u: number; n: number };
  shots: { from: readonly [Spot, Spot, Spot]; to: readonly [Spot, Spot, Spot]; fov: number };
  ground: (x: number, z: number) => number;
  /** How far what grows there holds him off it. */
  lift: number;
  /** `him` is where the haggis is, in this place's space. */
  /** `share` is how much of the height of the picture the door fills, up to 1. */
  update(eye: Vector3, him: Vector3, dt: number, share: number): void;
}
