import type { BeneficiaryDto, TransferDto } from "../../server/schemas";
import { MAX_TRANSFER_AMOUNT, TRANSFER_REASONS } from "../../shared/constants";
import { callTool, errorMessage } from "../bridge";
import { currencySelect, errorBox, field, h, header, money, mount } from "../dom";

interface TransferPrefill {
  beneficiary_name?: string;
  transfer_amount?: number;
  transfer_currency?: string;
  reference?: string;
}

const reasonLabel = (r: string): string =>
  r.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

export async function renderTransfer(root: HTMLElement, prefill: TransferPrefill = {}): Promise<void> {
  mount(root, header("Send a payout"), h("p", { class: "muted" }, "Loading beneficiaries…"));
  let beneficiaries: BeneficiaryDto[];
  try {
    ({ beneficiaries } = await callTool<{ beneficiaries: BeneficiaryDto[] }>("list_beneficiaries", {}));
  } catch (error: unknown) {
    mount(root, header("Send a payout"), errorBox(errorMessage(error)));
    return;
  }
  if (beneficiaries.length === 0) {
    mount(
      root,
      header("Send a payout"),
      h("p", { class: "muted" }, "No saved beneficiaries in this sandbox account yet. Add one in the Airwallex sandbox web app, then try again."),
    );
    return;
  }
  renderForm(root, beneficiaries, prefill);
}

function renderForm(root: HTMLElement, beneficiaries: BeneficiaryDto[], prefill: TransferPrefill): void {
  const wanted = prefill.beneficiary_name?.toLowerCase();
  const match = wanted ? beneficiaries.find((b) => b.name.toLowerCase().includes(wanted)) : undefined;

  const form = h(
    "form",
    { class: "stack" },
    h(
      "label",
      {},
      "Pay to",
      h(
        "select",
        { name: "beneficiary_id", required: true },
        ...beneficiaries.map((b) =>
          h(
            "option",
            { value: b.id, selected: b.id === match?.id },
            `${b.name} · ${b.currency || "?"} · ${b.country || "?"}`,
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "row wrap" },
      h(
        "label",
        {},
        "Amount",
        h("input", {
          name: "transfer_amount",
          type: "number",
          min: "1",
          max: String(MAX_TRANSFER_AMOUNT),
          step: "0.01",
          required: true,
          value: prefill.transfer_amount ?? "",
        }),
      ),
      currencySelect("transfer_currency", prefill.transfer_currency ?? match?.currency ?? "USD", "They receive"),
      currencySelect("source_currency", "USD", "Pay from"),
    ),
    h(
      "div",
      { class: "row wrap" },
      h("label", {}, "Reference", h("input", { name: "reference", required: true, maxlength: 140, value: prefill.reference ?? "" })),
      h(
        "label",
        {},
        "Reason",
        h("select", { name: "reason" }, ...TRANSFER_REASONS.map((r) => h("option", { value: r }, reasonLabel(r)))),
      ),
    ),
    h("button", { type: "submit" }, "Review"),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const beneficiary = beneficiaries.find((b) => b.id === field(form, "beneficiary_id"));
    if (!beneficiary) return;
    renderReview(root, beneficiary, {
      beneficiary_id: beneficiary.id,
      transfer_amount: Number(field(form, "transfer_amount")),
      transfer_currency: field(form, "transfer_currency"),
      source_currency: field(form, "source_currency"),
      transfer_method: beneficiary.methods.includes("LOCAL") || beneficiary.methods.length === 0 ? "LOCAL" : "SWIFT",
      reference: field(form, "reference"),
      reason: field(form, "reason"),
      request_id: crypto.randomUUID(),
    }, () => renderForm(root, beneficiaries, prefill));
  });

  mount(root, header("Send a payout", "Nothing is sent until you confirm"), form);
}

interface TransferArgs {
  [key: string]: unknown;
  transfer_amount: number;
  transfer_currency: string;
  source_currency: string;
  transfer_method: string;
  reference: string;
}

function renderReview(root: HTMLElement, beneficiary: BeneficiaryDto, args: TransferArgs, back: () => void): void {
  const send = h("button", { type: "button", class: "danger" }, "Send (sandbox)");
  const edit = h("button", { type: "button", class: "secondary" }, "Edit");
  const status = h("div", {});
  edit.addEventListener("click", back);

  send.addEventListener("click", async () => {
    send.setAttribute("disabled", "");
    edit.setAttribute("disabled", "");
    send.textContent = "Sending…";
    try {
      const { transfer } = await callTool<{ transfer: TransferDto }>("create_transfer", args);
      send.remove();
      edit.remove();
      status.replaceChildren(
        h(
          "div",
          { class: "success" },
          h("p", {}, `Sent. Status: ${transfer.status}`),
          h("p", { class: "muted small" }, `You pay ${money(transfer.source_amount, transfer.source_currency)} · Reference ${transfer.short_reference_id}`),
        ),
      );
    } catch (error: unknown) {
      send.removeAttribute("disabled");
      edit.removeAttribute("disabled");
      send.textContent = "Send (sandbox)";
      status.replaceChildren(errorBox(errorMessage(error)));
    }
  });

  mount(
    root,
    header("Review payout"),
    h(
      "article",
      { class: "card stack" },
      h("p", { class: "label" }, beneficiary.name),
      h("p", { class: "amount" }, money(args.transfer_amount, args.transfer_currency)),
      h("p", { class: "muted small" }, `From your ${args.source_currency} balance · ${args.transfer_method} · Ref "${args.reference}"`),
      h("div", { class: "row" }, edit, send),
      status,
    ),
  );
}
