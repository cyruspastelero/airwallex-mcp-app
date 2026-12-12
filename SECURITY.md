# Security

## Reporting a problem

This project isn't affiliated with Airwallex. Report problems in this code here, not to
Airwallex. Report problems in Airwallex's own API or services to Airwallex.

Please don't open a public issue for a security problem. Use GitHub's
**Report a vulnerability** button on this repository (Security tab), and
include steps to reproduce. You'll get a reply within a few days.

## What this project protects, and how

This server is built for the Airwallex **sandbox**. The design assumes that
anyone could end up holding the connector URL, so it limits what they can do:

- **No production access.** The API host is a constant in
  `src/server/airwallex.ts`; no setting or environment variable changes it.
- **The model can't move money.** Tools the model sees only open a widget.
  Every write (quote, conversion, payment link, transfer) is an app-only tool
  (`_meta.ui.visibility: ["app"]`) that the widget calls on a person's click.
  The *host* enforces visibility. A client that ignores MCP Apps can still
  call the write tools directly, which is why the next points exist.
- **Access gate.** The MCP endpoint lives at `/mcp/<MCP_PATH_SECRET>`; every
  other path returns 404. The secret is compared in constant time and must be
  at least 16 characters, or every request is refused.
- **Validation at every tool.** zod checks currencies, amounts (positive, at
  most 2 decimals) and caps a transfer at 10,000.
- **Idempotency.** Conversions and transfers carry a `request_id` made once
  per confirm screen. Airwallex refuses a repeated `request_id`, so a second
  click can't pay twice.
- **Least data out.** Only small DTOs reach the widget and the model. Full
  bank account numbers never leave the server; the widget sees the last 4.
- **Untrusted text stays data.** Invoice text is read by the model, but the
  bank-detail comparison runs on the server. Text the widget posts back to the
  chat is reduced to plain characters and quoted.

## Known limits

- One shared sandbox credential per deployment. Per-user Airwallex OAuth is
  the right model for anything beyond a sandbox demo.
- The path secret is a bearer secret in a URL: treat the connector URL like a
  password, and rotate it (`npx wrangler secret put MCP_PATH_SECRET`) if it
  shows up in a screenshot or log.
