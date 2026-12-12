/** The three small forms: product and price, coupon, start a subscription. */
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, currencySelect, errorBox, h } from "../../ui/dom";
import { linkRow } from "../invoice-builder/view-link";
import {
  type CheckoutDto,
  type CouponDto,
  INTERVALS,
  type PlansPayload,
  type PriceDto,
  type ProductDto,
} from "./types";

const intervalText: Record<string, string> = {
  ONE_OFF: "One-off",
  DAY: "Every day",
  WEEK: "Every week",
  MONTH: "Every month",
  YEAR: "Every year",
};

const num = (form: HTMLFormElement, name: string): number =>
  Number((form.elements.namedItem(name) as HTMLInputElement | null)?.value);
const text = (form: HTMLFormElement, name: string): string =>
  ((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "").trim();

/** Wires submit: one request id per form, busy button, error box, reset id after success. */
function wire(
  form: HTMLFormElement,
  button: HTMLButtonElement,
  problem: HTMLElement,
  working: string,
  send: (requestId: string) => Promise<void>,
): void {
  let requestId = crypto.randomUUID();
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    problem.replaceChildren();
    busy(button, working);
    try {
      await send(requestId);
      requestId = crypto.randomUUID();
      form.reset();
    } catch (error: unknown) {
      problem.replaceChildren(errorBox(errorMessage(error)));
    } finally {
      busy(button, null);
    }
  });
}

export function productForm(onCreated: (product: ProductDto) => void): HTMLElement {
  const button = h("button", { type: "submit", class: "btn" }, "Create product and price");
  const problem = h("div", {});
  const form = h(
    "form",
    { class: "fields card" },
    h(
      "label",
      {},
      "Product name",
      h("input", { name: "name", required: true, maxlength: 100, placeholder: "Pro plan" }),
    ),
    h(
      "div",
      { class: "pair" },
      h(
        "label",
        {},
        "Price",
        h("input", {
          name: "amount",
          type: "number",
          min: "0.01",
          step: "0.01",
          required: true,
          placeholder: "29.00",
        }),
      ),
      h("label", {}, "Currency", currencySelect("currency", "USD", "Currency")),
    ),
    h(
      "label",
      {},
      "Billing",
      h(
        "select",
        { name: "interval" },
        ...INTERVALS.map((i) => h("option", { value: i, selected: i === "MONTH" }, intervalText[i] ?? i)),
      ),
    ),
    h("div", { class: "actions" }, button),
    problem,
  );
  wire(form, button, problem, "Creating…", async (request_id) => {
    const { product } = await callTool<{ product: ProductDto }>("create_product_with_price", {
      request_id,
      name: text(form, "name"),
      currency: text(form, "currency"),
      amount: num(form, "amount"),
      interval: text(form, "interval"),
    });
    tellModel(`The user created product ${product.name} in the widget.`);
    onCreated(product);
  });
  return form;
}

