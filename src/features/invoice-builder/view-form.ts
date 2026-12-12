/** The draft form: customer, currency, due date, editable lines, running total. */
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, currencySelect, errorBox, h, money, mount, title } from "../../ui/dom";
import { daysUntil, invoiceTotal, lineAmount, lineProblem } from "./logic";
import {
  type BillingCustomerDto,
  type InvoiceBuilderPayload,
  type InvoiceDto,
  type LineDraft,
  MAX_INVOICE_LINES,
} from "./types";
import { renderInvoice } from "./view-detail";

const NEW_CUSTOMER = "__new__";

function plusDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export function renderBuilder(root: HTMLElement, payload: InvoiceBuilderPayload): void {
  if (payload.invoice) {
    renderInvoice(root, payload.invoice);
    return;
  }

  let customers = payload.customers;
  const lines: LineDraft[] = payload.lines.length
    ? payload.lines.map((l) => ({ ...l }))
    : [{ description: "", quantity: 1, unit_amount: 0 }];
  // Made once per form, so a double click or a retry replays instead of duplicating.
  let customerRequestId = crypto.randomUUID();
  let draftRequestId = crypto.randomUUID();

  const customer = h("select", { name: "customer", "aria-label": "Customer" });
  const fillCustomers = (selected: string): void => {
    customer.replaceChildren(
      ...(customers.length
        ? []
        : [h("option", { value: "", disabled: true, selected: !selected }, "No customers yet")]),
      ...customers.map((c) =>
        h(
          "option",
          { value: c.id, selected: c.id === selected },
          c.name ? `${c.name} (${c.email})` : c.email,
        ),
      ),
      h(
        "option",
        { value: NEW_CUSTOMER, selected: selected === NEW_CUSTOMER || (!selected && !customers.length) },
        "New customer…",
      ),
    );
  };
  fillCustomers(payload.customer?.id ?? customers[0]?.id ?? "");

  const name = h("input", { name: "name", maxlength: 100, autocomplete: "off", placeholder: "Maya Chen" });
  const email = h("input", {
    name: "email",
    type: "email",
    maxlength: 200,
    autocomplete: "off",
    placeholder: "maya@example.com",
  });
  const fresh = h(
    "div",
    { class: "pair" },
    h("label", {}, "Customer name", name),
    h("label", {}, "Customer email", email),
  );
  const syncFresh = (): void => {
    fresh.hidden = customer.value !== NEW_CUSTOMER;
  };
  customer.addEventListener("change", syncFresh);
  syncFresh();

  const currency = currencySelect("currency", payload.currency, "Currency");
  const due = h("input", {
    name: "due",
    type: "date",
    min: plusDays(0),
    value: plusDays(14),
    required: true,
  });

  const total = h("strong", { class: "num" });
  const body = h("tbody", {});
  const recount = (): void => {
    total.textContent = money(invoiceTotal(lines), currency.value);
    body.querySelectorAll<HTMLElement>("[data-amount]").forEach((cell, i) => {
      const l = lines[i];
      cell.textContent = l ? money(lineAmount(l), currency.value) : "";
    });
  };
  currency.addEventListener("change", recount);

  const drawLines = (): void => {
    body.replaceChildren(
      ...lines.map((l, i) =>
        lineRow(
          l,
          i,
          () => {
            lines.splice(i, 1);
            drawLines();
          },
          recount,
        ),
      ),
    );
    add.disabled = lines.length >= MAX_INVOICE_LINES;
    recount();
  };
  const add = h("button", { type: "button", class: "btn quiet" }, "Add line");
  add.addEventListener("click", () => {
    lines.push({ description: "", quantity: 1, unit_amount: 0 });
    drawLines();
  });

  const problem = h("div", {});
  const create = h("button", { type: "submit", class: "btn" }, "Create draft");
  const form = h(
    "form",
    { class: "fields", novalidate: true },
    h("div", { class: "pair" }, h("label", {}, "Customer", customer), h("label", {}, "Currency", currency)),
    fresh,
    h("label", {}, "Due date", due),
    h(
      "div",
      { class: "scroll" },
      h(
        "table",
        { class: "lines edit" },
        h(
          "thead",
          {},
          h("tr", {}, ...["Description", "Qty", "Unit amount", "Amount", ""].map((t) => h("th", {}, t))),
        ),
        body,
      ),
    ),
    h("div", { class: "addrow" }, add, h("span", { class: "sum" }, "Total ", total)),
    h(
      "div",
      { class: "actions" },
      create,
      h("span", { class: "hint" }, "Nothing reaches the customer until you finalize."),
    ),
    problem,
  );
  drawLines();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    problem.replaceChildren();
    const issue =
      lines.map(lineProblem).find(Boolean) || customerProblem(customer.value, name.value, email.value);
    if (issue) return void problem.replaceChildren(errorBox(issue));
    busy(create, "Creating…");
    try {
      let customerId = customer.value;
      if (customerId === NEW_CUSTOMER) {
        const made = await callTool<{ customer: BillingCustomerDto }>("create_billing_customer", {
          request_id: customerRequestId,
          name: name.value.trim(),
          email: email.value.trim(),
        });
        customers = [made.customer, ...customers.filter((c) => c.id !== made.customer.id)];
        fillCustomers(made.customer.id);
        syncFresh();
        customerId = made.customer.id;
      }
      const { invoice } = await callTool<{ invoice: InvoiceDto }>("create_draft_invoice", {
        request_id: draftRequestId,
        customer_id: customerId,
        currency: currency.value,
        due_in_days: daysUntil(due.value),
        lines: lines.map((l) => ({ ...l, description: l.description.trim() })),
      });
      tellModel(
        `The user created draft invoice ${invoice.number || invoice.id} for ${money(invoice.total, invoice.currency)} in the widget.`,
      );
      renderInvoice(root, invoice);
    } catch (error: unknown) {
      // A corrected resubmit is a new request, not a replay.
      customerRequestId = crypto.randomUUID();
      draftRequestId = crypto.randomUUID();
      busy(create, null);
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  });

  mount(root, title("Invoice builder"), form);
}

