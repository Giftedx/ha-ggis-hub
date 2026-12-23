# Contributing

Small fixes are welcome as they are. For anything bigger, open an issue first and say what a visitor
would notice.

Read the [README](README.md) for a map of the code and how to run it, and
[docs/project.md](docs/project.md) for the rules. If you change how it looks or sounds, read
[DESIGN.md](DESIGN.md).

## Before a pull request

```bash
pnpm verify
pnpm gates
```

Then open the page and look at it. [docs/testing.md](docs/testing.md) says where a new test goes, and
what these cannot tell you. In the pull request, say what you ran and what you saw.

## What needs more than a pull request

- **A new dependency** has to answer [these questions](docs/project.md#dependencies).
- **A different renderer, host, public address or save shape**, or a gate that asks for less, needs
  [a decision written down](docs/project.md#decisions).

## Documents

Short, plain and true today. Put a fact in one place and link to it. `pnpm run docs:claims` finds
links and paths that lead nowhere; it cannot find a sentence that has stopped being true, so read the
ones near your change.

A vulnerability does not go in an issue: see [SECURITY.md](SECURITY.md).
