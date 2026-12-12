import type { BalanceDto } from "../server/schemas";
import { app, applyHostContext } from "./bridge";
import { errorBox, mount, title } from "./dom";
import { renderBalances } from "./views/balances";
import { renderFx } from "./views/fx";
import { type InvoiceFields, renderInvoiceChecking, renderInvoiceReading, renderInvoiceResult } from "./views/invoice";
import type { CheckResult } from "../server/invoice";
import { renderPaymentLink } from "./views/payment-link";
import { renderTransfer } from "./views/transfer";

const root = document.getElementById("root")!;

interface ViewPayload {
  view?: string;
  balances?: BalanceDto[];
  prefill?: Record<string, unknown>;
  invoice?: InvoiceFields;
  check?: CheckResult;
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
    case "invoice":
      if (payload.invoice && payload.check) renderInvoiceResult(root, payload.invoice, payload.check);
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
    mount(root, title("Airwallex"), errorBox(text && "text" in text ? String(text.text) : "The tool failed"));
    return;
  }
  render((result.structuredContent ?? {}) as ViewPayload);
};
// Invoice Guard streams: fields appear while the model is still writing the call.
const isInvoice = (args: Record<string, unknown> | undefined): args is InvoiceFields & Record<string, unknown> =>
  Boolean(args && "supplier_name" in args);
app.ontoolinputpartial = ({ arguments: args }) => {
  if (isInvoice(args)) renderInvoiceReading(root, args);
};
app.ontoolinput = ({ arguments: args }) => {
  if (isInvoice(args)) renderInvoiceChecking(root, args);
};
app.onhostcontextchanged = (ctx) => applyHostContext(ctx);

await app.connect();
applyHostContext(app.getHostContext());
