import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { GAME_MOUNTS, locate } from './game-mounts.mjs';

const execFileAsync = promisify(execFile);
const DEFAULT_OUTPUT = 'dist/__version';

export function summarizeDirtyFiles(porcelain) {
  return String(porcelain)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** `games` has the git state and the mounted build of each, by its id. */
export function buildVersionManifest({ generatedAt, packageJson, hubGit, games }) {
  return {
    schema: 1,
    generatedAt,
    hub: {
      packageName: packageJson.name,
      packageVersion: packageJson.version,
      git: gitManifest(hubGit),
    },
    ...Object.fromEntries(
      GAME_MOUNTS.map(({ id, versionKey, route }) => [
        versionKey,
        {
          route,
          source: gameSourceManifest(games[id].git),
          build: buildManifest(games[id].build),
        },
      ])
    ),
  };
}

export async function writeVersionManifest(path, manifest) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function collectVersionManifest(rootDir) {
  const packageJson = JSON.parse(await readFile(resolve(rootDir, 'package.json'), 'utf8'));
  const games = await Promise.all(
    GAME_MOUNTS.map(async (mount) => {
      const { checkout, shown } = locate(mount, rootDir);
      const dist = `dist/${mount.distDir}`;
      return [
        mount.id,
        {
          git: await readGitState(checkout, shown),
          build: await readMountedBuild(resolve(rootDir, dist), dist),
        },
      ];
    })
  );
  return buildVersionManifest({
    generatedAt: new Date().toISOString(),
    packageJson,
    hubGit: await readGitState(rootDir, '.'),
    games: Object.fromEntries(games),
  });
}

async function readGitState(repoPath, displayPath) {
  try {
    await runGit(repoPath, ['rev-parse', '--is-inside-work-tree']);
    const [commit, shortCommit, branchRaw, porcelain] = await Promise.all([
      runGit(repoPath, ['rev-parse', 'HEAD']),
      runGit(repoPath, ['rev-parse', '--short=7', 'HEAD']),
      runGit(repoPath, ['branch', '--show-current']),
      runGit(repoPath, ['status', '--porcelain']),
    ]);
    const dirtyFiles = summarizeDirtyFiles(porcelain);
    return {
      available: true,
      path: displayPath,
      commit: commit.trim(),
      shortCommit: shortCommit.trim(),
      branch: branchRaw.trim() || null,
      dirty: dirtyFiles.length > 0,
      dirtyFiles,
    };
  } catch (error) {
    return {
      available: false,
      path: displayPath,
      commit: null,
      shortCommit: null,
      branch: null,
      dirty: null,
      dirtyFiles: [],
      error: error.message.replaceAll(repoPath, displayPath),
    };
  }
}

async function runGit(cwd, args) {
  const { stdout } = await execFileAsync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
  return stdout;
}

async function readMountedBuild(mountDist, displayPath) {
  try {
    const indexPath = join(mountDist, 'index.html');
    const indexStat = await stat(indexPath);
    if (!indexStat.isFile()) {
      throw new Error(`${displayPath}/index.html is not a file`);
    }
    const files = await walkFiles(mountDist);
    const assetFiles = files.filter((file) =>
      normalizePath(relative(mountDist, file)).startsWith('assets/')
    );
    const buildFingerprint = createHash('sha256');
    for (const file of files.sort()) {
      const rel = normalizePath(relative(mountDist, file));
      buildFingerprint.update(rel);
      buildFingerprint.update('\0');
      buildFingerprint.update(await sha256File(file));
      buildFingerprint.update('\0');
    }
    return {
      mounted: true,
      assetCount: assetFiles.length,
      fingerprint: buildFingerprint.digest('hex'),
      indexSha256: await sha256File(indexPath),
    };
  } catch (error) {
    return {
      mounted: false,
      assetCount: 0,
      fingerprint: null,
      indexSha256: null,
      // Everyone can read this file, so it does not say where on this machine it was built.
      error: error.message.replaceAll(mountDist, displayPath),
    };
  }
}

async function walkFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(fullPath)));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

async function sha256File(path) {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}

function gitManifest(state) {
  const out = {
    available: state.available,
    commit: state.commit,
    shortCommit: state.shortCommit,
    branch: state.branch,
    dirty: state.dirty,
    dirtyFiles: state.dirtyFiles,
  };
  if (state.error !== undefined) {
    out.error = state.error;
  }
  return out;
}

function gameSourceManifest(state) {
  const out = {
    present: state.available,
    path: state.path,
    commit: state.commit,
    shortCommit: state.shortCommit,
    branch: state.branch,
    dirty: state.dirty,
    dirtyFiles: state.dirtyFiles,
  };
  if (state.error !== undefined) {
    out.error = state.error;
  }
  return out;
}

function buildManifest(summary) {
  const out = {
    mounted: summary.mounted,
    assetCount: summary.assetCount,
    fingerprint: summary.fingerprint,
    indexSha256: summary.indexSha256,
  };
  if (summary.error !== undefined) {
    out.error = summary.error;
  }
  return out;
}

function normalizePath(path) {
  return path.replaceAll('\\', '/');
}

function parseArgs(argv) {
  const args = [...argv];
  let output = DEFAULT_OUTPUT;
  while (args.length > 0) {
    const arg = args.shift();
    if (arg === '--output') {
      output = args.shift();
      if (output === undefined) {
        throw new Error('--output requires a path');
      }
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return { output };
}

async function main() {
  const { output } = parseArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const target = resolve(rootDir, output);
  const manifest = await collectVersionManifest(rootDir);
  await writeVersionManifest(target, manifest);
  const dirt = (git) => `${git.shortCommit ?? 'unknown'}:${git.dirty ? 'dirty' : 'clean'}`;
  const games = GAME_MOUNTS.map(({ short, versionKey }) => {
    const { source, build } = manifest[versionKey];
    return `${short}=${dirt(source)}:${build.mounted ? 'mounted' : 'not-mounted'}`;
  });
  console.log(
    `[version] wrote ${normalizePath(relative(rootDir, target))} hub=${dirt(manifest.hub.git)} ${games.join(' ')}`
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('[version] failed:', error);
    process.exit(1);
  });
}
