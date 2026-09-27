package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Browser runs the Playwright smoke suite via scripts/run-browser-
// smokes.mjs, which orchestrates `pnpm build` → `vite preview` →
// 9 chromium smokes → preview teardown:
//   - smoke-door-launch.mjs     (keyboard interact: walk + Enter → launch)
//   - smoke-door-tap.mjs        (touch tap on door → launch)
//   - smoke-pointer-drive.mjs   (touch drag walks the haggis)
//   - smoke-music-toggle.mjs    (opt-in music: no preload, starts on click)
//   - smoke-sfx-toggle.mjs      (chap-sound opt-out persists)
//   - smoke-reduced-motion.mjs  (prefers-reduced-motion: reduce → status text)
//   - smoke-locked-door.mjs     (locked door: status text + Enter fires no nav)
//   - smoke-debug-overlay.mjs   (?debug overlay is styled and contained)
//   - smoke-a11y.mjs            (38 WCAG 2.2 AA spot-checks, chromium only)
//
// Shipped 2026-05-23; music-toggle added 2026-05-27; reduced-motion + locked-door added 2026-05-27;
// sfx-toggle and debug-overlay added during the later product-hardening passes.
func Browser() []gate.Result {
	return []gate.Result{
		gate.Run("browser", "smokes-all",
			"node", "scripts/run-browser-smokes.mjs"),
	}
}
