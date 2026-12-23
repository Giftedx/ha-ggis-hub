// The floor plan. Everything that has to agree about where things are reads it from here:
// the stonework, the physics, the shadows in the corners and the tests.

import { HUB_GAME_REGISTRY, getGameById, type HubGameDefinition } from '../games/registry.ts';

export interface Wall {
  /** Start and end on the floor, walking clockwise so the room is on the right-hand side. */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Unit direction along the wall, and the normal that points into the room. */
  dx: number;
  dz: number;
  nx: number;
  nz: number;
  len: number;
}

export interface DoorPlan {
  id: 'wild-haggis-survivors' | 'just-five-more-minutes' | 'roll-n-haggis';
  title: string;
  short: string;
  wall: Wall;
  /** Distance along the wall to the middle of the door. */
  u: number;
  x: number;
  z: number;
  /** Turn about Y that points a door's local +Z into the room. */
  yaw: number;
  /** Where the door leads, or null while it is shut. The game registry decides. */
  route: string | null;
  /** What the game is, in a few words: they are on its button. */
  line: string;
  /** What the game is, in a sentence. Said once, on the way up to the door. */
  about: string;
  /** In the bothy book: once he has been, and until then. */
  went: string;
  clue: string;
  /** What the room says when a shut door is chapped, in order. */
  says: readonly string[];
}

export type Shape =
  | { kind: 'round'; x: number; z: number; r: number }
  | { kind: 'box'; x: number; z: number; hx: number; hz: number; yaw: number };
/** Something in the way, and what it is, so that it can answer when bumped. */
export type Solid = Shape & { is: 'hearth' | 'logs' | 'dresser' | 'kist' | 'barrel' | 'stool' };

const wall = (ax: number, az: number, bx: number, bz: number): Wall => {
  const len = Math.hypot(bx - ax, bz - az);
  const dx = (bx - ax) / len,
    dz = (bz - az) / len;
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

/** What is known about a door before the registry is asked about its game. */
interface DoorSpec {
  id: DoorPlan['id'];
  short: string;
  wall: Wall;
  u: number;
  line: string;
  about: string;
  went: string;
  clue: string;
  says: readonly string[];
}

export const planDoors = (
  games: readonly HubGameDefinition[],
  specs: readonly DoorSpec[] = SPECS
): readonly DoorPlan[] =>
  specs.map(({ wall: w, ...spec }) => {
    const game = getGameById(games, spec.id);
    if (game === undefined) throw new Error(`No game behind the door "${spec.id}"`);
    return {
      ...spec,
      wall: w,
      title: game.title,
      route: game.status === 'playable' && game.launch.kind === 'route' ? game.launch.target : null,
      x: w.ax + w.dx * spec.u,
      z: w.az + w.dz * spec.u,
      yaw: Math.atan2(w.nx, w.nz),
    };
  });

const SPECS: readonly DoorSpec[] = [
  {
    id: 'roll-n-haggis',
    short: "Roll 'n' Haggis",
    wall: left,
    u: 1.45,
    line: 'Outrun the Chef down a mountain',
    about: 'A runaway haggis, an endless mountain, and a Chef close behind.',
    went: 'Went up the mountain',
    clue: 'The blue door. Wrap up, and mind the Chef.',
    says: [
      'Frozen shut. There’s a whole mountain leaning on the other side.',
      'Something big in a chef’s hat just said “Naebody here.”',
      'Snow’s coming in under it. Give it a wee while.',
    ],
  },
  {
    id: 'wild-haggis-survivors',
    short: 'Wild Haggis',
    wall: left,
    u: 3.98,
    line: 'One haggis against the whole moor',
    about: 'Run round the hill the right way for your legs, and nobody can stop you.',
    went: 'Went out on the moor',
    clue: 'The purple door. Everything out there is hungry.',
    says: [
      'Shut. Something out there is running in circles.',
      'You can hear bagpipes, and somebody regretting them.',
    ],
  },
  {
    id: 'just-five-more-minutes',
    short: 'Five More Minutes',
    wall: right,
    u: 1.62,
    line: 'Save Mudwick before Mum shouts',
    about: 'Save Mudwick, tidy your room, disappoint Mum. You have five minutes.',
    went: 'Asked for five more minutes',
    clue: 'The door with the note on it. Knock first.',
    says: [
      '“FIVE more minutes!” says a voice that has said it before.',
      'You hear typing. Then nothing. Then faster typing.',
      '“If that’s you, Mum, I’m doing my homework.”',
    ],
  },
];

export const DOORS = planDoors(HUB_GAME_REGISTRY);

export const HEARTH = { half: 1.62, front: -2.98, mouth: 0.86, mouthTop: 1.02 };

export const SOLIDS: readonly Solid[] = [
  // Hearth cheeks, either side of the fire. The gap between is for neeps, not for haggis.
  { is: 'hearth', kind: 'box', x: -1.24, z: -3.5, hx: 0.38, hz: 0.52, yaw: 0 },
  { is: 'hearth', kind: 'box', x: 1.24, z: -3.5, hx: 0.38, hz: 0.52, yaw: 0 },
  // Log store and peat basket, left of the fire.
  { is: 'logs', kind: 'box', x: -2.5, z: -3.42, hx: 0.52, hz: 0.4, yaw: 0 },
  // Dresser on the right-hand wall.
  { is: 'dresser', kind: 'box', x: 6.05, z: -1.72, hx: 0.98, hz: 0.3, yaw: -Math.atan2(2.9, 4.55) },
  // Kist with cushions, front right, and the barrel, front left.
  { is: 'kist', kind: 'box', x: 7.35, z: 1.75, hx: 0.42, hz: 0.95, yaw: 0.14 },
  { is: 'barrel', kind: 'round', x: -7.35, z: 0.55, r: 0.5 },
  // Creepie stool by the fire.
  { is: 'stool', kind: 'round', x: 2.3, z: -3.05, r: 0.34 },
];
/** The gap behind the stool. A stone fits in it and he does not, so nothing may roll in. */
export const NOOK: Shape = { kind: 'box', x: 2.12, z: -3.525, hx: 0.52, hz: 0.475, yaw: 0 };

/** A curling house painted on the flags. Rings from the button out; the last is the edge. */
export const HOUSE = { x: 3.1, z: 2.35, rings: [0.17, 0.44, 0.8, 1.14] } as const;

/** Height of the underside of the roof at x. */
export const roofY = (x: number): number => 6.75 - 0.44 * Math.abs(x);
