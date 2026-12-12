# Airwallex MCP Apps PoC (sandbox)

A remote MCP server whose tools open interactive widgets right inside Claude
and ChatGPT, backed by the Airwallex **sandbox** API. It runs on Cloudflare
Workers.

| Ask the assistant | Widget |
|---|---|
| "Show my Airwallex balances" | Balance cards per currency, with refresh |
| "Convert 1,000 USD to EUR" | Live 15-minute quote, then Convert |
| "Make a payment link for $120" | Form, then the link, Copy, Open and a QR code |
| "Pay the US supplier 25 USD" | Beneficiary picker, review screen, then Send |

## How it stays safe

- **Sandbox only.** The API host is a constant (`api.sandbox.airwallex.com`) in
  `src/server/airwallex.ts`. There is no setting that points it at production.
- **Writes need a click, in hosts that support MCP Apps.** The four tools the
  model sees only open a widget, with any details from the chat filled in.
  Quotes, conversions, links and transfers are app-only tools
  (`_meta.ui.visibility: ["app"]`), which a compliant host (Claude, ChatGPT)
  hides from the model. The **host** enforces that, not this server: a
  client that ignores the extension, or anyone holding the URL, can call the
  write tools directly. The path secret, sandbox-only host and the 10,000
  transfer cap are what limit that today.
- **No double sends.** Each conversion and transfer carries a `request_id`
  made once per form, so a second click replays the same request.
- **Inputs are checked on the server** with zod: 3-letter currency codes,
  positive amounts with at most 2 decimals, and transfers capped at 10,000.
- **Keys stay server-side.** Only small DTOs reach the widget and the model,
  never raw API responses.

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars   # fill in sandbox keys + a random MCP_PATH_SECRET (16+ chars)
npm run dev                      # builds the widget, then wrangler dev on :8787
node scripts/smoke.mjs http://localhost:8787 <MCP_PATH_SECRET>
```

To click through the widgets locally, use the MCP Apps reference host:
clone `modelcontextprotocol/ext-apps`, build `examples/basic-host`, and start
it with `SERVERS='["http://localhost:8787/mcp/<secret>"]'`.

## Deploy

```bash
npx wrangler secret put AIRWALLEX_CLIENT_ID
npx wrangler secret put AIRWALLEX_API_KEY
npx wrangler secret put MCP_PATH_SECRET
npm run deploy                   # always this, not bare `wrangler deploy`
```

Connector URL: `https://<worker>.workers.dev/mcp/<MCP_PATH_SECRET>`

- **Claude:** Settings → Connectors → Add custom connector → paste the URL.
- **ChatGPT:** Settings → Apps & Connectors → Advanced → Developer mode on,
  then Create → paste the URL, with authentication set to none.

## Layout

```
src/server/index.ts      Worker: path gate, local-only CORS, MCP handler
src/server/tools.ts      9 tools + the ui:// resource
src/server/airwallex.ts  sandbox client, token cache
src/server/schemas.ts    zod inputs, DTO types
src/server/mappers.ts    raw API → DTO
src/ui/                  the widget (vanilla TS, built to one HTML file)
scripts/smoke.mjs        read-only check against any URL
```

## Limits

This is a PoC. Everyone with the URL shares one sandbox account, the path
secret is the only gate, and write tools rely on the host to keep them away
from the model. Phase 2 adds Airwallex OAuth, so each person acts on their own
account.
