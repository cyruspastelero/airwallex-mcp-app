# Hosts

The same server and the same widget run in Claude, ChatGPT and the MCP Apps reference host. This page
covers connecting each one and the differences we've had to work around.

## Connecting

| Host | How |
|---|---|
| Claude | Settings → Connectors → Add custom connector → paste the URL. |
| ChatGPT | Settings → Apps & Connectors → Advanced → turn on Developer mode, then Create, paste the URL, authentication none. |
| basic-host (local) | Run the reference host from `modelcontextprotocol/ext-apps` and point `SERVERS` at your local URL. Steps in [adding-a-widget.md](adding-a-widget.md#try-it). |

The URL is `https://<your-worker>/mcp/<MCP_PATH_SECRET>`. Both Claude and ChatGPT show it in
their connector settings, so don't screenshot or share that page.

## ChatGPT quirks

Most host differences seen so far are on ChatGPT. Each is handled in code:

| What ChatGPT does | What we do | Where |
|---|---|---|
| Caches the widget HTML by URI, even across "Refresh tools" and new chats | Every build gets a new URI | `widgetUri` in `src/server/kit.ts` |
| Old chats keep the URI they first saw | Any `app-{version}.html` is answered with the current widget | `src/server/mcp.ts` |
| Redraws `structuredContent` as a table in its reply, even when told not to | Data goes in `_meta`, which only the widget sees | `widgetOnlyResult` in `kit.ts` |
| Accepts the MCP Apps `ui/message` request but posts nothing | Use `window.openai.sendFollowUpMessage` when it exists | `askModel` in `src/ui/bridge.ts` |
| Refuses new messages while it's still replying | The button says "Couldn't send. Try again" | cash flow's **Ask about this** |

Two more things apply to any host:

- Some hosts also deliver the results of the widget's own button calls to `ontoolresult`.
  `src/ui/main.ts` ignores results without a `view`.
- Full screen and picture-in-picture buttons only appear when the host offers that mode
  (`hostOffers` in `bridge.ts`).

## Picking the right tool

Hosts route a request to a tool by its description. A plain "Convert 1,000 USD to EUR" sometimes
gets a model answer with no widget. Mentioning the app ("... in Airwallex") opens the widget every
time.

## After a deploy

New URIs mean a new build shows up on the next tool call. If a host still shows the old widget,
refresh the connector or start a new chat.

## Themes

The widget reads the host's theme, colour variables and fonts through `applyHostContext` and
updates when they change, so it follows light and dark mode in both hosts.

## Sources

- [Claude: custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)
- [ChatGPT: developer mode](https://platform.openai.com/docs/guides/developer-mode) and the [OpenAI Apps SDK](https://developers.openai.com/apps-sdk)
- [basic-host example](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples/basic-host)
