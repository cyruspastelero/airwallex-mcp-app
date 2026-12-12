import { callTool, errorMessage } from "../../ui/bridge";
import { errorBox, h, money, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import {
  PAYMENT_STATUSES,
  PAYMENTS_VIEW,
  type PaymentCustomerDto,
  type PaymentDto,
  type PaymentsPayload,
} from "./types";
import { renderDetail } from "./view-detail";
import { renderDisputes } from "./view-disputes";
import { chip, when } from "./view-parts";
import "./view.css";
import { statusLabel } from "../../shared/format";

const PAGE_SIZE = 10;

type Tab = "payments" | "disputes" | "customers";
const TABS: [Tab, string][] = [
  ["payments", "Payments"],
  ["disputes", "Disputes"],
  ["customers", "Customers"],
];

function paymentRow(p: PaymentDto, open: () => void): HTMLElement {
  const row = h(
    "button",
    { type: "button", class: "pay-row" },
    h(
      "div",
      { class: "pay-main" },
      h("strong", {}, money(p.amount, p.currency)),
      h("span", { class: "hint" }, [p.description, p.customer].filter(Boolean).join(" · ") || p.id),
      h("span", { class: "hint" }, when(p.created_at)),
    ),
    chip(p.status),
  );
  row.addEventListener("click", open);
  return h("li", {}, row);
}

async function renderCustomers(body: HTMLElement): Promise<void> {
  body.replaceChildren(h("p", { class: "hint", role: "status" }, "Loading customers…"));
  try {
    const { customers } = await callTool<{ customers: PaymentCustomerDto[] }>("payments_customers", {});
    body.replaceChildren(
      customers.length
        ? h(
            "ul",
            { class: "pay-list" },
            ...customers.map((c) =>
              h(
                "li",
                { class: "pay-row static" },
                h(
                  "div",
                  { class: "pay-main" },
                  h("strong", {}, c.name || c.email || c.id),
                  h(
                    "span",
                    { class: "hint" },
                    [c.name ? c.email : "", when(c.created_at)].filter(Boolean).join(" · "),
                  ),
                ),
              ),
            ),
          )
        : h("p", { class: "hint" }, "No payment customers yet."),
    );
  } catch (error: unknown) {
    body.replaceChildren(errorBox(errorMessage(error)));
  }
}

function render(root: HTMLElement, payload: PaymentsPayload): void {
  let payments = payload.payments;
  let status: string = payload.status;
  let tab: Tab = "payments";
  let visible = PAGE_SIZE;
  const body = h("div", { class: "pay-body" });
  const tabs = h("div", { class: "pay-tabs", role: "tablist" });

  const moreButton = (): HTMLButtonElement => {
    const more = h("button", { type: "button", class: "btn quiet" }, "Show more");
    more.addEventListener("click", () => {
      visible += PAGE_SIZE;
      drawList();
    });
    return more;
  };

  const drawList = (): void => {
    const filter = h(
      "select",
      { "aria-label": "Filter by status" },
      h("option", { value: "" }, "All statuses"),
      ...PAYMENT_STATUSES.map((s) => h("option", { value: s, selected: s === status }, statusLabel(s))),
    );
    filter.addEventListener("change", async () => {
      status = filter.value;
      visible = PAGE_SIZE;
      body.replaceChildren(h("p", { class: "hint", role: "status" }, "Loading payments…"));
      try {
        ({ payments } = await callTool<{ payments: PaymentDto[] }>(
          "payments_list",
          status ? { status } : {},
        ));
      } catch (error: unknown) {
        body.replaceChildren(errorBox(errorMessage(error)));
        return;
      }
      drawList();
    });
    body.replaceChildren(
      h("label", { class: "pay-filter" }, "Status", filter),
      payments.length
        ? h(
            "ul",
            { class: "pay-list" },
            ...payments.slice(0, visible).map((p) => paymentRow(p, () => renderDetail(body, p, drawList))),
          )
        : h("p", { class: "hint" }, "No payments match."),
      ...(payments.length > visible ? [moreButton()] : []),
    );
  };

  const show = (next: Tab): void => {
    tab = next;
    tabs.replaceChildren(
      ...TABS.map(([id, label]) => {
        const t = h(
          "button",
          { type: "button", role: "tab", class: "pay-tab", "aria-selected": String(id === tab) },
          label,
        );
        t.addEventListener("click", () => show(id));
        return t;
      }),
    );
    if (tab === "payments") drawList();
    else if (tab === "disputes") void renderDisputes(body);
    else void renderCustomers(body);
  };

  mount(root, title("Payments"), tabs, body);
  show("payments");
}

export const paymentsView: View<PaymentsPayload> = { id: PAYMENTS_VIEW, render };
