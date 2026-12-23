package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Soak goes in and out of every door again and again, and fails if anything is
// left behind on the graphics card or if memory grows more than 3 MB.
func Soak() []gate.Result {
	return []gate.Result{
		gate.Run("soak", "build", "pnpm", "run", "build"),
		gate.Run("soak", "nothing-piles-up", "node", "scripts/gate-soak.mjs"),
	}
}
