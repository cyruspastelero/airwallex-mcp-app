import { h, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import "../invoice-builder/view.css";
import { PLANS_VIEW, type PlansPayload } from "./types";
import { couponForm, productForm, startForm } from "./view-forms";
import { couponsList, metersList, productsList, subscriptionsList } from "./view-sections";
import "./view.css";

const TABS = ["Plans", "Coupons", "Meters", "Subscriptions"] as const;
type Tab = (typeof TABS)[number];

/** A folded form: the section stays compact until someone wants to add. */
function adder(label: string, form: HTMLElement): HTMLElement {
  const box = h("details", { class: "adder" }, h("summary", {}, label), form);
  return box;
}

export function renderPlans(root: HTMLElement, data: PlansPayload, active: Tab = "Plans"): void {
  const redraw = (tab: Tab): void => renderPlans(root, data, tab);
  const tabs = h(
    "div",
    { class: "tabs", role: "tablist" },
    ...TABS.map((t) => {
      const b = h(
        "button",
        { type: "button", role: "tab", "aria-selected": String(t === active), class: "tab" },
        t,
      );
      b.addEventListener("click", () => redraw(t));
      return b;
    }),
  );

  const panels: Record<Tab, () => HTMLElement[]> = {
    Plans: () => [
      productsList(data.products),
      adder(
        "New product and price",
        productForm((p) => {
          data.products = [p, ...data.products];
          redraw("Plans");
        }),
      ),
    ],
    Coupons: () => [
      couponsList(data.coupons),
      adder(
        "New coupon",
        couponForm((c) => {
          data.coupons = [c, ...data.coupons];
          redraw("Coupons");
        }),
      ),
    ],
    Meters: () => [metersList(data.meters)],
    Subscriptions: () => [
      subscriptionsList(data.subscriptions),
      adder("Start a subscription", startForm(data)),
    ],
  };

  mount(
    root,
    title("Plans and subscriptions"),
    tabs,
    h("div", { class: "panel", role: "tabpanel" }, ...panels[active]()),
  );
}

export const plansView: View<PlansPayload> = {
  id: PLANS_VIEW,
  render: (root, payload) => renderPlans(root, payload),
};
