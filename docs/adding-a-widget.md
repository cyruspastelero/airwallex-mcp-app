# Adding a widget

Each widget is a **feature**: one folder under `src/features/` with a server half
(its tools) and a view half (what it draws). Both halves are listed in one
registry each, and nothing else needs to change.

```
src/features/<name>/
  types.ts    view id, payload and DTO types. No imports: the server and the widget both use it.
  schema.ts   zod inputs for this feature's tools (server only)
  server.ts   registers the tools; maps raw Airwallex responses to DTOs
  view.ts     renders the widget and calls the feature's action tools
src/features/server.ts   list of server halves
src/features/views.ts    list of view halves
```

## 1. Scaffold it

```bash
npm run new:feature -- global-accounts
```

This writes the four files with a working stub and registers them. Run
`npm run dev`, open the widget in a host (see "Try it" below), and you'll see a
card with a **Run** button that calls the sandbox.

## 2. Two kinds of tool

The split between them is what keeps the model from moving money.

| | `widgetTool` | `actionTool` |
|---|---|---|
| Who calls it | the model | only the widget, from a button |
| What it may do | read, then open the widget pre-filled | anything, including writes |
| Visible to the model | yes | no (`visibility: ["app"]`) |
| Annotated read-only | yes | no |

A widget tool returns `result(text, payload)`:

- `text` is what the model reads. Say what the widget shows and what the person
  does next. If the model shouldn't repeat the figures, say so.
- `payload` is `{ view: "<your view id>", ...data }`. The widget router picks the
  view by `view`.

If the model keeps restating what the widget already shows (ChatGPT tends to
draw tables), use `widgetOnlyResult(text, payload)` instead. The payload then
goes in `_meta`, which hosts pass to the widget but not to the model.

An action tool returns `result(text, data)`, and the view reads `data` from
`callTool<T>(name, args)`.

## 3. Write the server half

```ts
// src/features/global-accounts/server.ts
import { actionTool, type Feature, result, widgetTool } from "../../server/kit";
import { items, str } from "../../server/read";
import { EmptyInput } from "../../server/validation";
import { GLOBAL_ACCOUNTS_VIEW, type GlobalAccountDto } from "./types";

export const globalAccounts: Feature = {
  name: "global-accounts",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_global_accounts",
      title: "Show global accounts",
      operation: "Loading global accounts",
      description: "Show the sandbox account's global accounts (receiving bank accounts).",
      input: EmptyInput,
      async run() {
        const raw = await airwallex.get("/api/v1/global_accounts");
        const accounts: GlobalAccountDto[] = items(raw).map((a) => ({
          country: str(a.country_code),
          nickname: str(a.nick_name),
        }));
        return result(`Showing ${accounts.length} global accounts.`, {
          view: GLOBAL_ACCOUNTS_VIEW,
          accounts,
        });
      },
    });
  },
};
```

Rules of thumb:

- **Validate every input with zod.** Reuse `Currency`, `Amount`, `RequestId` and
  `EmptyInput` from `src/server/validation.ts`.
- **Map, don't forward.** Read raw responses with `obj`, `str`, `num` and `items`
  from `src/server/read.ts` into a small DTO. Never send a raw API body to the
  widget or the model, and never send full account numbers.
- **Writes take a `request_id`** made once per confirm screen in the widget, so a
  double click is refused by Airwallex instead of repeating.
- **Errors name the operation.** `operation: "Loading global accounts"` becomes
  "Loading global accounts failed. <Airwallex's message>".

## 4. Write the view half

```ts
// src/features/global-accounts/view.ts
import { h, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import { GLOBAL_ACCOUNTS_VIEW, type GlobalAccountsPayload } from "./types";

export const globalAccountsView: View<GlobalAccountsPayload> = {
  id: GLOBAL_ACCOUNTS_VIEW,
  render(root, { accounts }) {
    mount(
      root,
      title("Global accounts"),
      h(
        "ul",
        { class: "ledger" },
        ...accounts.map((a) => h("li", {}, h("span", { class: "code" }, a.country), h("span", {}, a.nickname))),
      ),
    );
  },
};
```

What's in the widget toolkit (`src/ui/`):

| Helper | Use |
|---|---|
| `h(tag, attrs, ...children)` | build elements. Text goes in as text nodes, never as HTML. |
| `mount(root, ...)` | replace the widget's content |
| `title`, `outcome`, `errorBox`, `moneyField`, `currencySelect`, `flag`, `busy` | the shared look |
| `callTool<T>(name, args)` | call an action tool; throws with the server's message |
| `tellModel(text)` | quietly tell the model what the person just did |
| `app.sendMessage(...)` | post a message into the chat as the person (use sparingly; quote any untrusted text) |
| `app.openLink({ url })` | open a link through the host |

Styles live in `src/ui/styles.css`. Reuse the existing classes (`ledger`, `btn`,
`btn quiet`, `actions`, `hint`, `steps`) before adding new ones.

### Streaming input (optional)

Hosts can stream a tool's arguments to the widget while the model is still
writing them. To fill the widget as they arrive, add `input` to the view:

```ts
input: {
  tool: "show_global_accounts",
  partial: (root, args) => { /* draw what's there so far */ },
  complete: (root, args) => { /* arguments final; server is running */ },
},
```

`invoice-guard/view.ts` uses this.

## 5. Test it

- Pure logic (matching, mapping) gets a unit test in `test/`. See
  `test/invoice-guard.test.ts`.
- `test/mcp.test.ts` checks that model-visible tools are read-only and that writes
  are app-only. It covers new tools automatically. Add your write tool's name to
  the `writes` list.
- `npm run check` runs format, lint, typecheck, tests and the widget build.

## Try it

`npm run dev` serves the MCP endpoint at
`http://localhost:8787/mcp/<MCP_PATH_SECRET>`. To click through widgets locally,
use the reference host from the MCP Apps repo:

```bash
git clone https://github.com/modelcontextprotocol/ext-apps
cd ext-apps && npm install && cd examples/basic-host
SERVERS='["http://localhost:8787/mcp/<MCP_PATH_SECRET>"]' npx tsx serve.ts
# open http://localhost:8080, pick your tool, Call Tool
```

To try it in Claude or ChatGPT, deploy (`npm run deploy`) and add the connector
URL. Hosts may cache the widget HTML: after a deploy, refresh the connector or
start a new chat.
