// Package report builds the JSON report that `haggis-eval all` writes. Its
// signature field is a keyless FNV-1a 64-bit checksum of every other field: it
// shows that a report was damaged or edited, unless whoever did it worked the
// checksum out again. It is not a cryptographic signature.
package report

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/fnv"
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
)

// Report is the on-disk JSON shape.
type Report struct {
	Run           string        `json:"run"`            // identifier for this invocation
	GeneratedAt   time.Time     `json:"generated_at"`   //
	OverallStatus gate.Status   `json:"overall_status"` //
	Gates         []gate.Result `json:"gates"`          //
	Signature     uint64        `json:"signature"`      // non-cryptographic FNV-1a 64-bit of (Run, GeneratedAt, OverallStatus, Gates)
}

// payloadShape mirrors Report minus the Signature field so the checksummed
// bytes are deterministic regardless of struct evolution.
type payloadShape struct {
	Run           string        `json:"run"`
	GeneratedAt   time.Time     `json:"generated_at"`
	OverallStatus gate.Status   `json:"overall_status"`
	Gates         []gate.Result `json:"gates"`
}

// DeriveOverall computes the honest overall status for a set of gate results:
// PASS only if every gate ran and passed. Any non-PASS gate yields FAIL. An
// EMPTY set yields ERROR — a report that covers nothing has verified nothing
// and must never certify success (the "no results is not a pass" invariant that
// slice.go enforces locally; this is its shared, central form).
func DeriveOverall(gates []gate.Result) gate.Status {
	if len(gates) == 0 {
		return gate.StatusError
	}
	for _, g := range gates {
		if g.Status != gate.StatusPass {
			return gate.StatusFail
		}
	}
	return gate.StatusPass
}

// Build assembles a Report from a list of gate results and adds its FNV checksum.
func Build(run string, generatedAt time.Time, gates []gate.Result) Report {
	overall := DeriveOverall(gates)
	r := Report{
		Run:           run,
		GeneratedAt:   generatedAt,
		OverallStatus: overall,
		Gates:         gates,
	}
	body, err := PayloadBytes(r)
	if err != nil {
		// json.Marshal of a fixed-shape struct never fails for these
		// types — panic surfaces a logic bug rather than masking it.
		panic(fmt.Sprintf("internal: report payload marshal failed: %v", err))
	}
	r.Signature = fnv.Fnv1a64(body)
	return r
}

// PayloadBytes returns the deterministic JSON bytes covered by the signature.
func PayloadBytes(r Report) ([]byte, error) {
	return json.Marshal(payload(r))
}

// ExpectedSignature recomputes the report signature from its payload fields.
func ExpectedSignature(r Report) (uint64, error) {
	body, err := PayloadBytes(r)
	if err != nil {
		return 0, err
	}
	return fnv.Fnv1a64(body), nil
}

// payload extracts the checksummed payload from a Report.
func payload(r Report) payloadShape {
	return payloadShape{
		Run:           r.Run,
		GeneratedAt:   r.GeneratedAt,
		OverallStatus: r.OverallStatus,
		Gates:         r.Gates,
	}
}

// Write writes the report as pretty-printed JSON to outDir/<run>-<utc>.json.
// Returns the absolute path written.
func (r Report) Write(outDir string) (string, error) {
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return "", fmt.Errorf("create %s: %w", outDir, err)
	}
	filename := fmt.Sprintf("%s-%s.json", r.Run, r.GeneratedAt.UTC().Format("20060102T150405Z"))
	path := filepath.Join(outDir, filename)
	bytes, err := json.MarshalIndent(r, "", "  ")
	if err != nil {
		return "", fmt.Errorf("marshal report: %w", err)
	}
	if err := os.WriteFile(path, bytes, 0o644); err != nil {
		return "", fmt.Errorf("write %s: %w", path, err)
	}
	return path, nil
}
