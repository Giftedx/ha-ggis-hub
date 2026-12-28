import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Mount {
  id: string;
  distDir: string;
}
type Env = Record<string, string>;
interface BuildAllModule {
  npmEnvironment: (env: Env) => Env;
  missingGames: (hubRoot: string, env?: Env) => string[];
  mountGame: (mount: Mount, hubRoot: string, env?: Env) => Promise<void>;
}
interface MountsModule {
  GAME_MOUNTS: Mount[];
  locate: (
    mount: Mount,
    hubRoot: string,
    env?: Env
  ) => { checkout: string; app: string; shown: string };
}

const load = async <T>(file: string): Promise<T> =>
  (await import(new URL(file, import.meta.url).href)) as T;
const { missingGames, mountGame, npmEnvironment } = await load<BuildAllModule>('./build-all.mjs');

it('keeps paths and npm configuration when building siblings from pnpm', () => {
  const settings = { PATH: 'bin', npm_config_registry: 'registry', WHS_BASE: '/wild-survivors/' };
  expect(
    npmEnvironment({
      ...settings,
      NPM_CONFIG_STRICT_DEP_BUILDS: 'true',
      npm_config__jsr_registry: 'unused',
    })
  ).toEqual(settings);
});
it('passes the original npm settings to npm and leaves a standalone run alone', () => {
  const npm = { npm_config_globalconfig: 'npmrc' };
  expect(npmEnvironment(npm)).toEqual(npm);
  expect(
    npmEnvironment({ NPM_CONFIG_GLOBALCONFIG: 'pnpm/rc', npm_config_npm_globalconfig: 'npmrc' })
  ).toEqual(npm);
});
const { GAME_MOUNTS, locate } = await load<MountsModule>('./game-mounts.mjs');
const mountOf = (id: string): Mount => GAME_MOUNTS.find((m) => m.id === id)!;
const WILD = mountOf('wild-haggis-survivors'),
  OLD_WILD = mountOf('wild-survivors'),
  ROLL = mountOf('roll-n-haggis');

let top: string, hub: string;
beforeEach(async () => {
  top = await mkdtemp(join(tmpdir(), 'build-all-'));
  hub = join(top, 'active', 'hub');
  await mkdir(hub, { recursive: true });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(top, { recursive: true, force: true });
});

const put = async (file: string, text = ''): Promise<void> => {
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, text);
};

describe('locate', () => {
  it('looks beside the hub, and in the folder that has the web version', () => {
    expect(locate(ROLL, hub, {})).toEqual({
      checkout: join(top, 'active', 'roll-n-haggis'),
      app: join(top, 'active', 'roll-n-haggis', 'web'),
      shown: '../roll-n-haggis',
    });
  });

  it('takes a checkout from the environment, and keeps the path to it private', () => {
    const own = join(top, 'someone', 'secret', 'roll');
    expect(locate(ROLL, hub, { ROLL_N_HAGGIS_DIR: own })).toEqual({
      checkout: own,
      app: join(own, 'web'),
      shown: 'roll',
    });
  });

  it('finds both wild haggis games in the one checkout', () => {
    const own = { WILD_HAGGIS_SURVIVORS_DIR: join(top, 'wild') };
    expect(locate(WILD, hub, own).app).toBe(join(top, 'wild', 'brae'));
    expect(locate(OLD_WILD, hub, own).app).toBe(join(top, 'wild'));
  });
});

describe('missingGames', () => {
  it('names every game that is not there, and how to say where it is', () => {
    const missing = missingGames(hub, {});
    expect(missing).toHaveLength(GAME_MOUNTS.length);
    for (const [i, { id }] of GAME_MOUNTS.entries()) expect(missing[i]).toContain(id);
    expect(missing.join()).toContain('ROLL_N_HAGGIS_DIR');
  });

  it('is content with a checkout in either place', async () => {
    await put(join(top, 'active', 'wild-haggis-survivors', 'package.json'));
    await put(join(top, 'active', 'wild-haggis-survivors', 'brae', 'package.json'));
    await put(join(top, 'mine', 'web', 'package.json'));
    const missing = missingGames(hub, { ROLL_N_HAGGIS_DIR: join(top, 'mine') });
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain('just-five-more-minutes');
  });
});

describe('mountGame', () => {
  it('copies the build over the old one, without the deploy files at the top of it', async () => {
    const built = join(top, 'active', 'wild-haggis-survivors', 'brae', 'dist');
    await put(join(built, 'index.html'), 'the game');
    await put(join(built, '_headers'));
    await put(join(built, '_redirects'));
    await put(join(built, 'nested', '_headers'), 'kept');
    await put(join(hub, 'dist', 'wild', 'left-over.js'));

    await mountGame(WILD, hub, {});

    const at = join(hub, 'dist', 'wild');
    expect(await readFile(join(at, 'index.html'), 'utf8')).toBe('the game');
    expect(await readFile(join(at, 'nested', '_headers'), 'utf8')).toBe('kept');
    for (const gone of ['_headers', '_redirects', 'left-over.js'])
      expect(existsSync(join(at, gone)), gone).toBe(false);
  });

  it('keeps what is there when the new build has no page in it', async () => {
    await put(join(hub, 'dist', 'wild', 'index.html'), 'the last one');
    await expect(mountGame(WILD, hub, {})).rejects.toThrow('wild-haggis-survivors: its build left');
    expect(existsSync(join(hub, 'dist', 'wild', 'index.html'))).toBe(true);
  });
});
