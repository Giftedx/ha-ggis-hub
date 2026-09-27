package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestUsageDocumentsCurrentBrowserAndA11ySurface(t *testing.T) {
	var buf bytes.Buffer
	usage(&buf)
	text := buf.String()

	required := []string{
		"9 chromium smokes (8 core + a11y:",
		"8 core smokes on firefox + webkit",
		"38 WCAG 2.2 AA spot-checks",
		"sfx-toggle",
		"debug-overlay",
	}
	for _, snippet := range required {
		if !strings.Contains(text, snippet) {
			t.Fatalf("usage() missing %q in:\n%s", snippet, text)
		}
	}
}
