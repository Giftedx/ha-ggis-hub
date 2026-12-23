package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// SupplyChain runs gitleaks, which looks through the git history for secrets, and
// osv-scanner, which looks for known vulnerabilities in pnpm-lock.yaml and go.mod.
func SupplyChain() []gate.Result {
	return []gate.Result{
		gate.Run("supply-chain", "gitleaks", "gitleaks", "detect", "--source", ".", "--no-banner"),
		gate.Run("supply-chain", "osv-scanner", "osv-scanner", "--recursive", "."),
	}
}
