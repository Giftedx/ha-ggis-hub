package cmd

import "github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"

// Docs checks that the links and paths in the Markdown files lead somewhere,
// that the gate lists match slices.json, and that nothing calls a checksum a
// cryptographic signature.
func Docs() []gate.Result {
	return []gate.Result{
		gate.Run("docs", "claim-drift", "node", "scripts/check-doc-claims.mjs"),
	}
}