export function couponForm(onCreated: (coupon: CouponDto) => void): HTMLElement {
  const button = h("button", { type: "submit", class: "btn" }, "Create coupon");
  const problem = h("div", {});
  const model = h(
    "select",
    { name: "model" },
    h("option", { value: "PERCENTAGE" }, "Percent off"),
    h("option", { value: "FLAT" }, "Fixed amount off"),
  );
  const duration = h(
    "select",
    { name: "duration" },
    h("option", { value: "ONCE" }, "First charge only"),
    h("option", { value: "CUSTOM" }, "A number of months"),
    h("option", { value: "INDEFINITELY" }, "Every charge"),
  );
  const value = h("input", {
    name: "value",
    type: "number",
    min: "0.01",
    step: "0.01",
    required: true,
    placeholder: "10",
  });
  const months = h("input", { name: "months", type: "number", min: "1", max: "120", step: "1", value: "3" });
  const currency = currencySelect("currency", "USD", "Currency");
  const money = h("label", {}, "Currency", currency);
  const monthsLabel = h("label", {}, "Months", months);
  const sync = (): void => {
    money.hidden = model.value !== "FLAT";
    monthsLabel.hidden = duration.value !== "CUSTOM";
  };
  model.addEventListener("change", sync);
  duration.addEventListener("change", sync);
  sync();
  const form = h(
    "form",
    { class: "fields card" },
    h(
      "label",
      {},
      "Coupon name",
      h("input", { name: "name", required: true, maxlength: 100, placeholder: "Launch offer" }),
    ),
    h("div", { class: "pair" }, h("label", {}, "Type", model), h("label", {}, "Amount", value)),
    money,
    h("div", { class: "pair" }, h("label", {}, "Applies to", duration), monthsLabel),
    h("div", { class: "actions" }, button),
    problem,
  );
  wire(form, button, problem, "Creating…", async (request_id) => {
    const flat = model.value === "FLAT";
    const { coupon } = await callTool<{ coupon: CouponDto }>("create_coupon", {
      request_id,
      name: text(form, "name"),
      discount_model: model.value,
      ...(flat
        ? { amount_off: Number(value.value), currency: currency.value }
        : { percentage_off: Number(value.value) }),
      duration_type: duration.value,
      ...(duration.value === "CUSTOM" ? { duration_months: Number(months.value) } : {}),
    });
    tellModel(`The user created coupon ${coupon.name} in the widget.`);
    onCreated(coupon);
  });
  return form;
}

const priceLabel = (p: PriceDto, products: ProductDto[]): string =>
  `${products.find((x) => x.id === p.product_id)?.name ?? "Product"} · ${p.amount.toFixed(2)} ${p.currency} / ${p.interval}`;

export function startForm(data: PlansPayload): HTMLElement {
  const prices = data.products.flatMap((p) => p.prices).filter((p) => p.recurring && p.active);
  const button = h("button", { type: "submit", class: "btn" }, "Create checkout link");
  const problem = h("div", {});
  const result = h("div", {});
  if (!prices.length || !data.customers.length) {
    return h(
      "p",
      { class: "hint" },
      prices.length
        ? "Create a billing customer first (use the invoice builder)."
        : "Create a recurring price first.",
    );
  }
  const form = h(
    "form",
    { class: "fields card" },
    h(
      "label",
      {},
      "Price",
      h(
        "select",
        { name: "price" },
        ...prices.map((p) => h("option", { value: p.id }, priceLabel(p, data.products))),
      ),
    ),
    h(
      "label",
      {},
      "Customer",
      h(
        "select",
        { name: "customer" },
        ...data.customers.map((c) =>
          h("option", { value: c.id }, c.name ? `${c.name} (${c.email})` : c.email),
        ),
      ),
    ),
    h(
      "div",
      { class: "pair" },
      h(
        "label",
        {},
        "Coupon",
        h(
          "select",
          { name: "coupon" },
          h("option", { value: "" }, "No coupon"),
          ...data.coupons
            .filter((c) => c.active)
            .map((c) => h("option", { value: c.id }, `${c.name} (${c.discount})`)),
        ),
      ),
      h(
        "label",
        {},
        "Quantity",
        h("input", { name: "quantity", type: "number", min: "1", step: "1", value: "1", required: true }),
      ),
    ),
    h(
      "div",
      { class: "actions" },
      button,
      h("span", { class: "hint" }, "The customer pays on an Airwallex checkout page."),
    ),
    problem,
    result,
  );
  wire(form, button, problem, "Creating…", async (request_id) => {
    const coupon = text(form, "coupon");
    const { checkout } = await callTool<{ checkout: CheckoutDto }>("start_subscription", {
      request_id,
      price_id: text(form, "price"),
      customer_id: text(form, "customer"),
      quantity: num(form, "quantity"),
      ...(coupon ? { coupon_id: coupon } : {}),
    });
    tellModel("The user created a subscription checkout link in the widget.");
    result.replaceChildren(linkRow("Subscription checkout link", checkout.url, "Open checkout"));
  });
  return form;
}
