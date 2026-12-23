package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Browser plays the built page in chromium: keys, taps and drags, every door,
// the phone warning, sound, music, saves and the page without WebGL. Like every
// gate that looks at the built page it builds first, which takes about a second,
// so it never passes on an old dist/.
func Browser() []gate.Result {
	return []gate.Result{
		gate.Run("browser", "build", "pnpm", "run", "build"),
		gate.Run("browser", "play-the-page", "node", "scripts/gate-browser.mjs"),
	}
}
