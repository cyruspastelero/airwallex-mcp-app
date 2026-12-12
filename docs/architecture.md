# Architecture

This page explains how a sentence typed into Claude or ChatGPT turns into a widget that talks to
Airwallex. Read it before you change anything under `src/server` or `src/ui`.

## The pieces

```mermaid
flowchart LR
  subgraph Host["Claude or ChatGPT"]
    Model["Model"]
    Frame["Widget iframe<br/>(app.html)"]
  end
  subgraph Worker["Cloudflare Worker"]
    Gate["Path gate<br/>/mcp/&lt;secret&gt;"]
    MCP["MCP server<br/>65 tools, 1 widget"]
    Client["Airwallex client<br/>token cache"]
  end
  AWX["Airwallex sandbox API"]

  Model -- "widget tool call" --> Gate
  Frame -- "action tool call<br/>(button click)" --> Gate
  Gate --> MCP --> Client --> AWX
  MCP -- "ui://airwallex/app-&lt;hash&gt;.html" --> Frame
```

There are three moving parts, and they all live in this repo:

| Part | Where | What it does |
|---|---|---|
| Worker | `src/server/index.ts` | Serves `/health`, checks the path secret, hands everything else to the MCP handler. |
| MCP server | `src/server/mcp.ts`, `src/server/kit.ts`, `src/features/*/server.ts` | Registers every feature's tools and the one HTML resource they all draw in. |
| Widget | `src/ui/*`, `src/features/*/view*.ts` | A single HTML page that runs inside the host's iframe and draws whichever view a tool result names. |

The host (Claude, ChatGPT, or the ext-apps `basic-host` on localhost) is the fourth part. It's
not ours, but it decides a lot: which tools the model can see, when the widget is shown, and how
the widget's calls reach the server. See [hosts.md](hosts.md).

## One request, start to finish

Here's what happens when someone types "Convert 1,000 USD to EUR" and then clicks **Convert**.

```mermaid
sequenceDiagram
  autonumber
  actor You
  participant Model
  participant Host as Host + widget iframe
  participant Worker
  participant AWX as Airwallex sandbox

  You->>Model: "Convert 1,000 USD to EUR"
  Model->>Worker: show_fx_quote {sell: USD, buy: EUR, amount: 1000}
  Worker-->>Model: text + structuredContent {view: "fx", ...}
  Host->>Worker: resources/read the widget HTML
  Host->>Host: mount widget, pass the tool result
  Note over Host: widget draws the FX view, pre-filled
  You->>Host: click "Get rate"
  Host->>Worker: create_fx_quote (app-only tool)
  Worker->>AWX: POST /api/v1/fx/quotes/create
  AWX-->>Worker: quote
  Worker-->>Host: rate, held for 15 minutes
  You->>Host: click "Convert"
  Host->>Worker: create_conversion {quote_id, request_id}
  Worker->>AWX: POST /api/v1/fx/conversions/create
  Worker-->>Host: Settled
  Host->>Model: updateModelContext, a note that the conversion settled
```

The model only ever made one call (step 2), and that call is read-only. Both writes came from
the widget, after a click. That split is the safety model, and it's covered in
[tools-and-safety.md](tools-and-safety.md).

## Server side

### The Worker

`src/server/index.ts` is short on purpose:

- `GET /health` returns `{ ok: true, env: "sandbox" }` and nothing else.
- Every other path must be exactly `/mcp/<MCP_PATH_SECRET>` or it gets a 404
  (`src/server/gate.ts`). The secret is compared in constant time and must be at least 16
  characters, or the gate refuses everything.
- CORS headers are added only for `http://localhost:<port>` origins, so the local `basic-host`
  can call the server from a browser. Claude and ChatGPT call from their own servers and need none.
- Errors that escape a request (bad config, mostly) are logged with the detail and answered with a
  plain `Server error`, so nothing internal leaks to the caller.

### Stateless MCP

The server speaks MCP over Streamable HTTP with `createMcpHandler` from the MCP TypeScript SDK.
It keeps no sessions and stores nothing. Each request gets the same server definition, built once
per isolate.

