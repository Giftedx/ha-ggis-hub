package cmd

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSupplyChainUsesDeclarativeCargoDenyPolicy(t *testing.T) {
	bytes, err := os.ReadFile("supply_chain.go")
	if err != nil {
		t.Fatalf("read supply_chain.go: %v", err)
	}
	source := string(bytes)
	want := `gate.Run("supply-chain", "cargo-deny", "cargo", "deny", "check")`
	if !strings.Contains(source, want) {
		t.Fatalf("Cargo Deny command should rely on deny.toml; want %s", want)
	}

	configPath := filepath.Join("..", "..", "..", "..", "deny.toml")
	configBytes, err := os.ReadFile(configPath)
	if err != nil {
		t.Fatalf("read deny.toml: %v", err)
	}
	config := string(configBytes)
	if !strings.Contains(config, `unused-allowed-license = "allow"`) {
		t.Error(`deny.toml is missing unused-allowed-license = "allow"`)
	}
	if strings.Contains(config, `private = { ignore = true }`) {
		t.Error("deny.toml should continue checking unpublished workspace crates")
	}
}
