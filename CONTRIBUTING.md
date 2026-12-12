# Contributing

Thanks for helping. Small, focused pull requests are easiest to review.

## Setup

```bash
npm install
cp .dev.vars.example .dev.vars   # sandbox keys + `npm run secret`
npm run check                    # format check, lint, typecheck, tests, widget build
```

## Before you open a pull request

- `npm run check` passes. `npm run format` fixes formatting.
- New logic has a test named for the behaviour, e.g.
  `flags_a_mismatch_when_the_invoice_lists_a_different_iban`.
- Writes stay app-only (`actionTool`), and the widget asks the person before
  anything moves money. See [docs/adding-a-widget.md](docs/adding-a-widget.md).
- No secrets, account numbers or personal data in code, tests or logs.
- Commit messages follow Conventional Commits: `feat: …`, `fix: …`, `docs: …`.

## Adding a widget

`npm run new:feature -- <name>` scaffolds one. The guide walks through the rest.
