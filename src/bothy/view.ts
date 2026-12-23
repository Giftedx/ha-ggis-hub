// Where the room is seen from. Wide screens see all of it and only lean; narrow ones follow him
// about. Whatever the shape of the screen, he is never let out of the picture.
import { WALLS } from './plan.ts';

export interface View {
  /** Up and down, in degrees. */
  fov: number;
  eye: [x: number, y: number, z: number];
  gaze: [x: number, y: number, z: number];
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const smooth = (a: number, b: number, v: number): number => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

/** Half the width that has to show for every door to be seen whole. */
const DOORS_WIDE = Math.abs(WALLS.left.ax) + 0.2;
/** How much room he needs on either side of his middle: tied ends, and a bit of floor. */
const ELBOWS = 1.05;

/** The view for a haggis at (x, y, z), on a screen `aspect` times as wide as it is high. */
export function viewOf(x: number, y: number, z: number, aspect: number): View {
  const tall = smooth(1.25, 0.6, aspect),
    dist = lerp(12.6, 11.4, tall),
    far = (dist + 1.2) * aspect;
  const fov = clamp((Math.atan(DOORS_WIDE / far) * 360) / Math.PI, 39, 47),
    open = Math.tan((fov * Math.PI) / 360);
  const span = Math.max(0, DOORS_WIDE - open * far),
    follow = clamp(x, -span, span);
  const eye: View['eye'] = [
      follow * 0.86 + x * 0.09,
      lerp(3.15, 3.35, tall) + y * 0.05,
      dist + z * 0.1,
    ],
    gaze: View['gaze'] = [
      follow * 0.98 + x * 0.05,
      lerp(1.95, 1.8, tall) + y * 0.08,
      -2 + z * 0.06,
    ];
  // Nearer the front the picture is narrower, so there it goes further with him.
  const off = eye[2] - z,
    middle = eye[0] + ((gaze[0] - eye[0]) * off) / (eye[2] - gaze[2]),
    half = Math.max(0, open * aspect * off - ELBOWS);
  const more = x - middle - clamp(x - middle, -half, half);
  eye[0] += more;
  gaze[0] += more;
  return { fov, eye, gaze };
}

/** At the big window, close to, with the sun in it and nothing else to see. */
const WINDOW: Omit<View, 'fov'> = { eye: [-0.35, 3.55, 0.6], gaze: [-1.05, 3.7, -14] };
/** On a screen too narrow for the doors, the picture goes round them first. When it is where. */
const ROUND = { left: 0.36, right: 0.7, x: 5.4 };
const isNarrow = (aspect: number): boolean => aspect < 1;

const between = (a: Omit<View, 'fov'>, b: View, k: number): View => {
  const mix = (p: View['eye'], q: View['eye']): View['eye'] => [
    lerp(p[0], q[0], k),
    lerp(p[1], q[1], k),
    lerp(p[2], q[2], k),
  ];
  return { fov: b.fov, eye: mix(a.eye, b.eye), gaze: mix(a.gaze, b.gaze) };
};

/** How long the picture takes to draw back from the window, in seconds. */
export const openingSecs = (aspect: number): number => (isNarrow(aspect) ? 7.4 : 4.2);

/**
 * The first look at the place: from the window, back to him. A wide screen has the doors in it all
 * the way. A narrow one would never have shown them, so it is taken past each. `t` goes from 0 to 1.
 * `shut` is how many doors, counting from the last, have still to swing open.
 */
export function openingAt(
  t: number,
  x: number,
  y: number,
  z: number,
  aspect: number
): { view: View; shut: number } {
  const him = viewOf(x, y, z, aspect);
  if (!isNarrow(aspect))
    return {
      view: between(WINDOW, him, smooth(0, 1, t)),
      shut: clamp(Math.ceil((0.7 - t) / 0.13), 0, 3),
    };
  const { left, right } = ROUND,
    one = viewOf(-ROUND.x, 0, 0, aspect),
    two = viewOf(ROUND.x, 0, 0, aspect);
  return {
    view:
      t < left
        ? between(WINDOW, one, smooth(0, left, t))
        : t < right
          ? between(one, two, smooth(left, right, t))
          : between(two, him, smooth(right, 1, t)),
    shut: [0.2, 0.3, 0.56].filter((at) => t < at).length,
  };
}
