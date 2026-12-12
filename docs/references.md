# References

The specs, SDKs and API docs this project is built on. Links were checked on 2026-12-12.

## MCP and MCP Apps

- [MCP Apps extension](https://github.com/modelcontextprotocol/ext-apps): the `@modelcontextprotocol/ext-apps` SDK, `App` class and `registerAppTool` / `registerAppResource`
- [MCP Apps specification (2026-01-26)](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx): `ui://` resources, tool visibility, `ui/message`, model context updates, display modes
- [basic-host example](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples/basic-host): the reference host used for local testing
- [MCP specification (2025-11-25)](https://modelcontextprotocol.io/specification/2025-11-25) and its [transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) page: Streamable HTTP
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk): `McpServer` and `createMcpHandler`

## Hosts

- [Claude: custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)
- [ChatGPT: developer mode](https://platform.openai.com/docs/guides/developer-mode)
- [OpenAI Apps SDK](https://developers.openai.com/apps-sdk): the `window.openai` API, including `sendFollowUpMessage`

## Airwallex API

- [API reference](https://www.airwallex.com/docs/api)
- [Sandbox environment](https://www.airwallex.com/docs/developer-tools/sandbox-environment): creating a sandbox account and API keys
- [Obtain an access token](https://www.airwallex.com/docs/api/authentication/api_access_token/login): the 30-minute token `src/server/airwallex.ts` caches
- [API key best practices](https://www.airwallex.com/docs/developer-tools/api/api-key-best-practices)
- [Balances](https://www.airwallex.com/docs/api/core_resources/balances/current)
- [Create a quote](https://www.airwallex.com/docs/api/transactional_fx/quotes/create) and [create a conversion](https://www.airwallex.com/docs/api/transactional_fx/conversion/create)
- [Beneficiaries](https://www.airwallex.com/docs/api/payouts/beneficiaries) and [create a transfer](https://www.airwallex.com/docs/api/payouts/transfers/create), including the `request_id` rule
- [Simulate transfer status transitions](https://www.airwallex.com/docs/developer-tools/sandbox-environment/simulation-apis/payouts)
- [Create a payment link](https://www.airwallex.com/docs/api/payments/payment_links/create)
- [Test card numbers](https://www.airwallex.com/docs/payments/test-and-go-live/test-card-numbers), including `4035 5010 0000 0008`
- [Invoices](https://www.airwallex.com/docs/api/billing/invoices)
- [Issuing cards](https://www.airwallex.com/docs/api/issuing/cards)
- [Webhooks](https://www.airwallex.com/docs/developer-tools/webhooks/listen-for-webhook-events): not used here (see [architecture.md](architecture.md#what-this-design-leaves-out))

## Runtime and tooling

- [Cloudflare Workers](https://developers.cloudflare.com/workers/), [secrets](https://developers.cloudflare.com/workers/configuration/secrets/), [Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/) and [real-time logs](https://developers.cloudflare.com/workers/observability/logs/real-time-logs/)
- [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile): builds the widget into one HTML file
- [Zod](https://zod.dev): input validation
- [Vitest](https://vitest.dev) and [Biome](https://biomejs.dev): tests, lint and formatting
