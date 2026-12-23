package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// MultiBrowser plays the page the same way in Firefox and WebKit. Requires
// playwright install firefox webkit.
func MultiBrowser() []gate.Result {
	out := []gate.Result{gate.Run("multi-browser", "build", "pnpm", "run", "build")}
	for _, b := range []string{"firefox", "webkit"} {
		out = append(out, gate.RunWithEnv(
			"multi-browser", b,
			map[string]string{"PLAYWRIGHT_BROWSER": b},
			"node", "scripts/gate-browser.mjs",
		))
	}
	return out
}
