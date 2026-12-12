/** Recent invoices; clicking one opens it in the builder's detail view. */
import { callTool, errorMessage } from "../../ui/bridge";
import { errorBox, h, money, mount, title } from "../../ui/dom";
import type { InvoiceDto, InvoiceSummaryDto } from "./types";
import { chip, displayStatus, renderInvoice } from "./view-detail";

export function renderInvoiceList(root: HTMLElement, invoices: InvoiceSummaryDto[]): void {
  const problem = h("div", {});
  const rows = invoices.map((inv) => {
    const open = h(
      "button",
      { type: "button", class: "rowbtn", "aria-label": `Open invoice ${inv.number || inv.id}` },
      h("span", {}, h("strong", {}, inv.number || "Draft"), h("span", { class: "hint" }, inv.customer_name)),
      h("span", { class: "num" }, money(inv.total, inv.currency)),
      chip(displayStatus(inv)),
    );
    open.addEventListener("click", async () => {
      problem.replaceChildren();
      open.disabled = true;
      try {
        const { invoice } = await callTool<{ invoice: InvoiceDto }>("get_invoice", { invoice_id: inv.id });
        renderInvoice(root, invoice, () => renderInvoiceList(root, invoices));
      } catch (error: unknown) {
        open.disabled = false;
        problem.replaceChildren(errorBox(errorMessage(error)));
      }
    });
    return h("li", {}, open);
  });
  mount(
    root,
    title("Invoices"),
    rows.length ? h("ul", { class: "ledger rows" }, ...rows) : h("p", { class: "hint" }, "No invoices yet."),
    problem,
  );
}
