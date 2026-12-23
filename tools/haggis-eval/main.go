// Package main is the haggis-eval CLI entry point. See README.md.
package main

import (
	"fmt"
	"os"
	"time"

	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/cmd"
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/gate"
	"github.com/aggis/ha-ggis-hub/tools/haggis-eval/internal/report"
)

const version = "0.1.0"

func main() {
	if len(os.Args) < 2 {
		usage(os.Stderr)
		os.Exit(2)
	}
	switch os.Args[1] {
	case "version", "--version", "-V":
		fmt.Println(version)
	case "help", "--help", "-h":
		usage(os.Stdout)
	case "docs":
		os.Exit(printAndExit("docs", cmd.Docs()))
	case "ts":
		os.Exit(printAndExit("ts", cmd.Ts()))
	case "coverage":
		os.Exit(printAndExit("coverage", cmd.Coverage()))
	case "browser":
		os.Exit(printAndExit("browser", cmd.Browser()))
	case "multi-browser":
		os.Exit(printAndExit("multi-browser", cmd.MultiBrowser()))
	case "determinism":
		os.Exit(printAndExit("determinism", cmd.Determinism()))
	case "perf":
		os.Exit(printAndExit("perf", cmd.Perf()))
	case "security":
		os.Exit(printAndExit("security", cmd.Security()))
	case "visual":
		mode := "verify"
		if len(os.Args) >= 3 {
			mode = os.Args[2]
		}
		os.Exit(printAndExit("visual", cmd.Visual(mode)))
	case "a11y":
		os.Exit(printAndExit("a11y", cmd.A11y()))
	case "soak":
		os.Exit(printAndExit("soak", cmd.Soak()))
	case "supply-chain":
		os.Exit(printAndExit("supply-chain", cmd.SupplyChain()))
	case "production":
		os.Exit(printAndExit("production", cmd.Production()))
	case "verify-report":
		if len(os.Args) < 3 {
			fmt.Fprintln(os.Stderr, "verify-report requires a path to a haggis-eval JSON report")
			os.Exit(2)
		}
		os.Exit(printAndExit("report", []gate.Result{cmd.VerifyReport(os.Args[2])}))
	case "slice":
		// Slices config lives next to this binary's source. Resolved
		// relative to repo root (the same cwd assumption as every
		// other script-path gate — see tools/haggis-eval/README.md
		// "Invocation cwd"). Override via HAGGIS_SLICES_PATH.
		cfgPath := os.Getenv("HAGGIS_SLICES_PATH")
		if cfgPath == "" {
			cfgPath = "tools/haggis-eval/slices.json"
		}
		cfg, err := cmd.LoadSlices(cfgPath)
		if err != nil {
			fmt.Fprintf(os.Stderr, "slice config: %v\n", err)
			os.Exit(2)
		}
		if len(os.Args) < 3 || os.Args[2] == "list" {
			cmd.ListSlices(cfg, os.Stdout)
			os.Exit(0)
		}
		os.Exit(printAndExit("slice", cmd.Slice(cfg, cmd.Registry(), os.Args[2])))
	case "all":
		results := cmd.All()
		now := time.Now()
		r := report.Build("all", now, results)
		path, err := r.Write("target/haggis-eval")
		if err != nil {
			fmt.Fprintf(os.Stderr, "could not write report: %v\n", err)
			os.Exit(2)
		}
		exit := printAndExit("all", results)
		fmt.Printf("\nreport: %s\n", path)
		fmt.Printf("overall=%s signature=%#x\n", r.OverallStatus, r.Signature)
		os.Exit(exit)
	default:
		fmt.Fprintf(os.Stderr, "unknown subcommand: %s\n\n", os.Args[1])
		usage(os.Stderr)
		os.Exit(2)
	}
}

func usage(w *os.File) {
	fmt.Fprintln(w, "haggis-eval — ha.ggis Hub eval orchestrator")
	fmt.Fprintln(w, "")
	fmt.Fprintln(w, "Usage: haggis-eval <subcommand>")
	fmt.Fprintln(w, "")
	fmt.Fprintln(w, "Subcommands:")
	fmt.Fprintln(w, "  docs                       Links, paths and claims in the Markdown files")
	fmt.Fprintln(w, "  ts                         pnpm tsc + vitest + build")
	fmt.Fprintln(w, "  coverage                   vitest --coverage (v8; thresholds: lines=100% stmts=100% fns=100% branches=100%)")
	fmt.Fprintln(w, "  security                   Deploy-config gate (public/_headers + _redirects)")
	fmt.Fprintln(w, "  perf                       Weight, time to words and time to first picture")
	fmt.Fprintln(w, "  browser                    Plays the built page in chromium")
	fmt.Fprintln(w, "  multi-browser              Plays it in firefox and webkit")
	fmt.Fprintln(w, "  determinism                The room's physics, and that the same pushes always end the same way")
	fmt.Fprintln(w, "  visual [verify|capture]    Pictures of the page against tests/golden/ (default verify)")
	fmt.Fprintln(w, "  a11y                       Hand-rolled WCAG 2.2 AA spot-checks (lang, contrast, focus, names)")
	fmt.Fprintln(w, "  soak                       Through every door again and again; nothing may pile up")
	fmt.Fprintln(w, "  supply-chain               gitleaks (secret scan) + osv-scanner (known vulnerabilities)")
	fmt.Fprintln(w, "  production                 Opt-in live probe for ha.ggis.xyz, apex redirect, headers/assets, /wild/, /just-five-more-minutes/, /roll/, and /__version")
	fmt.Fprintln(w, "  verify-report <path>       Work out a report's checksum again and fail if it differs")
	fmt.Fprintln(w, "  slice [name|list]          Run a named gate-set bundle from tools/haggis-eval/slices.json")
	fmt.Fprintln(w, "  all                        Every gate except production; writes a JSON report with an FNV-1a checksum")
	fmt.Fprintln(w, "")
	fmt.Fprintln(w, "Common flags:")
	fmt.Fprintln(w, "  --version    Print version")
	fmt.Fprintln(w, "  --help       Print this help")
}

func printAndExit(category string, results []gate.Result) int {
	if len(results) == 0 {
		// A category that produced no gate results has verified nothing.
		// Returning 0 here would let an empty/no-op run exit green; CI keys
		// off this exit code, so refuse success rather than fake it.
		fmt.Fprintf(os.Stderr, "[%s] no gate results — refusing to report success\n", category)
		return 1
	}
	exit := 0
	for _, r := range results {
		fmt.Printf("[%s] %-20s %s exit=%d %dms\n", r.Category, r.Name, r.Status, r.ExitCode, r.DurationMs)
		if r.Status != gate.StatusPass {
			exit = 1
			if len(r.StderrTail) > 0 {
				fmt.Fprintln(os.Stderr, r.StderrTail)
			}
		}
	}
	return exit
}
