import { statusLabel } from "../../shared/format";
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, currencySelect, errorBox, field, h, money } from "../../ui/dom";
import { type DepositDto, type LinkedAccountDto, MAX_SIMULATED_AMOUNT } from "./types";

/** Linked banks, each with a "Top up from this bank" button that opens a small deposit form. */
export function linkedSection(linked: LinkedAccountDto[], onDone: () => void): HTMLElement {
  const section = h("section", {}, h("h2", { class: "sub" }, "Linked banks"));
  if (linked.length === 0) {
    section.append(
      h("p", { class: "hint" }, "No linked banks yet. Banks you link in Airwallex show up here."),
    );
    return section;
  }
  const list = h("ul", { class: "recv-rows" });
  for (const bank of linked) {
    const form = h("div", {});
    const ready = bank.status === "SUCCEEDED" && bank.can_debit;
    const open = h("button", { type: "button", class: "btn quiet" }, "Top up from this bank");
    open.addEventListener("click", () => {
      open.remove();
      form.replaceChildren(depositForm(bank, onDone));
    });
    list.append(
      h(
        "li",
        { style: "flex-wrap: wrap" },
        h(
          "span",
          {},
          h("strong", {}, bank.name),
          h(
            "span",
            { class: "hint" },
            [bank.last4 && `Ending ${bank.last4}`, bank.type && statusLabel(bank.type)]
              .filter(Boolean)
              .join(" · "),
          ),
        ),
        h(
          "span",
          { class: `recv-chip${bank.status === "SUCCEEDED" ? " ok" : ""}` },
          statusLabel(bank.status || "unknown"),
        ),
        ready ? open : h("span", { class: "hint" }, "Not ready for top ups"),
        form,
      ),
    );
  }
  section.append(list);
  return section;
}

function depositForm(bank: LinkedAccountDto, onDone: () => void): HTMLElement {
  // One id per form, so a double click replays the same deposit instead of making two.
  let requestId = crypto.randomUUID();
  const problem = h("div", {});
  const submit = h("button", { type: "submit", class: "btn" }, "Top up");
  const form = h(
    "form",
    { class: "recv-form" },
    h(
      "label",
      {},
      "Amount",
      h("input", { name: "amount", type: "number", min: "0.01", step: "0.01", required: true, value: "100" }),
    ),
    h("label", {}, "Currency", currencySelect("currency", bank.currencies[0] ?? "USD", "Currency")),
    submit,
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    busy(submit, "Topping up…");
    problem.replaceChildren();
    try {
      const amount = Number(field(form, "amount"));
      const currency = field(form, "currency");
      const { deposit } = await callTool<{ deposit: DepositDto }>("create_direct_debit_deposit", {
        funding_source_id: bank.id,
        amount,
        currency,
        request_id: requestId,
      });
      tellModel(
        `The user topped up ${money(amount, currency)} from "${bank.name}". Status ${deposit.status}.`,
      );
      onDone();
    } catch (error: unknown) {
      requestId = crypto.randomUUID(); // a corrected resubmit is a new request, not a replay
      busy(submit, null);
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  });
  return h("div", { style: "width: 100%" }, form, problem);
}

/** Sandbox button with an inline confirm: simulated deposits can't be undone. */
export function simulateSection(accountId: string, onDone: () => void): HTMLElement {
  const box = h("div", {});
  const open = h("button", { type: "button", class: "btn quiet" }, "Sandbox: simulate an incoming transfer");
  const problem = h("div", {});
  open.addEventListener("click", () => {
    open.disabled = true;
    const amount = h("input", {
      class: "amount",
      name: "amount",
      type: "number",
      min: "0.01",
      max: MAX_SIMULATED_AMOUNT,
      step: "0.01",
      value: "100",
      "aria-label": "Amount to add",
    });
    const go = h("button", { type: "button", class: "btn" }, "Add money");
    const cancel = h("button", { type: "button", class: "btn quiet" }, "Cancel");
    cancel.addEventListener("click", () => {
      confirm.remove();
      open.disabled = false;
    });
    go.addEventListener("click", async () => {
      busy(go, "Adding…");
      problem.replaceChildren();
      try {
        await callTool("simulate_incoming_transfer", {
          global_account_id: accountId,
          amount: Number(amount.value),
        });
        tellModel(`The user simulated an incoming transfer of ${amount.value} in the sandbox.`);
        onDone();
      } catch (error: unknown) {
        busy(go, null);
        problem.replaceChildren(errorBox(errorMessage(error)));
      }
    });
    const confirm = h(
      "div",
      { class: "recv-confirm", role: "group", "aria-label": "Confirm simulated transfer" },
      h("strong", {}, "This adds money to the sandbox for good. Continue?"),
      amount,
      h("div", { class: "actions" }, go, cancel),
      problem,
    );
    box.append(confirm);
  });
  return h("div", { class: "actions" }, open, box);
}
