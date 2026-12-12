/** One payment: its refunds, the refund form, and the sandbox "raise a test dispute" button. */
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { errorBox, h, money } from "../../ui/dom";
import { refundable } from "./map";
import { type PaymentDto, type RefundDto, TEST_DISPUTE_REASONS } from "./types";
import { button, chip, perform, selectOf, when } from "./view-parts";

function refundForm(payment: PaymentDto, left: number, done: (r: RefundDto) => void): HTMLElement {
  let requestId = crypto.randomUUID();
  const slot = h("div", {});
  const amount = h("input", {
    type: "number",
    min: "0.01",
    max: left,
    step: "0.01",
    value: String(left),
    "aria-label": "Refund amount",
  });
  const reason = h("input", {
    type: "text",
    maxlength: 128,
    "aria-label": "Reason",
    placeholder: "Reason (optional)",
  });
  const send = button(
    "Refund payment",
    () => {
      const value = Number(amount.value);
      if (!(value > 0) || value > left)
        return void slot.replaceChildren(errorBox(`Enter an amount up to ${money(left, payment.currency)}.`));
      return perform(send, "Refunding…", slot, async () => {
        const { refund } = await callTool<{ refund: RefundDto }>("payments_refund_create", {
          request_id: requestId,
          payment_intent_id: payment.id,
          amount: value,
          reason: reason.value.trim() || undefined,
        }).catch((error: unknown) => {
          requestId = crypto.randomUUID(); // a corrected resubmit after a failure is a new request
          throw error;
        });
        tellModel(
          `The user refunded ${money(refund.amount, refund.currency)} on payment ${payment.id} in the sandbox (${refund.status}).`,
        );
        done(refund);
      });
    },
    false,
  );
  return h(
    "div",
    { class: "pay-inline" },
    h(
      "label",
      {},
      `Amount (up to ${money(left, payment.currency)}, leave as is for a full refund)`,
      h("span", { class: "money" }, amount, h("span", { class: "code" }, payment.currency)),
    ),
    h("label", {}, "Reason", reason),
    h("div", { class: "actions" }, send),
    slot,
  );
}

function testDispute(payment: PaymentDto): HTMLElement {
  const slot = h("div", {});
  const reason = selectOf("Test dispute reason", TEST_DISPUTE_REASONS);
  const raise = button("Sandbox: raise a test dispute", () =>
    perform(raise, "Raising…", slot, async () => {
      await callTool("payments_sim_dispute", { payment_intent_id: payment.id, reason_code: reason.value });
      raise.textContent = "Test dispute raised";
      slot.replaceChildren(h("p", { class: "hint", role: "status" }, "Open the Disputes tab to answer it."));
      tellModel(`In the sandbox, a test dispute was raised on payment ${payment.id}.`);
    }),
  );
  return h("div", { class: "pay-sandbox" }, reason, raise, slot);
}

export async function renderDetail(body: HTMLElement, payment: PaymentDto, back: () => void): Promise<void> {
  const refundsBox = h("div", {}, h("p", { class: "hint", role: "status" }, "Loading refunds…"));
  const formBox = h("div", {});
  let refunds: RefundDto[] = [];
  const drawRefunds = (): void => {
    refundsBox.replaceChildren(
      h("h2", { class: "pay-h" }, "Refunds"),
      refunds.length
        ? h(
            "ul",
            { class: "pay-list" },
            ...refunds.map((r) =>
              h(
                "li",
                { class: "pay-row static" },
                h(
                  "div",
                  { class: "pay-main" },
                  h("strong", {}, money(r.amount, r.currency)),
                  h("span", { class: "hint" }, `${r.reason || "No reason given"}, ${when(r.created_at)}`),
                ),
                chip(r.status),
              ),
            ),
          )
        : h("p", { class: "hint" }, "No refunds yet."),
    );
    formBox.replaceChildren();
    const left = refundable(payment, refunds);
    if (payment.status !== "SUCCEEDED" || left <= 0) return;
    const open = button("Refund", () => {
      formBox.replaceChildren(
        refundForm(payment, left, (refund) => {
          refunds = [refund, ...refunds];
          drawRefunds();
        }),
      );
    });
    formBox.append(open);
  };
  const sandboxDispute = payment.status === "SUCCEEDED" ? testDispute(payment) : null;
  body.replaceChildren(
    button("All payments", back),
    h(
      "div",
      { class: "pay-head" },
      h("strong", { class: "pay-big" }, money(payment.amount, payment.currency)),
      chip(payment.status),
    ),
    h(
      "p",
      { class: "hint" },
      [payment.description, payment.customer, when(payment.created_at)].filter(Boolean).join(" · "),
    ),
    h("p", { class: "hint code" }, payment.id),
    refundsBox,
    formBox,
    ...(sandboxDispute ? [sandboxDispute] : []),
  );
  try {
    ({ refunds } = await callTool<{ refunds: RefundDto[] }>("payments_refunds", {
      payment_intent_id: payment.id,
    }));
    drawRefunds();
  } catch (error: unknown) {
    refundsBox.replaceChildren(errorBox(errorMessage(error)));
  }
}
