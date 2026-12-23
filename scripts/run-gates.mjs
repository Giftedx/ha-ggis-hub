// Builds once, then runs every browser gate, or the ones named: node scripts/run-gates.mjs visual a11y
import { spawnSync } from 'node:child_process';
import { spawnPnpmSync } from './pinned-pnpm.mjs';

const named = process.argv.slice(2);
const gates = named.length > 0 ? named : ['browser', 'a11y', 'visual', 'soak', 'perf'];
if (spawnPnpmSync(['run', 'build'], { stdio: 'inherit' }).status !== 0) process.exit(1);
const failed = gates.filter(
  (gate) =>
    spawnSync(process.execPath, [`scripts/gate-${gate}.mjs`], { stdio: 'inherit' }).status !== 0
);
console.log(failed.length === 0 ? '[gates] all passed' : `[gates] failed: ${failed.join(', ')}`);
process.exit(failed.length === 0 ? 0 : 1);
