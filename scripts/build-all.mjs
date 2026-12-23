// Builds the whole site into dist/: the hub, then each game from its own checkout, copied in.
//
//   pnpm run build:all
//
// scripts/game-mounts.mjs says where each game is looked for. To build one from somewhere else,
// name its checkout: ROLL_N_HAGGIS_DIR=/some/where pnpm run build:all
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GAME_MOUNTS, locate, variableFor } from './game-mounts.mjs';

/** Only the hub's copies of these count, and they have to be at the top of dist/. */
const NOT_COPIED = ['_headers', '_redirects'];

/** What stops the games being built, said all at once instead of one failed build at a time. */
export function missingGames(hubRoot, env = process.env) {
  return GAME_MOUNTS.flatMap((mount) => {
    const { app } = locate(mount, hubRoot, env);
    return existsSync(join(app, 'package.json'))
      ? []
      : [
          `${mount.id}: no package.json in ${app}. Check it out there, or set ${variableFor(mount)}`,
        ];
  });
}

/** Puts a built game in dist/, in place of whatever was there. */
export async function mountGame(mount, hubRoot, env = process.env) {
  const built = join(locate(mount, hubRoot, env).app, 'dist');
  if (!existsSync(join(built, 'index.html')))
    throw new Error(`${mount.id}: its build left no index.html in ${built}`);
  const to = join(hubRoot, 'dist', mount.distDir);
  const left = NOT_COPIED.map((name) => join(built, name));
  await rm(to, { recursive: true, force: true });
  await cp(built, to, { recursive: true, filter: (from) => !left.includes(from) });
  console.log(`[build-all] ${mount.id} is at dist/${mount.distDir}/: ${await readdir(to)}`);
}

function must(what, { status, error }) {
  if (error) throw new Error(`${what}: ${error.message}`);
  if (status !== 0) throw new Error(`${what} failed`);
}

async function main() {
  const hubRoot = resolve(process.cwd());
  const missing = missingGames(hubRoot);
  if (missing.length > 0) throw new Error(`nothing was built.\n  ${missing.join('\n  ')}`);

  const here = { cwd: hubRoot, stdio: 'inherit' };
  const windows = process.platform === 'win32'; // Where these are .cmd files, which need a shell.
  must('the hub build', spawnSync('pnpm', ['run', 'build'], { ...here, shell: windows }));
  for (const mount of GAME_MOUNTS) {
    const { app } = locate(mount, hubRoot);
    must(
      `the ${mount.id} build`,
      spawnSync('npm', ['run', mount.buildScript], {
        cwd: app,
        stdio: 'inherit',
        shell: windows,
        env: { ...process.env, ...mount.buildEnv },
      })
    );
    await mountGame(mount, hubRoot);
  }
  // Written again, now that there are games to describe.
  must('__version', spawnSync(process.execPath, ['scripts/write-version-manifest.mjs'], here));
  must('the check', spawnSync(process.execPath, ['scripts/verify-dist.mjs', '--with-games'], here));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`[build-all] ${error.message}`);
    process.exit(1);
  });
}
