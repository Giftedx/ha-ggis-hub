// Builds once, then runs every browser gate, or the ones named: node scripts/run-gates.mjs visual a11y
import { spawnSync } from 'node:child_process';

const named = process.argv.slice(2);
const gates = named.length > 0 ? named : ['browser', 'a11y', 'visual', 'soak', 'perf'];
const shell = process.platform === 'win32'; // Where pnpm is a .cmd, which needs one.
if (spawnSync('pnpm', ['run', 'build'], { stdio: 'inherit', shell }).status !== 0) process.exit(1);
const failed = gates.filter(
  (gate) =>
    spawnSync(process.execPath, [`scripts/gate-${gate}.mjs`], { stdio: 'inherit' }).status !== 0
);
console.log(failed.length === 0 ? '[gates] all passed' : `[gates] failed: ${failed.join(', ')}`);
process.exit(failed.length === 0 ? 0 : 1);
