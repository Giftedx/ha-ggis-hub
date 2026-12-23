import { describe, it, expect } from 'vitest';
// @ts-expect-error: implicit any for JS module
import { GAME_MOUNTS } from './game-mounts.mjs';
import { HUB_GAME_REGISTRY, GAME_ID_PATTERN } from '../src/games/registry.js';

interface GameMount {
  id: string;
  route: string;
  distDir: string;
  versionKey: string;
  short: string;
  marker: RegExp;
  noDoor?: boolean;
}

const MOUNTS = GAME_MOUNTS as GameMount[];

describe('GAME_MOUNTS manifest', () => {
  it('has a mount for every routed door in the registry', () => {
    const routeGames = HUB_GAME_REGISTRY.filter((g) => g.launch.kind === 'route');

    for (const game of routeGames) {
      if (game.launch.kind !== 'route') continue; // TS narrowing

      const mounts = MOUNTS.filter((m) => m.id === game.id);
      expect(mounts.length, `Registry entry ${game.id} must have exactly one mount`).toBe(1);

      const mount = mounts[0];
      expect(mount?.route, `Route of ${game.id}`).toBe(game.launch.target);
      expect(mount?.distDir, `Folder of ${game.id}`).toBe(game.launch.target.replace(/\//g, ''));
    }
  });

  it("knows each game by the name in its page, and by no other game's", () => {
    for (const game of HUB_GAME_REGISTRY) {
      const known = MOUNTS.filter((m) => m.marker.test(game.title)).map((m) => m.id);
      if (game.launch.kind === 'route') expect(known, game.title).toEqual([game.id]);
    }
  });

  it('has unique and valid ids', () => {
    for (const mount of MOUNTS) {
      for (const key of ['id', 'versionKey', 'short'] as const) {
        const same = MOUNTS.filter((m) => m[key] === mount[key]);
        expect(same.length, `Duplicate ${key}: ${mount[key]}`).toBe(1);
      }
      expect(GAME_ID_PATTERN.test(mount.id), `Invalid mount id: ${mount.id}`).toBe(true);
    }
  });

  it('has a door for every game, but for those that say they have none', () => {
    for (const mount of MOUNTS) {
      const door = HUB_GAME_REGISTRY.some((g) => g.id === mount.id);
      expect(door, `A door for ${mount.id}`).toBe(mount.noDoor !== true);
    }
  });

  it('tells the older wild haggis from the new one by its page', () => {
    const says = (page: string): string[] =>
      MOUNTS.filter((m) => m.marker.test(page)).map((m) => m.id);
    expect(says('<title>Wild Haggis Survivors</title>')).toEqual(['wild-survivors']);
    expect(says('<title>Wild Haggis</title>')).toEqual(['wild-haggis-survivors']);
  });
});