Building it once per isolate is what lets the Airwallex token be reused. `AirwallexClient`
(`src/server/airwallex.ts`) logs in once, caches the token until a minute before it expires
(Airwallex tokens last 30 minutes), and shares one in-flight login between concurrent requests.
Every call has a 20 second timeout. That's safe because every request uses the same sandbox
credential. Per-user OAuth would need one client per user.

The base URL is the constant `https://api.sandbox.airwallex.com`. No environment variable can
point it at production.

### Features

Each widget is a feature: one folder under `src/features/` with a server half and a view half.

```
src/features/<name>/
  types.ts     view id, payload and DTO types (no imports, both sides use it)
  schema.ts    zod inputs
  server.ts    registers tools, maps Airwallex responses to DTOs
  view.ts      the widget, plus view-*.ts helpers (browser only)
src/features/server.ts   the list of server halves
src/features/views.ts    the list of view halves
```

`src/server/mcp.ts` loops over `features` and calls `register(server, ctx)` on each. A feature
adds tools through the two helpers in `src/server/kit.ts`, `widgetTool` and `actionTool`, and
never talks to the SDK directly. Adding a widget is in [adding-a-widget.md](adding-a-widget.md).

### Responses go through DTOs

Handlers never return raw Airwallex JSON. Each `server.ts` maps the response to a small DTO with
only the fields the widget draws (for example, an account's last 4 digits, never the full number).
That keeps tool results small, keeps sensitive fields on the server, and means an Airwallex
response change breaks in one mapper rather than in the UI.

### Errors

`kit.ts` wraps every handler. A thrown error becomes a tool error whose text names the operation
("Getting a quote failed. ..."), and the detail goes to the structured log. Airwallex validation
errors also name the fields Airwallex rejected (`errorDetail` in `airwallex.ts`), so the widget can
say which field to fix.

Logs are one JSON object per line (`src/server/log.ts`), read with `wrangler tail`. They carry the
operation and message, never secrets or card data.

## Widget side

The widget is one HTML file, `dist/ui/app.html`, built by Vite with every view, the CSS and the
Figtree font inlined. It makes no network requests of its own. Everything goes through the host.

When a tool result arrives, `src/ui/main.ts` reads its `view` field and hands the payload to the
matching view from `src/features/views.ts`. The details (streaming input, calling tools, telling
the model what happened, polling) are in [widget-runtime.md](widget-runtime.md).

### One bundle, a new name every build

All tools point at one resource, `ui://airwallex/app-<hash>.html`. The hash is an FNV-1a hash of
the built HTML (`widgetUri` in `kit.ts`), so every build gets a new URI.

That matters because ChatGPT caches widgets by URI, even across "Refresh tools" and new chats. A
fixed URI would keep showing an old widget after a deploy. Old chats still hold old URIs, so the
server also answers any `ui://airwallex/app-{version}.html` with the current HTML
(`src/server/mcp.ts`).

## Two TypeScript projects

Server and widget code share a repo but not a runtime:

- `tsconfig.json` covers the Worker and excludes browser files.
- `tsconfig.ui.json` covers `src/ui` and every `src/features/**/view*.ts` file, with DOM types.

A browser-only helper must be named `view-*.ts`, or the server typecheck will fail on DOM types.
`types.ts` and `src/shared/` are imported by both sides, so they can't use either side's globals.

## What this design leaves out

These are deliberate, and they're the first things to change before a production version:

- **One shared credential.** Everyone with the URL acts as the same sandbox account. Production
  needs per-user Airwallex OAuth and a client per user.
- **A path secret instead of auth.** It's a shared password in a URL.
- **No webhooks.** The payment link and transfer tracker poll every few seconds while they're open.
  A stateless Worker has nowhere to keep a webhook event and no way to push it to an open widget.
  A Durable Object could hold events, and the widget would still poll it or keep a live connection.
- **No persistence.** Nothing is stored between requests.

## Sources

- [MCP Apps specification](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx) and [MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [Airwallex: obtain an access token](https://www.airwallex.com/docs/api/authentication/api_access_token/login) (30-minute tokens)
- [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- Everything else: [references.md](references.md)
