/** Read-only lists: products and prices, coupons, meters, subscriptions with their items. */
import { statusLabel } from "../../shared/format";
import { callTool, errorMessage } from "../../ui/bridge";
import { errorBox, h, money } from "../../ui/dom";
import { chip } from "../invoice-builder/view-detail";
import type { CouponDto, MeterDto, ProductDto, SubscriptionDto, SubscriptionItemDto } from "./types";

const empty = (what: string): HTMLElement => h("p", { class: "hint" }, `No ${what} yet.`);

const row = (main: Node, aside: Node | string): HTMLElement =>
  h("li", {}, h("span", { class: "stack" }, main), h("span", { class: "num" }, aside));

function productItem(p: ProductDto): HTMLElement {
  return h(
    "li",
    { class: "block" },
    h("strong", {}, p.name, p.active ? null : h("span", { class: "hint" }, " (inactive)")),
    p.description ? h("span", { class: "hint" }, p.description) : null,
    ...p.prices.map((x) =>
      h(
        "span",
        { class: "priceline" },
        h("span", { class: "num" }, `${money(x.amount, x.currency)}${x.recurring ? ` / ${x.interval}` : ""}`),
        h(
          "span",
          { class: "hint" },
          `${x.recurring ? "Recurring" : "One-off"} · ${statusLabel(x.billing_type || x.pricing_model)}${x.active ? "" : " · inactive"}`,
        ),
      ),
    ),
    p.prices.length ? null : h("span", { class: "hint" }, "No prices"),
  );
}

/** Active products first; inactive ones hide behind a "Show inactive (N)" link. */
export function productsList(products: ProductDto[]): HTMLElement {
  if (!products.length) return empty("products");
  const inactive = products.filter((p) => !p.active);
  const list = h("ul", { class: "ledger" }, ...products.filter((p) => p.active).map(productItem));
  const wrap = h("div", {}, list);
  if (!inactive.length) return wrap;
  let shown = false;
  const toggle = h("button", { type: "button", class: "btn link", "aria-expanded": "false" });
  const draw = (): void => {
    list.replaceChildren(...products.filter((p) => shown || p.active).map(productItem));
    toggle.textContent = shown ? "Hide inactive" : `Show inactive (${inactive.length})`;
    toggle.setAttribute("aria-expanded", String(shown));
  };
  toggle.addEventListener("click", () => {
    shown = !shown;
    draw();
  });
  draw();
  wrap.append(toggle);
  return wrap;
}

export function couponsList(coupons: CouponDto[]): HTMLElement {
  if (!coupons.length) return empty("coupons");
  return h(
    "ul",
    { class: "ledger" },
    ...coupons.map((c) =>
      row(
        h(
          "span",
          {},
          h("strong", {}, c.name),
          h("span", { class: "hint" }, `${c.duration} · used ${c.times_redeemed}×`),
        ),
        `${c.discount}${c.active ? "" : " (inactive)"}`,
      ),
    ),
  );
}

export function metersList(meters: MeterDto[]): HTMLElement {
  if (!meters.length) return empty("meters");
  return h(
    "ul",
    { class: "ledger" },
    ...meters.map((m) =>
      row(
        h("span", {}, h("strong", {}, m.name), h("span", { class: "hint" }, `Event ${m.event_name}`)),
        `${statusLabel(m.aggregation)}${m.archived ? " · archived" : ""}`,
      ),
    ),
  );
}

function itemsBlock(list: SubscriptionItemDto[]): HTMLElement {
  return h(
    "ul",
    { class: "subitems" },
    ...(list.length ? list : []).map((i) =>
      h(
        "li",
        {},
        `${i.quantity} × ${i.name}`,
        h("span", { class: "num" }, `${money(i.amount, i.currency)}${i.interval ? ` / ${i.interval}` : ""}`),
      ),
    ),
  );
}

export function subscriptionsList(subs: SubscriptionDto[]): HTMLElement {
  if (!subs.length) return empty("subscriptions");
  return h(
    "ul",
    { class: "ledger" },
    ...subs.map((s) => {
      const detail = h("div", {});
      const toggle = h(
        "button",
        { type: "button", class: "rowbtn", "aria-expanded": "false" },
        h(
          "span",
          { class: "stack" },
          h("strong", {}, s.customer_name || s.customer_id),
          h(
            "span",
            { class: "hint" },
            s.next_billing_at ? `Next billing ${new Date(s.next_billing_at).toLocaleDateString()}` : s.id,
          ),
        ),
        h("span", {}, ""),
        chip(s.status),
      );
      let loaded = false;
      toggle.addEventListener("click", async () => {
        const open = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!open));
        detail.hidden = open;
        if (open || loaded) return;
        detail.replaceChildren(h("p", { class: "hint" }, "Loading items…"));
        try {
          const res = await callTool<{ items: SubscriptionItemDto[] }>("list_subscription_items", {
            subscription_id: s.id,
          });
          detail.replaceChildren(itemsBlock(res.items));
          loaded = true;
        } catch (error: unknown) {
          detail.replaceChildren(errorBox(errorMessage(error)));
        }
      });
      return h("li", { class: "block" }, toggle, detail);
    }),
  );
}