function customerProblem(choice: string, name: string, email: string): string {
  if (choice !== NEW_CUSTOMER) return choice ? "" : "Pick a customer";
  if (!name.trim()) return "Add the customer's name";
  return /^\S+@\S+\.\S+$/.test(email.trim()) ? "" : "Add a valid customer email";
}

function lineRow(line: LineDraft, index: number, remove: () => void, recount: () => void): HTMLElement {
  const n = index + 1;
  const bind = (input: HTMLInputElement, set: (v: string) => void): HTMLInputElement => {
    input.addEventListener("input", () => {
      set(input.value);
      recount();
    });
    return input;
  };
  const del = h("button", { type: "button", class: "btn link", "aria-label": `Remove line ${n}` }, "Remove");
  del.addEventListener("click", remove);
  return h(
    "tr",
    {},
    h(
      "td",
      {},
      bind(
        h("input", {
          value: line.description,
          maxlength: 200,
          placeholder: "Design work",
          "aria-label": `Line ${n} description`,
        }),
        (v) => {
          line.description = v;
        },
      ),
    ),
    h(
      "td",
      { class: "q" },
      bind(
        h("input", {
          type: "number",
          min: "1",
          step: "1",
          value: line.quantity,
          "aria-label": `Line ${n} quantity`,
        }),
        (v) => {
          line.quantity = Number(v);
        },
      ),
    ),
    h(
      "td",
      { class: "u" },
      bind(
        h("input", {
          type: "number",
          min: "0.01",
          step: "0.01",
          value: line.unit_amount || "",
          placeholder: "0.00",
          "aria-label": `Line ${n} unit amount`,
        }),
        (v) => {
          line.unit_amount = Number(v);
        },
      ),
    ),
    h("td", { class: "num", "data-amount": "" }),
    h("td", {}, del),
  );
}
