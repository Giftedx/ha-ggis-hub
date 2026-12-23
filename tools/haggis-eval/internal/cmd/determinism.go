package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Determinism runs the tests of the room's physics (src/bothy/sim.ts, which has
// no clock and no random numbers). One of them plays the same pushes twice, hop
// for hop, and wants the haggis and everything he has bumped in the same place.
// The ts gate runs them too; this names them in a report.
func Determinism() []gate.Result {
	return []gate.Result{
		gate.Run("determinism", "same-input-same-room",
			"pnpm", "exec", "vitest", "run", "src/bothy/sim.test.ts"),
	}
}
