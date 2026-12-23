export const GAME_MOUNTS = [
  {
    id: 'wild-haggis-survivors',
    route: '/wild/',
    sourceDir: '../wild-haggis-survivors',
    distDir: 'wild',
    buildCommand: 'npm --prefix ../wild-haggis-survivors run build',
  },
  {
    id: 'just-five-more-minutes',
    route: '/just-five-more-minutes/',
    sourceDir: '../../experiments/just-five-more-minutes',
    distDir: 'just-five-more-minutes',
    buildCommand: 'npm --prefix ../../experiments/just-five-more-minutes run build:hub',
  },
  {
    // The web version. The repository also holds the original, which is not for the web.
    id: 'roll-n-haggis',
    route: '/roll/',
    sourceDir: '../roll-n-haggis/web',
    distDir: 'roll',
    buildCommand: 'npm --prefix ../roll-n-haggis/web run build',
  },
];
