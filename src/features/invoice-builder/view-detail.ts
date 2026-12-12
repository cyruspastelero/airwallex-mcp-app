/** One invoice: status, lines, link, payments, and the buttons that move it along. */
import { statusLabel } from "../../shared/format";
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, errorBox, h, money, mount, title } from "../../ui/dom";
import type { InvoiceDto } from "./types";
import { linkRow } from "./view-link";

export const chip = (status: string): HTMLElement =>
  h("span", { class: `chip s-${status.toLowerCase()}` }, statusLabel(status));

/** The state shown to the person: a finalized, paid invoice reads as "Paid". */
export const displayStatus = (i: { status: string; payment_status: string }): string =>
  i.status === "FINALIZED" && i.payment_status === "PAID" ? "PAID" : i.status;

function linesTable(invoice: InvoiceDto): HTMLElement {
  return h(
    "div",
    { class: "scroll" },
    h(
      "table",
      { class: "lines" },
      h("thead", {}, h("tr", {}, ...["Description", "Qty", "Unit", "Amount"].map((t) => h("th", {}, t)))),
      h(
        "tbody",
        {},
        ...invoice.lines.map((l) =>
          h(
            "tr",
            {},
            h("td", {}, l.description),
            h("td", { class: "num" }, String(l.quantity)),
            h("td", { class: "num" }, money(l.unit_amount, invoice.currency)),
            h("td", { class: "num" }, money(l.amount, invoice.currency)),
          ),
        ),
      ),
      h(
        "tfoot",
        {},
        h(
          "tr",
          {},
          h("td", { colspan: 3 }, "Total"),
          h("td", { class: "num" }, money(invoice.total, invoice.currency)),
        ),
      ),
    ),
  );
}

function payments(invoice: InvoiceDto): HTMLElement | null {
  if (!invoice.transactions.length) return null;
  return h(
    "section",
    {},
    h("h2", {}, "Payments"),
    h(
      "ul",
      { class: "ledger" },
      ...invoice.transactions.map((t) =>
        h(
          "li",
          {},
          h(
            "span",
            {},
            h("strong", {}, `${statusLabel(t.type)} ${statusLabel(t.status).toLowerCase()}`),
            h("span", { class: "hint" }, t.at ? new Date(t.at).toLocaleString() : ""),
          ),
          h("span", { class: "num" }, money(t.amount, t.currency || invoice.currency)),
        ),
      ),
    ),
  );
}

interface Step {
  tool: string;
  label: string;
  done: string;
  busy: string;
  quiet?: boolean;
}

const FINALIZE: Step = {
  tool: "finalize_invoice",
  label: "Finalize invoice",
  done: "Finalized",
  busy: "Finalizing…",
};
const PAID: Step = {
  tool: "mark_invoice_paid",
  label: "Mark as paid",
  done: "Marked as paid",
  busy: "Marking…",
  quiet: true,
};
const VOID: Step = {
  tool: "void_invoice",
  label: "Void invoice",
  done: "Voided",
  busy: "Voiding…",
  quiet: true,
};

export function renderInvoice(root: HTMLElement, invoice: InvoiceDto, onBack?: () => void): void {
  const problem = h("div", {});
  const actions = h("div", { class: "actions" });
  const open = invoice.status === "FINALIZED" && invoice.payment_status !== "PAID";

  const run = async (step: Step, button: HTMLButtonElement): Promise<void> => {
    problem.replaceChildren();
    busy(button, step.busy);
    try {
      const { invoice: next } = await callTool<{ invoice: InvoiceDto }>(step.tool, {
        invoice_id: invoice.id,
      });
      tellModel(`The user ${step.done.toLowerCase()} invoice ${next.number || next.id} in the widget.`);
      renderInvoice(root, next, onBack);
    } catch (error: unknown) {
      busy(button, null);
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  };

  const stepButton = (step: Step): HTMLButtonElement => {
    const b = h("button", { type: "button", class: step.quiet ? "btn quiet" : "btn" }, step.label);
    b.addEventListener("click", () => void run(step, b));
    return b;
  };

  /** Finalize, mark as paid and void can't be undone, so each asks once, in place. */
  const confirmStep = (step: Step, sentence: string, yes: string, no: string, danger = false): void => {
    const sure = stepButton({ ...step, label: yes });
    if (danger) sure.className = "btn danger";
    const keep = h("button", { type: "button", class: "btn quiet" }, no);
    keep.addEventListener("click", draw);
    actions.replaceChildren(h("p", { class: "hint", role: "alert" }, sentence), sure, keep);
  };
  const askButton = (step: Step, ask: () => void): HTMLButtonElement => {
    const b = h("button", { type: "button", class: step.quiet ? "btn quiet" : "btn" }, step.label);
    b.addEventListener("click", ask);
    return b;
  };
  const confirmFinalize = (): void =>
    confirmStep(FINALIZE, "Finalizing locks the invoice and can't be undone.", "Yes, finalize", "Cancel");
  const confirmPaid = (): void =>
    confirmStep(
      PAID,
      "This marks the invoice as paid without a payment and can't be undone.",
      "Yes, mark as paid",
      "Cancel",
    );
  const confirmVoid = (): void =>
    confirmStep(
      VOID,
      "Voiding can't be undone. The customer will no longer be able to pay.",
      "Yes, void",
      "Keep invoice",
      true,
    );

  function draw(): void {
    const voidButton = h("button", { type: "button", class: "btn quiet" }, VOID.label);
    voidButton.addEventListener("click", confirmVoid);
    actions.replaceChildren(
      ...(invoice.status === "DRAFT" ? [askButton(FINALIZE, confirmFinalize)] : []),
      ...(open ? [askButton(PAID, confirmPaid), voidButton] : []),
      ...(onBack ? [backButton(onBack)] : []),
    );
  }
  draw();

  mount(
    root,
    title("Invoice", chip(displayStatus(invoice))),
    h(
      "p",
      { class: "who" },
      h("strong", {}, invoice.number || "Draft invoice"),
      h(
        "span",
        { class: "hint" },
        ` ${invoice.customer_name}${invoice.customer_email ? ` · ${invoice.customer_email}` : ""}`,
      ),
    ),
    linesTable(invoice),
    invoice.due_at ? h("p", { class: "hint" }, `Due ${new Date(invoice.due_at).toLocaleDateString()}`) : null,
    invoice.hosted_url ? linkRow("Invoice payment link", invoice.hosted_url, "Open invoice") : null,
    payments(invoice),
    actions,
    problem,
  );
}

function backButton(onBack: () => void): HTMLButtonElement {
  const b = h("button", { type: "button", class: "btn link" }, "Back to invoices");
  b.addEventListener("click", onBack);
  return b;
}
