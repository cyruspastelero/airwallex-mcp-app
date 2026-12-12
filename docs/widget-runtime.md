# Widget runtime

The widget is one HTML page that the host loads into a sandboxed iframe. It can't reach the
network on its own. Everything it does, it asks the host to do, through the MCP Apps `App` class
from `@modelcontextprotocol/ext-apps`. This page covers that side: `src/ui/` and the
`view*.ts` files in each feature.

## Lifecycle

```mermaid
sequenceDiagram
  participant Host
  participant Main as src/ui/main.ts
  participant View as feature view

  Host->>Main: load app.html
  Main->>Main: set handlers, then app.connect()
  Main->>Main: apply theme, colours, fonts
  opt host streams tool input
    Host->>Main: ontoolinputpartial (args so far)
    Main->>View: input.partial(root, args)
    Host->>Main: ontoolinput (final args)
    Main->>View: input.complete(root, args)
  end
  Host->>Main: ontoolresult
  Main->>View: render(root, payload) for payload.view
  Host->>Main: onhostcontextchanged (theme switch)
```

`main.ts` sets every handler before `app.connect()`, so the first notification can't be missed.

## Routing a result to a view

Every widget tool returns a payload with a `view` id, for example `{ view: "fx", ... }`. `main.ts`
keeps a map of the views listed in `src/features/views.ts` and calls `render` on the one whose `id`
matches.

The payload comes from one of two places (`toolData` in `src/shared/protocol.ts`):

| Server helper | Payload travels in | Who sees it |
|---|---|---|
| `result(text, data)` | `structuredContent` | the model and the widget |
| `widgetOnlyResult(text, data)` | `_meta["airwallex/widget"]` | the widget only |

Use `widgetOnlyResult` when the model would only repeat what the widget already shows. ChatGPT
re-draws tables from `structuredContent` even when told not to, so lists, balances and charts go
widget-only.

If a result is an error, `main.ts` draws "Something went wrong" with the server's message, which
names the operation that failed.

Some hosts also deliver the results of the widget's own button calls to `ontoolresult`. Those
carry no `view`, so `main.ts` ignores them; the view that made the call already handled the reply.

## The view contract

```ts
interface View<Payload> {
  id: string;                                   // matches payload.view
  render(root: HTMLElement, payload: Payload): void | Promise<void>;
  input?: {                                     // optional: fill while the model writes
    tool: string;
    partial?(root: HTMLElement, args: Record<string, unknown>): void;
    complete?(root: HTMLElement, args: Record<string, unknown>): void;
  };
}
```

`input` is how Invoice Guard and Bulk payouts fill in row by row while the model is still writing
the tool call. Hosts that don't stream input skip it and go straight to `render`.

## Talking to the host

All of these live in `src/ui/bridge.ts`. Views use the helpers, never `app` directly.

| Helper | Wraps | Use it to |
|---|---|---|
| `callTool(name, args)` | `app.callServerTool` | Run one of the feature's action tools from a button. Returns the tool's data, or throws with the server's message. |
| `tellModel(text)` | `app.updateModelContext` | Quietly tell the model what happened ("Converted 1,000 USD ..."), so its next reply is current. Nothing shows in the chat. |
| `askModel(text)` | `window.openai.sendFollowUpMessage`, else `app.sendMessage` | Post a message as if the person typed it (Invoice Guard's **Hold and ask supplier**, the chart's **Ask about this**). |
| `poll(task, opts)` | `setTimeout` | Re-run a check until it's done, the widget leaves the page, or time runs out. |
| `displayModeButton(...)` | `app.requestDisplayMode` | Offer full screen or picture-in-picture, where the host allows it. |
| `applyHostContext(ctx)` | `applyDocumentTheme`, `applyHostStyleVariables`, `applyHostFonts` | Match the host's light or dark theme, colours and fonts. |

`askModel` checks for ChatGPT's own API first. ChatGPT accepts the MCP Apps message request but
doesn't post anything, while `sendFollowUpMessage` works.

## Polling instead of push

The payment link and the transfer tracker keep watching after the chat has moved on:

| Widget | Checks | Every | Stops when |
|---|---|---|---|
| Payment link | `get_payment_link` | 4 s | it's paid (one-time links), 20 minutes pass, or the widget is gone |
| Transfer tracker | `get_transfer` | 5 s | the transfer reaches a final state, 15 minutes pass, or the widget is gone |

When the payment link sees `PAID`, it switches to **Paid** and calls `tellModel`, so the model knows
without being asked. There's no webhook; see the end of [architecture.md](architecture.md).

## Writes from the widget

A view that writes (convert, pay, create, refund) follows the same steps:

1. Make a `request_id` once per confirm screen. Airwallex refuses a second request with the same
   id, so a double click can't pay twice. A corrected resubmit gets a fresh one.
2. Ask for a confirm step on anything that can't be undone (finalize an invoice, mark as paid, the
   dispute simulations).
3. Call the action tool with `callTool`, show the result, then `tellModel` what happened.

## Styling

`src/ui/styles.css` holds the shared look, and each feature can import its own `view.css`. Colours
come from the host's CSS variables where it provides them, so the widget follows Claude's and
ChatGPT's themes, light or dark. The Figtree font is inlined, so text looks the same in every host.

DOM is built with the small `h(tag, attrs, ...children)` helper in `src/ui/dom.ts`. It skips
`null`, `undefined` and `false` children, so optional parts (like a display-mode button the host
doesn't offer) can go straight into the list.

## Sources

- [MCP Apps SDK](https://github.com/modelcontextprotocol/ext-apps) and [specification](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx): `App`, tool input streaming, `updateModelContext`, `ui/message`, display modes
- [OpenAI Apps SDK](https://developers.openai.com/apps-sdk): `window.openai.sendFollowUpMessage`
- [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile)
