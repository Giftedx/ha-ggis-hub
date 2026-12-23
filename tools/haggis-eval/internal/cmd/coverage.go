package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Coverage runs vitest with the v8 coverage provider and enforces the
// per-metric thresholds configured in vite.config.ts:
// lines = 100%, statements = 100%, functions = 100%, branches = 100%.
// Leaves out src/main.ts and the drawing and audio modules, which only a
// browser can run; vite.config.ts lists them and says why.
func Coverage() []gate.Result {
	return []gate.Result{
		gate.Run("coverage", "vitest-coverage", "pnpm", "run", "coverage"),
	}
}
