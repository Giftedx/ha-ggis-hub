package cmd

import (
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// GateRunner is the signature every wired gate function ends up with —
// no arguments, returns the gate.Result slice for the category.
type GateRunner func() []gate.Result

// Registry maps gate IDs as they appear in slices.json to the gate
// runner function. New wired gates must be added here AND under the
// matching subcommand switch in main.go — the two surfaces have
// separate use cases (CLI argv vs slice bundle membership).
func Registry() map[string]GateRunner {
	return map[string]GateRunner{
		"docs":          Docs,
		"ts":            Ts,
		"coverage":      Coverage,
		"security":      Security,
		"perf":          Perf,
		"browser":       Browser,
		"multi-browser": MultiBrowser,
		"determinism":   Determinism,
		"visual":        func() []gate.Result { return Visual("verify") },
		"a11y":          A11y,
		"soak":          Soak,
		"supply-chain":  SupplyChain,
		"production":    Production,
	}
}
