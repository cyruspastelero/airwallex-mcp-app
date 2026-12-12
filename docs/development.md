# Development

How to run, test and ship this server. You need Node 22 (see `.nvmrc`; `mise.toml` pins it too),
a Cloudflare account and an Airwallex sandbox account.

## Configuration

Three values, all required. Locally they live in `.dev.vars` (git-ignored, copy it from
`.dev.vars.example`). Deployed, they're Worker secrets.

| Name | What |
|---|---|
| `AIRWALLEX_CLIENT_ID` | Sandbox client ID: sandbox web app → Developer → API keys |
| `AIRWALLEX_API_KEY` | Sandbox API key from the same page |
| `MCP_PATH_SECRET` | 16+ characters; `npm run secret` makes one |

`src/server/env.ts` checks them on the first request. If one is missing or too short, requests
fail with a plain "Server error" and the log says which value is wrong. There's
no setting for the Airwallex host: it's always the sandbox.

## Everyday commands

| Command | Does |
|---|---|
| `npm run dev` | Build the widget, run the Worker on `http://localhost:8787` |
| `npm run check` | Format check, lint, both typechecks, tests, widget build. CI runs this. |
| `npm run format` | Fix formatting and import order (Biome) |
| `npm test` | Unit and in-process MCP tests only (Vitest) |
| `npm run smoke -- <url> <secret>` | Read-only check of a running server |
| `npm run seed` | Create the demo supplier the sample invoices use |
| `npm run new:feature -- <name>` | Scaffold a widget ([adding-a-widget.md](adding-a-widget.md)) |
| `npm run deploy` | Build and deploy to Cloudflare |

The widget is built into `dist/ui/app.html` before the Worker runs, because the Worker imports it
as text. If you change a view, rebuild (`npm run dev` does it for you).

## Tests

There are three layers:

1. **Unit tests** (`test/*.test.ts`): the Airwallex client's token cache and errors, the path
   gate, schemas, and each feature's mapping and checks (Invoice Guard's comparison, bulk payout
   row checks, card limits, cash-flow buckets).
2. **In-process MCP test** (`test/mcp.test.ts`): builds the real server and talks JSON-RPC to it.
   It pins which tools the model can see, checks every write is app-only, every tool links to the
   widget, and old widget URIs still resolve.
3. **Smoke test** (`scripts/smoke.mjs`): runs against a live URL. It lists tools (65 in all, 16
   visible to the model), reads the widget resource, calls `show_balances` and
   `list_beneficiaries`, and checks that a wrong path gets a 404. It never writes.

Test names describe behaviour, for example `keeps_every_write_tool_app_only`.

## CI

`.github/workflows/ci.yml` runs on every push to `main` and on pull requests:

1. `npm ci`
2. `npm run check`
3. `wrangler deploy --dry-run`, so a bad import fails in CI instead of on deploy

## Deploying

```bash
npx wrangler login
npx wrangler secret put AIRWALLEX_CLIENT_ID
npx wrangler secret put AIRWALLEX_API_KEY
npx wrangler secret put MCP_PATH_SECRET      # a new value, not your local one
npm run deploy
npm run smoke -- https://<your-worker>.workers.dev <MCP_PATH_SECRET>
```

Each deploy gets a new widget URI, so hosts pick it up on the next tool call. See
[hosts.md](hosts.md#after-a-deploy) if one doesn't.

## Logs

```bash
npx wrangler tail --format json
```

Each line is one JSON object with `level`, `event` and the operation's details. Logs never carry
secrets or card data, but request URLs include the path secret, so mask it before sharing a log.

## Sandbox data

- `npm run seed` adds "Nordlicht Studio GmbH", the supplier on `demo/invoice-changed-bank.txt`. It skips the step if a recipient with that name exists.
- Deposits made in the sandbox can't be removed. Keep test amounts small.
- A fresh sandbox has no bills or vendors, and the API can't create them, so Spend starts empty.

## Sources

- [Airwallex sandbox environment](https://www.airwallex.com/docs/developer-tools/sandbox-environment)
- [Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/), [secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and [real-time logs](https://developers.cloudflare.com/workers/observability/logs/real-time-logs/)
- [Vitest](https://vitest.dev) and [Biome](https://biomejs.dev)
