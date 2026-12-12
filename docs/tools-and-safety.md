# Tools and safety

The model can read your chat and fill in a form. It shouldn't be the one that decides to send
money. This page covers how the server keeps those two things apart, and which parts are enforced
by whom.

## Two kinds of tool

Every tool is registered through one of two helpers in `src/server/kit.ts`:

| | `widgetTool` | `actionTool` |
|---|---|---|
| Called by | the model | the widget, from a button |
| Can do | read, then open the widget pre-filled | anything, writes included |
| Visible to the model | yes | no, `_meta.ui.visibility: ["app"]` |
| Annotation | `readOnlyHint: true` | none |
| Count | 16 | 49 |

So when you say "pay the US supplier 25 USD", the model calls `show_transfer_form` with what it
understood. That call reads your saved recipients and opens a filled-in form. Nothing is sent
until you press **Send**, which calls `create_transfer` from the widget.

`test/mcp.test.ts` pins this down:

- `shows_the_model_only_the_widget_openers` lists the 16 model tools by name. A new tool is
  button-only unless someone adds it to that list on purpose.
- `keeps_every_write_tool_app_only` and `only_lets_the_model_call_read_only_widget_tools` fail if
  a write slips into the model's view.

## Who enforces what

Visibility is a hint to the host. Claude and ChatGPT respect it, but a client that ignores MCP
Apps could call `create_transfer` directly. So the server doesn't rely on it alone:

| Guard | Enforced by | Where |
|---|---|---|
| Writes hidden from the model | the host | `_meta.ui.visibility` in `kit.ts` |
| Sandbox only | the server | `SANDBOX_BASE_URL` constant in `src/server/airwallex.ts`, no env override |
| Only holders of the URL get in | the server | path gate, `src/server/gate.ts` |
| Inputs are well formed | the server | zod schema on every tool (`schema.ts` per feature) |
| At most 10,000 per transfer | the server | `MAX_TRANSFER_AMOUNT` in `src/features/payout/types.ts` |
| A double click doesn't pay twice | the widget and Airwallex | one `request_id` per confirm screen; Airwallex refuses a repeated one ([transfers](https://www.airwallex.com/docs/api/payouts/transfers/create), [conversions](https://www.airwallex.com/docs/api/transactional_fx/conversion/create)) |

## Inputs

Each feature's `schema.ts` validates before a handler runs. The common rules:

- Currencies are 3-letter ISO codes.
- Amounts are positive with at most 2 decimals.
- Ids that end up in a URL path are checked against a strict pattern, so a pasted string can't
  turn into a different path.

A validation failure comes back as a tool error, and the widget shows its message.

## Data that stays out of the chat

- **Card numbers.** `reveal_card_details` is app-only, so the PAN and CVV go straight to the widget.
  The model never sees them, and the widget hides them again after 30 seconds.
- **Account numbers.** DTOs carry the last 4 digits. Full numbers stay on the server.
- **Big lists.** Balances, tables and charts use `widgetOnlyResult`, so the data reaches the widget
  through `_meta` and isn't repeated in the model's context.

## Untrusted text

An invoice pasted into the chat is untrusted. The model reads it and passes the details as tool
input, but Invoice Guard compares the bank details against the saved recipient on the server. A
crafted invoice can't talk the check into passing.

When Invoice Guard posts **Hold and ask supplier** into the chat, the invoice's own values are reduced
to plain characters, cut short and quoted as data, so they can't smuggle instructions into the next
turn.

## The path secret

Claude and ChatGPT custom connectors can't send a custom header, so the secret is in the URL:
`/mcp/<MCP_PATH_SECRET>`. The gate:

- refuses everything if the secret is missing or shorter than 16 characters
- compares in constant time
- answers every other path with a plain 404

Treat the connector URL like a password. If it shows up in a screenshot or a log, rotate it with
`npx wrangler secret put MCP_PATH_SECRET` and update the connector.

To report a security problem, see [SECURITY.md](../SECURITY.md).

## Sources

- [MCP Apps specification](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx): tool `visibility`
- [Airwallex: create a transfer](https://www.airwallex.com/docs/api/payouts/transfers/create) and [create a conversion](https://www.airwallex.com/docs/api/transactional_fx/conversion/create): `request_id` rules
- [Airwallex: API key best practices](https://www.airwallex.com/docs/developer-tools/api/api-key-best-practices)
- [Cloudflare Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
