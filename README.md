<p align="center"><img src="docs/images/logo.svg" width="96" alt=""></p>

<h1 align="center">Airwallex MCP Apps</h1>

> [!IMPORTANT]
> **Unofficial project. Not affiliated with Airwallex in any way.** Airwallex didn't make,
> endorse, sponsor or review it, and doesn't support it. It's an independent demo that calls
> Airwallex's public sandbox API. "Airwallex" is used here only to name that API, and the
> trademark belongs to its owner.

Interactive Airwallex widgets that open right inside Claude and ChatGPT.
They're built on [MCP Apps](https://github.com/modelcontextprotocol/ext-apps)
and run on Cloudflare Workers against the Airwallex **sandbox**.

You ask in plain words ("pay this invoice", "convert 1,000 USD to EUR"). The
assistant opens a widget with what it understood already filled in, and you
check it and click. The model can open widgets, but only your click moves money.

<p align="center"><img src="docs/images/invoice-guard.png" width="560" alt="Invoice Guard widget flagging that an invoice's IBAN differs from the saved recipient"></p>

## What's inside

| Ask the assistant | Widget |
|---|---|
| *Paste an invoice:* "pay this" | **Invoice Guard.** Checks the invoice's bank details against the saved recipient. If they changed (a classic invoice-fraud pattern), it blocks payment until you hold it or pay the account on file. |
| "Convert 1,000 USD to EUR" | **FX.** Live rate held for 15 minutes, with a countdown, then one click to convert. Recent conversions are listed underneath. |
| "Make a payment link for $120" | **Payment link.** Creates the link, with Copy, Open and a QR code. |
| "Pay the US supplier 25 USD" | **Payout.** Pick the recipient, review, send. |
| "Show my balances" | **Balances.** Every currency with money in it, under your business name. |
| *Paste a list:* "pay these suppliers" | **Bulk payouts.** The table fills in while the model reads your list. Each row is matched to a saved recipient, problems are flagged, amounts are editable, and one click pays the rows that are ready. |
| "Where's my last transfer?" | **Transfer tracker.** Scheduled, Processing, Sent, Paid, updating on its own every 5 seconds. Can stay pinned while you keep chatting, where the host supports it. |
| "Show my team card" | **Virtual card.** Reveal the number and CVV to you only (the model never gets them, and they hide after 30 seconds), freeze it, see and edit its spending limits, and try a purchase to see it approved or declined. A purchase can be held, then captured, reversed or refunded. |
| "Invoice Maya for 2 design sprints at $450" | **Invoice builder.** Customer, lines and due date filled in from the chat. Create a draft, finalize it, then copy the payment link, mark it paid or void it. "Show my invoices" opens the list. |
| "Show my plans and subscriptions" | **Plans.** Products and prices, coupons, meters and subscriptions. Create a plan or a coupon, and start a subscription through a hosted checkout. |
| "Show recent payments from customers" | **Payments.** Card payments with their status. Open one to refund it in part or in full. Disputes can be accepted, and the sandbox can raise a test dispute. |
| "Add a UK payee, Lumen Prints Ltd" | **Add a payee.** The form follows Airwallex's rules for the bank country and currency. Check the account exists, validate, then save. |
| "How can customers pay me by bank transfer?" | **Receive money.** Your receiving account details per currency, each with Copy, plus recent incoming transfers, deposits and linked banks. |
| "Show my bills and spend" | **Spend.** Bills, vendors and card expenses. |
| "Chart my USD cash flow" | **Cash flow.** Money in and out by hour or day. Click a bar to see what moved, then **Ask about this** to send it to the chat. Opens full screen where the host allows. |

A new payment link also waits for payment: pay it on the checkout page with the
sandbox test card `4035 5010 0000 0008`, and the widget switches to **Paid**.
There's no webhook: the widget checks the link every 4 seconds while it's open.

<p align="center">
  <img src="docs/images/fx.png" width="400" alt="FX widget with a held rate and a Convert button">
  <img src="docs/images/balances.png" width="400" alt="Balances widget listing currencies with flags">
</p>

### Why MCP Apps

A chat on its own can read a messy invoice but shouldn't be trusted to move money.
A web form can move money safely but can't read your chat. These widgets do both:

- **The chat fills the widget.** The model passes what it read (supplier, amount,
  IBAN) as tool input. Invoice Guard even fills in field by field while the model
  is still writing.
- **Writes are app-only tools.** The model never sees them, and they run only
  when the widget calls them from a button.
- **The widget reports back.** It quietly tells the model what happened, so the
  next reply is current. Invoice Guard's **Hold and ask supplier** and the chart's
  **Ask about this** post a message into the chat for you.
- **The widget keeps working.** The tracker and payment link check for changes
  on their own after the chat has moved on.
- **Some data stays out of the chat.** Card numbers go from a button-only tool
  straight to the widget, and balances and charts reach the widget without being
  repeated in the model's reply.

## How it works

