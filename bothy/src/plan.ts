// The floor plan. Everything that has to agree about where things are reads it from here:
// the stonework, the physics, the shadows in the corners and the tests.

export interface Wall {
  /** Start and end on the floor, walking clockwise so the room is on the right-hand side. */
  ax: number; az: number; bx: number; bz: number;
  /** Unit direction along the wall, and the normal that points into the room. */
  dx: number; dz: number; nx: number; nz: number; len: number;
}

export interface DoorPlan {
  id: 'wild-haggis-survivors' | 'just-five-more-minutes' | 'roll-n-haggis';
  title: string;
  short: string;
  wall: Wall;
  /** Distance along the wall to the middle of the door. */
  u: number;
  x: number; z: number;
  /** Turn about Y that points a door's local +Z into the room. */
  yaw: number;
  /** Where the door leads, or null while it is shut. */
  route: string | null;
  /** What the room says when a shut door is chapped, in order. */
  says: readonly string[];
}

export type Solid =
  | { kind: 'round'; x: number; z: number; r: number; says?: string }
  | { kind: 'box'; x: number; z: number; hx: number; hz: number; yaw: number; says?: string };

const wall = (ax: number, az: number, bx: number, bz: number): Wall => {
  const len = Math.hypot(bx - ax, bz - az);
  const dx = (bx - ax) / len, dz = (bz - az) / len;
  return { ax, az, bx, bz, dx, dz, nx: -dz, nz: dx, len };
};

export const BACK_Z = -4;
/** The big opening above the hearth. */
export const OPENING = { half: 2.72, sill: 1.42 };
export const DOOR = { half: 0.82, spring: 1.62 };

const farLeft = wall(-8.5, 4.6, -7.7, -1.1);
const left = wall(-7.7, -1.1, -3.15, BACK_Z);
const back = wall(-3.15, BACK_Z, 3.15, BACK_Z);
const right = wall(3.15, BACK_Z, 7.7, -1.1);
const farRight = wall(7.7, -1.1, 8.5, 4.6);
export const WALLS = { farLeft, left, back, right, farRight };
/** The invisible fourth wall, so nobody rolls into the audience. */
const front = wall(8.5, 4.1, -8.5, 4.1);
export const BOUNDS: readonly Wall[] = [farLeft, left, back, right, farRight, front];

const door = (
  id: DoorPlan['id'], title: string, short: string, w: Wall, u: number, route: string | null, says: readonly string[],
): DoorPlan => ({
  id, title, short, wall: w, u, route, says,
  x: w.ax + w.dx * u, z: w.az + w.dz * u, yaw: Math.atan2(w.nx, w.nz),
});

export const DOORS: readonly DoorPlan[] = [
  door('roll-n-haggis', "Roll 'n' Haggis", "Roll 'n' Haggis", left, 1.45, null, [
    'Frozen shut. There’s a whole mountain leaning on the other side.',
    'Something big in a chef’s hat just said “Naebody here.”',
    'Snow’s coming in under it. Give it a wee while.',
  ]),
  door('wild-haggis-survivors', 'Wild Haggis Survivors', 'Wild Haggis', left, 3.98, '/wild/', []),
  door('just-five-more-minutes', 'Just Five More Minutes', 'Five More Minutes', right, 1.62, null, [
    '“FIVE more minutes!” says a voice that has said it before.',
    'You hear typing. Then nothing. Then faster typing.',
    '“If that’s you, Mum, I’m doing my homework.”',
  ]),
];

export const HEARTH = { half: 1.62, front: -2.98, mouth: 0.86, mouthTop: 1.02 };

export const SOLIDS: readonly Solid[] = [
  // Hearth cheeks, either side of the fire. The gap between is for neeps, not for haggis.
  { kind: 'box', x: -1.24, z: -3.5, hx: 0.38, hz: 0.52, yaw: 0 },
  { kind: 'box', x: 1.24, z: -3.5, hx: 0.38, hz: 0.52, yaw: 0 },
  // Log store and peat basket, left of the fire.
  { kind: 'box', x: -2.5, z: -3.42, hx: 0.52, hz: 0.4, yaw: 0 },
  // Dresser on the right-hand wall.
  { kind: 'box', x: 6.05, z: -1.72, hx: 0.98, hz: 0.3, yaw: -Math.atan2(2.9, 4.55) },
  // Kist with cushions, front right, and the barrel, front left.
  { kind: 'box', x: 7.35, z: 1.75, hx: 0.42, hz: 0.95, yaw: 0.14 },
  { kind: 'round', x: -7.35, z: 0.55, r: 0.5 },
  // Creepie stool by the fire.
  { kind: 'round', x: 2.3, z: -3.05, r: 0.34 },
];

/** Height of the underside of the roof at x. */
export const roofY = (x: number): number => 6.75 - 0.44 * Math.abs(x);
