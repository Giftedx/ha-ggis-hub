// The games this site carries: where each is built from and where it goes in dist/. Every script
// that needs the list reads it here. scripts/game-mounts.test.ts holds it to src/games/registry.ts.
// One game can come from the same checkout as another, and one can have no door of its own.
import { basename, join, resolve } from 'node:path';

export const GAME_MOUNTS = [
  {
    id: 'wild-haggis-survivors',
    /** Its name in dist/__version, and a short one for messages. */
    versionKey: 'wildHaggis',
    short: 'wild',
    /** Only its own page says this, so it tells the game from the hub, and from the older game. */
    marker: /Wild Haggis(?! Survivors)/i,
    route: '/wild/',
    distDir: 'wild',
    /** Where its checkout is, seen from this one. */
    checkout: '../wild-haggis-survivors',
    /** The folder in it that has the package.json, and the npm script that fills its dist/. */
    app: 'brae',
    buildScript: 'build',
  },
  {
    // The game that was at /wild/ before. The new one links to it, and sends it the runs that people
    // shared and anybody whose browser has no WebGL.
    id: 'wild-survivors',
    noDoor: true,
    versionKey: 'wildHaggisSurvivors',
    short: 'old-wild',
    marker: /Wild Haggis Survivors/i,
    route: '/wild-survivors/',
    distDir: 'wild-survivors',
    checkout: '../wild-haggis-survivors',
    app: '.',
    buildScript: 'build',
    /** Without this it is built for /wild/. */
    buildEnv: { WHS_BASE: '/wild-survivors/' },
  },
  {
    id: 'just-five-more-minutes',
    versionKey: 'justFiveMoreMinutes',
    short: 'jfmm',
    marker: /Just Five More Minutes/i,
    route: '/just-five-more-minutes/',
    distDir: 'just-five-more-minutes',
    checkout: '../../experiments/just-five-more-minutes',
    app: '.',
    buildScript: 'build:hub',
  },
  {
    id: 'roll-n-haggis',
    versionKey: 'rollNHaggis',
    short: 'roll',
    // Whichever way its page spells the marks round the n.
    marker: /Roll\s\S{1,7}n\S{1,7}\sHaggis/i,
    route: '/roll/',
    distDir: 'roll',
    checkout: '../roll-n-haggis',
    // The web version. The repository also holds the original, which is not for the web.
    app: 'web',
    buildScript: 'build',
  },
];

/** The environment variable that says a checkout is somewhere else: ROLL_N_HAGGIS_DIR. */
export const variableFor = ({ checkout }) =>
  `${basename(checkout).toUpperCase().replaceAll('-', '_')}_DIR`;

/**
 * Where to find a game. `shown` is what dist/__version says about it: that file is public, so a
 * folder of your own is named there without the path to it.
 */
export function locate(mount, hubRoot, env = process.env) {
  const own = env[variableFor(mount)];
  const checkout = resolve(hubRoot, own || mount.checkout);
  return {
    checkout,
    app: join(checkout, mount.app),
    shown: own ? basename(checkout) : mount.checkout,
  };
}
