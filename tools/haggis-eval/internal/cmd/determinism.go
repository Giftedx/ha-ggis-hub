package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Determinism checks that the same rolling about, hop for hop, leaves the
// haggis and everything he has bumped in the same place. The room's physics are
// in src/bothy/sim.ts and take no clock and no random numbers. The Rust core's
// own replay tests run under `rust`.
func Determinism() []gate.Result {
	return []gate.Result{
		gate.Run("determinism", "same-input-same-room",
			"pnpm", "exec", "vitest", "run", "src/bothy/sim.test.ts"),
	}
}
