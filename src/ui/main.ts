/**
 * Widget entry. Routes each tool result to the feature view named by
 * `structuredContent.view`; features register in src/features/views.ts.
 */
import { views } from "../features/views";
import { WIDGET_DATA_KEY } from "../shared/protocol";
import { app, applyHostContext } from "./bridge";
import { errorBox, mount, title } from "./dom";
import type { View } from "./view";

const root = document.getElementById("root");
if (!root) throw new Error("Widget markup is missing #root");

const byId = new Map<string, View<unknown>>(views.map((v) => [v.id, v as View<unknown>]));

/** The view that streams input for the tool this widget was opened by, if any. */
function streamingView(): View<unknown> | undefined {
  const tool = app.getHostContext()?.toolInfo?.tool.name;
  return tool ? (views.find((v) => v.input?.tool === tool) as View<unknown> | undefined) : undefined;
}

// Handlers go on before connect() so the first notification isn't missed.
app.ontoolinputpartial = ({ arguments: args }) => {
  if (args) streamingView()?.input?.partial?.(root, args);
};

app.ontoolinput = ({ arguments: args }) => {
  if (args) streamingView()?.input?.complete?.(root, args);
};

app.ontoolresult = (result) => {
  if (result.isError) {
    const text = result.content?.find((c) => c.type === "text");
    mount(
      root,
      title("Something went wrong"),
      errorBox(text && "text" in text ? String(text.text) : "The tool failed"),
    );
    return;
  }
  const widgetData = (result._meta as Record<string, unknown> | undefined)?.[WIDGET_DATA_KEY];
  const payload = (result.structuredContent ?? widgetData ?? {}) as { view?: unknown };
  // Results of action tools (called from a button) can also arrive here in
  // some hosts; they carry no `view`, and the view that called them handled them.
  const view = typeof payload.view === "string" ? byId.get(payload.view) : undefined;
  void view?.render(root, payload);
};

app.onhostcontextchanged = (ctx) => applyHostContext(ctx);

await app.connect();
applyHostContext(app.getHostContext());
