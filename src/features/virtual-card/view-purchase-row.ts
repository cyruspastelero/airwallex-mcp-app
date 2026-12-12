import { statusLabel } from "../../shared/format";
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, errorBox, h, money } from "../../ui/dom";
import type { CardDto, CardTransactionDto } from "./types";

type Replace = (next: CardTransactionDto) => void;

const STATE_NOTE: Partial<Record<CardTransactionDto["state"], string>> = {
  pending: "On hold",
  reversed: "Reversed",
  refund: "Refund",
};

function amountText(t: CardTransactionDto): string {
  if (t.state === "declined")
    return `Declined${t.failure_reason ? `: ${statusLabel(t.failure_reason)}` : ""}`;
  if (t.state === "refund") return `+${money(t.amount, t.currency)}`;
  return `−${money(t.amount, t.currency)}`;
}

/** One sandbox button: calls the simulation, then swaps the row for the result. */
function simButton(
  label: string,
  busyText: string,
  tool: string,
  args: Record<string, unknown>,
  after: (t: CardTransactionDto) => string,
  replace: Replace,
  problem: HTMLElement,
): HTMLButtonElement {
  const button = h("button", { type: "button", class: "btn quiet sim-btn" }, label);
  button.addEventListener("click", async () => {
    busy(button, busyText);
    problem.replaceChildren();
    try {
      const { transaction } = await callTool<{ transaction: CardTransactionDto }>(tool, args);
      tellModel(after(transaction));
      replace(transaction);
    } catch (error: unknown) {
      busy(button, null);
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  });
  return button;
}

/** A purchase, with sandbox Capture / Reverse (pending) or Refund (captured) buttons. */
export function purchaseRow(t: CardTransactionDto, card: CardDto, replace: Replace): HTMLElement {
  const li = h("li", { class: "purchase" });
  const problem = h("div", {});
  const note = STATE_NOTE[t.state];
  const amountLabel = money(t.amount, t.currency);
  const base = { merchant: t.merchant };
  const buttons: HTMLElement[] = [];
  let refund: HTMLElement | null = null;
  if (t.state === "pending") {
    buttons.push(
      simButton(
        "Capture",
        "Capturing…",
        "simulate_capture_card_transaction",
        { transaction_id: t.id, ...base },
        () => `The user captured the ${amountLabel} hold at ${t.merchant} (sandbox).`,
        replace,
        problem,
      ),
      simButton(
        "Reverse",
        "Reversing…",
        "simulate_reverse_card_transaction",
        { transaction_id: t.id },
        () => `The user reversed the ${amountLabel} hold at ${t.merchant} (sandbox).`,
        replace,
        problem,
      ),
    );
  } else if (t.state === "captured") {
    refund = simButton(
      "Refund (sandbox)",
      "Refunding…",
      "simulate_refund_card_transaction",
      { card_id: card.id, transaction_id: t.id, amount: t.amount, currency: t.currency, ...base },
      () => `The user refunded the ${amountLabel} purchase at ${t.merchant} (sandbox).`,
      replace,
      problem,
    );
    refund.className = "btn link sim-link";
  }
  li.append(
    h(
      "span",
      {},
      h("strong", {}, t.merchant),
      h(
        "span",
        { class: "hint" },
        [t.at ? new Date(t.at).toLocaleString() : "", note].filter(Boolean).join(" · "),
      ),
    ),
    h(
      "span",
      { class: "amount-col" },
      h("span", { class: `num ${t.state === "declined" ? "declined" : ""}` }, amountText(t)),
      refund,
    ),
  );
  if (buttons.length)
    li.append(h("div", { class: "sim-actions" }, h("span", { class: "hint" }, "Sandbox"), ...buttons));
  li.append(problem);
  return li;
}
