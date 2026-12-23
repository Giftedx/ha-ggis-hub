package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Perf weighs the built page and times it: how soon the words can be read and
// how soon the bothy is drawn, as medians of three loads. The limits, and what
// they do not tell you, are in perf-budgets.json.
func Perf() []gate.Result {
	return []gate.Result{
		gate.Run("perf", "build", "pnpm", "run", "build"),
		gate.Run("perf", "weight-and-first-picture", "node", "scripts/gate-perf.mjs"),
	}
}