```mermaid
flowchart LR
  You((You)) -- "pay this invoice" --> Model
  subgraph Host["Claude or ChatGPT"]
    Model
    Widget["Widget iframe"]
  end
  Model -- "read-only tool:<br/>open widget, pre-filled" --> Worker
  Widget -- "button-only tool:<br/>your click" --> Worker
  Worker["Cloudflare Worker<br/>MCP server"] --> AWX["Airwallex sandbox API"]
  Worker -- "one HTML bundle" --> Widget
```

- **One Worker, one widget bundle.** The Worker is a stateless MCP server. Every widget lives in
  one HTML file that Vite builds with fonts inlined, so it makes no requests of its own.
- **The model opens, you confirm.** The 16 tools the model sees are read-only. The other 49,
  every write among them, are app-only: only the widget can call them, from a button.
- **The server doesn't trust the host.** The sandbox host is hardcoded, every input goes through
  zod, writes carry an idempotency key, and a transfer is capped at 10,000.
- **One folder per widget.** `src/features/<name>/` holds its tools, schemas, types and view.

## Run your own

You need Node 22+, a free [Cloudflare](https://dash.cloudflare.com/sign-up)
account, and an [Airwallex sandbox](https://www.airwallex.com/docs/developer-tools/sandbox-environment)
account with an API key.

```bash
git clone https://github.com/cyruspastelero/airwallex-mcp-app && cd airwallex-mcp-app
npm install
cp .dev.vars.example .dev.vars    # paste your sandbox client ID and API key
npm run secret                    # prints a random value: paste it as MCP_PATH_SECRET
npm run seed                      # adds the demo supplier that the sample invoices use
npm run dev                       # http://localhost:8787
npm run smoke -- http://localhost:8787 <MCP_PATH_SECRET>
```

### Deploy

```bash
npx wrangler login
npx wrangler secret put AIRWALLEX_CLIENT_ID
npx wrangler secret put AIRWALLEX_API_KEY
npx wrangler secret put MCP_PATH_SECRET      # use a new value, not your local one
npm run deploy
```

Your connector URL is `https://airwallex-mcp-app.<your-subdomain>.workers.dev/mcp/<MCP_PATH_SECRET>`.
Treat it like a password: anyone with it can use your sandbox account.

### Connect

- **Claude:** Settings → Connectors → Add custom connector → paste the URL.
- **ChatGPT:** Settings → Apps & Connectors → Advanced → turn on Developer mode,
  then Create, paste the URL, and set authentication to none.

Then try it: paste [`demo/invoice-changed-bank.txt`](demo/invoice-changed-bank.txt)
into the chat and say "pay this".

After you deploy a change, hosts may keep showing the old widget. Refresh the
connector or start a new chat. More commands, tests and CI are in
[docs/development.md](docs/development.md).

## Add your own widget

```bash
npm run new:feature -- global-accounts
```

This creates `src/features/global-accounts/` with a working widget, a tool the
model calls to open it, and a button-only tool for the widget, and registers both.
[docs/adding-a-widget.md](docs/adding-a-widget.md) walks through the rest.

## Documentation

| Page | What it covers |
|---|---|
| [Architecture](docs/architecture.md) | The request flow, the Worker, the MCP server and the widget bundle |
| [Tools and safety](docs/tools-and-safety.md) | Widget tools vs action tools, and who enforces what |
| [Widget runtime](docs/widget-runtime.md) | Routing, streaming input, talking to the host, polling |
| [Widget reference](docs/widgets.md) | Every widget, its tools and its Airwallex endpoints |
| [Hosts](docs/hosts.md) | Claude, ChatGPT and local testing, and the quirks we handle |
| [Development](docs/development.md) | Config, commands, tests, CI, deploy, logs |
| [Adding a widget](docs/adding-a-widget.md) | A step-by-step guide to a new feature |
| [References](docs/references.md) | Specs, SDKs and API docs this is built on |

## Limits

- **Sandbox only, on purpose.** Running against a live account safely needs
  per-user Airwallex OAuth instead of one shared API key behind a URL secret.
- **The path secret is the only gate.** Everyone with the URL shares one sandbox
  account.
- **Transfer simulation may fail.** The sandbox's transfer status simulation
  returned errors on our account; the tracker still follows real status changes.
- **Challenging a dispute needs evidence files**, which this server can't upload
  yet, so Airwallex refuses the challenge. Accepting works.
- **Spend shows empty lists in a fresh sandbox.** The API can read bills and
  vendors but not create them.
- **The host enforces tool visibility.** A client that ignores MCP Apps can call
  the write tools directly. The sandbox host, validation and transfer cap still
  apply.

## References

Specs, SDKs and API docs used here are listed in [docs/references.md](docs/references.md).

## License and disclaimer

[MIT](LICENSE). This is an independent project with no affiliation with Airwallex whatsoever. It
isn't made, endorsed or supported by Airwallex, Anthropic, OpenAI or Cloudflare. Product names
belong to their owners and are used only to say what this project works with. For help with
Airwallex's API, use Airwallex's own [documentation](https://www.airwallex.com/docs/api), not
this repo.
