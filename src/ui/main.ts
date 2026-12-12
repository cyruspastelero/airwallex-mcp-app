import type { BalanceDto } from "../server/schemas";
import { app, applyHostContext } from "./bridge";
import { errorBox, header, mount } from "./dom";
import { renderBalances } from "./views/balances";
import { renderFx } from "./views/fx";
import { renderPaymentLink } from "./views/payment-link";
import { renderTransfer } from "./views/transfer";

const root = document.getElementById("root")!;

interface ViewPayload {
  view?: string;
  balances?: BalanceDto[];
  prefill?: Record<string, unknown>;
}

function render(payload: ViewPayload): void {
  const prefill = payload.prefill ?? {};
  switch (payload.view) {
    case "balances":
      renderBalances(root, payload.balances ?? []);
      return;
    case "fx":
      renderFx(root, prefill);
      return;
    case "payment_link":
      renderPaymentLink(root, prefill);
      return;
    case "transfer":
      void renderTransfer(root, prefill);
      return;
    default:
      // Results of app-only tools (called from a button) also arrive here in
      // some hosts; the view that made the call already handled them.
      return;
  }
}

// Handlers go on before connect() so the first tool result isn't missed.
app.ontoolresult = (result) => {
  if (result.isError) {
    const text = result.content?.find((c) => c.type === "text");
    mount(root, header("Airwallex sandbox"), errorBox(text && "text" in text ? String(text.text) : "The tool failed"));
    return;
  }
  render((result.structuredContent ?? {}) as ViewPayload);
};
app.onhostcontextchanged = (ctx) => applyHostContext(ctx);

await app.connect();
applyHostContext(app.getHostContext());
