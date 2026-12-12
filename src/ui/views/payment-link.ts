import qrcode from "qrcode-generator";
import type { PaymentLinkDto } from "../../server/schemas";
import { app, callTool, errorMessage } from "../bridge";
import { currencySelect, errorBox, field, h, header, money, mount } from "../dom";

interface LinkPrefill {
  title?: string;
  amount?: number;
  currency?: string;
}

export function renderPaymentLink(root: HTMLElement, prefill: LinkPrefill = {}): void {
  const form = h(
    "form",
    { class: "stack" },
    h(
      "label",
      {},
      "Title",
      h("input", {
        name: "title",
        required: true,
        maxlength: 100,
        value: prefill.title ?? "",
        placeholder: "Invoice #1042",
      }),
    ),
    h(
      "div",
      { class: "row wrap" },
      h(
        "label",
        {},
        "Amount",
        h("input", {
          name: "amount",
          type: "number",
          min: "0.01",
          step: "0.01",
          required: true,
          value: prefill.amount ?? "",
        }),
      ),
      currencySelect("currency", prefill.currency ?? "USD"),
    ),
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "reusable" }), "Reusable link"),
    h("button", { type: "submit" }, "Create link"),
  );
  const status = h("div", {});

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector("button")!;
    submit.setAttribute("disabled", "");
    status.replaceChildren(h("p", { class: "muted" }, "Creating…"));
    try {
      const { link } = await callTool<{ link: PaymentLinkDto }>("create_payment_link", {
        title: field(form, "title"),
        amount: Number(field(form, "amount")),
        currency: field(form, "currency"),
        reusable: new FormData(form).get("reusable") === "on",
      });
      form.remove();
      renderLink(status, link);
    } catch (error: unknown) {
      submit.removeAttribute("disabled");
      status.replaceChildren(errorBox(errorMessage(error)));
    }
  });

  mount(root, header("Payment link", "Customers pay on an Airwallex checkout page"), form, status);
}

function qrSvg(url: string): HTMLElement {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return h("img", {
    class: "qr",
    src: qr.createDataURL(4, 2),
    alt: "QR code for the payment link",
  });
}

function renderLink(container: HTMLElement, link: PaymentLinkDto): void {
  const copy = h("button", { type: "button", class: "secondary" }, "Copy link");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Select the link to copy";
    }
  });
  const open = h("button", { type: "button" }, "Open checkout");
  open.addEventListener("click", () => {
    void app.openLink({ url: link.url });
  });

  container.replaceChildren(
    h(
      "article",
      { class: "card split" },
      h(
        "div",
        { class: "stack" },
        h("p", { class: "label" }, link.title),
        h("p", { class: "amount" }, money(link.amount, link.currency)),
        h("p", { class: "url" }, link.url),
        h("p", { class: "muted small" }, link.reusable ? "Reusable" : "One-time"),
        h("div", { class: "row start" }, copy, open),
      ),
      qrSvg(link.url),
    ),
  );
}
