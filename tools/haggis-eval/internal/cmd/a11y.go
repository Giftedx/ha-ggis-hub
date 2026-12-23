package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// A11y checks the page against the WCAG 2.2 AA criteria it could fail:
// language, zoom, names, keyboard reach, focus, contrast, target size, reflow,
// status messages and reduced motion. Hand-rolled, no axe-core or pa11y.
func A11y() []gate.Result {
	return []gate.Result{
		gate.Run("a11y", "build", "pnpm", "run", "build"),
		gate.Run("a11y", "wcag-aa-spot-checks", "node", "scripts/gate-a11y.mjs"),
	}
}
