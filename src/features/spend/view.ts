import { statusLabel } from "../../shared/format";
import { errorBox, h, money, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import {
  type BillDto,
  type CardExpenseDto,
  type SectionDto,
  SPEND_VIEW,
  type SpendPayload,
  type VendorDto,
} from "./types";
import "./view.css";

const day = (iso: string): string => (iso ? new Date(iso).toLocaleDateString() : "");

const chip = (status: string, good: string[]): HTMLElement =>
  h("span", { class: `spend-chip${good.includes(status) ? " ok" : ""}` }, statusLabel(status || "unknown"));

function facts(pairs: [string, string][]): HTMLElement {
  const dl = h("dl", {});
  for (const [label, value] of pairs) {
    if (value) dl.append(h("dt", {}, label), h("dd", {}, value));
  }
  return h("div", { class: "spend-detail" }, dl);
}

/** A row that opens its detail panel in place. */
function expandable(summary: HTMLElement[], detail: () => HTMLElement): HTMLElement {
  const row = h("button", { type: "button", class: "spend-row", "aria-expanded": "false" }, ...summary);
  const li = h("li", {}, row);
  row.addEventListener("click", () => {
    const open = row.getAttribute("aria-expanded") === "true";
    row.setAttribute("aria-expanded", String(!open));
    if (open) li.querySelector(".spend-detail")?.remove();
    else li.append(detail());
  });
  return li;
}

const cell = (main: string, sub: string): HTMLElement =>
  h("span", {}, h("strong", {}, main), sub ? h("span", { class: "hint" }, sub) : null);

function billRow(b: BillDto): HTMLElement {
  return expandable(
    [
      cell(b.vendor || b.invoice_number || "Bill", b.due_date ? `Due ${day(b.due_date)}` : "No due date"),
      h("span", { class: "num" }, money(b.amount, b.currency || "USD")),
      chip(b.status, ["PAID"]),
    ],
    () =>
      facts([
        ["Vendor", b.vendor],
        ["Invoice number", b.invoice_number],
        ["Description", b.description],
        ["Issued", day(b.issued_date)],
        ["Due", day(b.due_date)],
        ["Accounting sync", b.sync_status ? statusLabel(b.sync_status) : ""],
        ...b.lines.map((l, i): [string, string] => [
          `Line ${i + 1}`,
          `${l.description || "Item"}${l.quantity ? ` x ${l.quantity}` : ""}, ${money(l.total, b.currency || "USD")}`,
        ]),
      ]),
  );
}

function vendorRow(v: VendorDto): HTMLElement {
  return expandable(
    [
      cell(v.name, v.business_name !== v.name ? v.business_name : ""),
      h("span", {}),
      chip(v.status, ["ACTIVE"]),
    ],
    () =>
      facts([
        ["Business name", v.business_name],
        ["Country", v.country],
        ["Address", v.address],
        ["Owner", v.owner_email],
        ...v.contacts.map((c, i): [string, string] => [
          `Contact ${i + 1}`,
          [c.name, c.email, c.phone].filter(Boolean).join(", "),
        ]),
      ]),
  );
}

function expenseRow(e: CardExpenseDto): HTMLElement {
  return expandable(
    [
      cell(e.merchant, [e.card, day(e.date)].filter(Boolean).join(" · ")),
      h("span", { class: "num" }, money(e.amount, e.currency || "USD")),
      chip(e.status, ["APPROVED", "CLEARED"]),
    ],
    () =>
      facts([
        ["Merchant", e.merchant],
        ["Card", e.card],
        ["Date", day(e.date)],
        ["Note", e.description],
      ]),
  );
}

function pane<T>(data: SectionDto<T>, empty: string, row: (item: T) => HTMLElement): HTMLElement {
  if (data.error) return errorBox(data.error);
  if (data.items.length === 0) return h("p", { class: "hint spend-empty" }, empty);
  return h("ul", { class: "spend-rows" }, ...data.items.map(row));
}

export function renderSpend(root: HTMLElement, p: SpendPayload): void {
  const tabs: { label: string; body: () => HTMLElement }[] = [
    {
      label: `Bills (${p.bills.items.length})`,
      body: () => pane(p.bills, "No bills yet. Bills you add in Airwallex Spend show up here.", billRow),
    },
    {
      label: `Vendors (${p.vendors.items.length})`,
      body: () =>
        pane(p.vendors, "No vendors yet. Vendors you add in Airwallex Spend show up here.", vendorRow),
    },
    {
      label: `Card expenses (${p.expenses.items.length})`,
      body: () =>
        pane(
          p.expenses,
          "No card expenses yet. Card purchases show up here once they are in Spend.",
          expenseRow,
        ),
    },
  ];
  const panel = h("div", { role: "tabpanel" });
  const bar = h("div", { class: "spend-tabs", role: "tablist" });
  const buttons = tabs.map((t, i) => {
    const b = h("button", { type: "button", role: "tab", "aria-selected": "false" }, t.label);
    b.addEventListener("click", () => select(i));
    return b;
  });
  bar.append(...buttons);
  function select(index: number): void {
    for (const [i, b] of buttons.entries()) b.setAttribute("aria-selected", String(i === index));
    panel.replaceChildren(tabs[index]?.body() ?? "");
  }
  mount(root, title("Spend"), bar, panel);
  select(0);
}

export const spendView: View<SpendPayload> = {
  id: SPEND_VIEW,
  render: (root, payload) => renderSpend(root, payload),
};
