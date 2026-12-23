package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Visual compares the room, the room on a phone, and what is behind each door
// with the pictures in tests/golden/. See the README there.
//
// Argument:
//
//	mode = "verify" (default) | "capture"
//
// Capture replaces the pictures with what the page looks like now. Look at them
// before committing. Verify is what CI and All() run.
func Visual(mode string) []gate.Result {
	if mode == "" {
		mode = "verify"
	}
	return []gate.Result{
		gate.Run("visual", "build", "pnpm", "run", "build"),
		gate.Run("visual", mode, "node", "scripts/gate-visual.mjs", mode),
	}
}
