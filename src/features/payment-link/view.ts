import qrcode from "qrcode-generator";
import { app, callTool, errorMessage, poll, tellModel } from "../../ui/bridge";
import { busy, errorBox, field, h, money, moneyField, mount, outcome, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import {
  PAYMENT_LINK_VIEW,
  type PaymentLinkDto,
  type PaymentLinkPayload,
  type PaymentLinkPrefill,
} from "./types";
import "./view.css";

function usage(): HTMLElement {
  const option = (value: string, text: string, checked: boolean): HTMLElement =>
    h("label", {}, h("input", { type: "radio", name: "usage", value, checked }), h("span", {}, text));
  return h(
    "fieldset",
    { class: "toggle", style: "border:0;margin:0;min-width:0" },
    h("legend", { class: "sr-only" }, "How many times can it be paid?"),
    option("once", "Paid once", true),
    option("reusable", "Reusable", false),
  );
}

export function renderPaymentLink(root: HTMLElement, prefill: PaymentLinkPrefill = {}): void {
  const create = h("button", { type: "submit", class: "btn" }, "Create link");
  const problem = h("div", {});
  const form = h(
    "form",
    { class: "fields" },
    h(
      "label",
      {},
      "What it's for",
      h("input", {
        name: "title",
        required: true,
        maxlength: 100,
        value: prefill.title ?? "",
        placeholder: "Invoice 1042",
      }),
    ),
    moneyField({
      label: "Amount",
      amountName: "amount",
      currencyName: "currency",
      amount: prefill.amount,
      currency: prefill.currency ?? "USD",
    }),
    usage(),
    h(
      "div",
      { class: "actions" },
      create,
      h("span", { class: "hint" }, "Your customer pays on an Airwallex checkout page."),
    ),
    problem,
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    busy(create, "Creating…");
    problem.replaceChildren();
    try {
      const { link } = await callTool<{ link: PaymentLinkDto }>("create_payment_link", {
        title: field(form, "title"),
        amount: Number(field(form, "amount")),
        currency: field(form, "currency"),
        reusable: field(form, "usage") === "reusable",
      });
      renderShare(root, link);
      tellModel(
        `The user created an Airwallex sandbox payment link "${link.title}" for ${money(link.amount, link.currency)}: ${link.url}`,
      );
    } catch (error: unknown) {
      busy(create, null);
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  });

  mount(root, title("New payment link"), form);
}

function qrImage(url: string): HTMLElement {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return h("img", { class: "qr", src: qr.createDataURL(4, 0), alt: "QR code for the payment link" });
}

/** Clipboard API first, then the older copy command on the selected field. */
async function copyText(text: string, field: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    field.focus();
    field.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

function renderShare(root: HTMLElement, link: PaymentLinkDto): void {
  const copy = h("button", { type: "button", class: "btn" }, "Copy link");
  const open = h("button", { type: "button", class: "btn quiet" }, "Open checkout");
  const note = h("p", { class: "hint", role: "status" });
  const status = h("div", {});

  const url = h("input", {
    class: "url",
    type: "text",
    readonly: true,
    value: link.url,
    "aria-label": "Payment link",
  });
  url.addEventListener("focus", () => url.select());

  copy.addEventListener("click", async () => {
    note.textContent = "";
    if (await copyText(link.url, url)) {
      copy.textContent = "Copied";
      setTimeout(() => (copy.textContent = "Copy link"), 2000);
      return;
    }
    // This host blocks the clipboard in the widget frame: leave the link selected for a keyboard copy.
    url.focus();
    url.select();
    note.textContent = `Link selected. Press ${/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘C" : "Ctrl+C"} to copy it.`;
  });
  open.addEventListener("click", () => {
    app.openLink({ url: link.url }).catch(() => {
      note.textContent = "This app didn't open the link. Copy it instead.";
    });
  });

  mount(
    root,
    title(link.title),
    h(
      "div",
      { class: "share" },
      h(
        "div",
        { class: "fields" },
        h(
          "p",
          { class: "num", style: "font-size:30px;font-weight:700;letter-spacing:-0.01em" },
          money(link.amount, link.currency),
        ),
        url,
        h(
          "p",
          { class: "hint" },
          link.reusable ? "Reusable. Anyone with the link can pay." : "Can be paid once.",
        ),
      ),
      qrImage(link.url),
    ),
    h("div", { class: "actions" }, copy, open),
    note,
    status,
  );
  watchPayment(root, link, status);
}

/** Sandbox checkout accepts this test card with any CVC and a future expiry. */
const TEST_CARD = "4035 5010 0000 0008";

/** Poll the link until a payment succeeds, then say so here and to the model. */
function watchPayment(root: HTMLElement, link: PaymentLinkDto, status: HTMLElement): void {
  const waiting = (): HTMLElement =>
    h(
      "div",
      { class: "waiting", role: "status" },
      h("span", { class: "pulse", "aria-hidden": "true" }),
      h(
        "span",
        {},
        h("strong", {}, "Waiting for payment"),
        h(
          "span",
          { class: "hint" },
          `Try it: open checkout and pay with test card ${TEST_CARD}, any CVC, any future date.`,
        ),
      ),
    );
  status.replaceChildren(waiting());
  poll(
    async () => {
      const { link: now } = await callTool<{ link: PaymentLinkDto }>("get_payment_link", { id: link.id });
      if (now.status !== "PAID" && now.paid_count === 0) return false;
      status.replaceChildren(
        outcome(`Paid: ${money(now.amount, now.currency)}`, `"${now.title}" was paid just now.`),
      );
      tellModel(`The payment link "${now.title}" for ${money(now.amount, now.currency)} was just paid.`);
      return !now.reusable;
    },
    { everyMs: 4_000, maxMs: 20 * 60_000, alive: () => root.contains(status) },
  );
}

export const paymentLinkView: View<PaymentLinkPayload> = {
  id: PAYMENT_LINK_VIEW,
  render: (root, payload) => renderPaymentLink(root, payload.prefill),
};
