package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Security runs the deploy-config gate: vitest assertions over
// public/_headers (CSP directives, HSTS, X-Frame-Options, cache policy,
// Permissions-Policy lockdown) + public/_redirects (deep links).
func Security() []gate.Result {
	return []gate.Result{
		gate.Run("security", "deploy-config",
			"pnpm", "exec", "vitest", "run", "scripts/deploy-config.test.ts"),
	}
}
