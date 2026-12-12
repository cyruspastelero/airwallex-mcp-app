import { statusLabel } from "../../shared/format";
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import {
  busy,
  currencySelect,
  errorBox,
  field,
  h,
  money,
  moneyField,
  mount,
  outcome,
  title,
} from "../../ui/dom";
import type { View } from "../../ui/view";
import { renderTracker } from "../transfer-tracker/view";
import {
  type BeneficiaryDto,
  MAX_TRANSFER_AMOUNT,
  PAYOUT_VIEW,
  type PayoutPayload,
  type PayoutPrefill,
  TRANSFER_REASONS,
  type TransferDto,
} from "./types";

interface TransferArgs {
  [key: string]: unknown;
  beneficiary_id: string;
  transfer_amount: number;
  transfer_currency: string;
  source_currency: string;
  transfer_method: "LOCAL" | "SWIFT";
  reference: string;
  reason: string;
  request_id: string;
}

type Step = "Details" | "Review" | "Sent";
const STEPS: Step[] = ["Details", "Review", "Sent"];

function steps(current: Step): HTMLElement {
  const at = STEPS.indexOf(current);
  return h(
    "ol",
    { class: "steps", "aria-label": "Progress" },
    ...STEPS.map((s, i) =>
      h("li", { class: i < at ? "done" : undefined, "aria-current": i === at ? "step" : undefined }, s),
    ),
  );
}

const methodLabel = (m: string): string => (m === "SWIFT" ? "SWIFT (international)" : "Local bank transfer");

export async function renderTransfer(root: HTMLElement, prefill: PayoutPrefill = {}): Promise<void> {
  mount(root, title("Send money"), h("p", { class: "hint" }, "Loading saved recipients…"));
  let beneficiaries: BeneficiaryDto[];
  try {
    ({ beneficiaries } = await callTool<{ beneficiaries: BeneficiaryDto[] }>("list_beneficiaries", {}));
  } catch (error: unknown) {
    mount(root, title("Send money"), errorBox(errorMessage(error)));
    return;
  }
  if (!beneficiaries[0]) {
    mount(
      root,
      title("Send money"),
      h(
        "p",
        { class: "hint" },
        "No saved recipients in this sandbox account. Add one in the Airwallex sandbox web app, then ask again.",
      ),
    );
    return;
  }
  const [first] = beneficiaries;
  const wanted = prefill.beneficiary_name?.toLowerCase();
  const match = wanted ? beneficiaries.find((b) => b.name.toLowerCase().includes(wanted)) : undefined;
  renderDetails(root, beneficiaries, {
    beneficiary_id: match?.id ?? first.id,
    transfer_amount: prefill.transfer_amount ?? 0,
    transfer_currency: prefill.transfer_currency ?? match?.currency ?? "USD",
    source_currency: "USD",
    transfer_method: "LOCAL",
    reference: prefill.reference ?? "",
    reason: "business_expenses",
    request_id: "",
  });
}

function renderDetails(root: HTMLElement, beneficiaries: BeneficiaryDto[], draft: TransferArgs): void {
  const recipient = h(
    "select",
    { name: "beneficiary_id", required: true },
    ...beneficiaries.map((b) =>
      h(
        "option",
        { value: b.id, selected: b.id === draft.beneficiary_id },
        `${b.name} (${b.currency || "?"}, ${b.country || "?"})`,
      ),
    ),
  );
  const form = h(
    "form",
    { class: "fields" },
    h("label", {}, "To", recipient),
    h(
      "div",
      { class: "pair" },
      moneyField({
        label: "They receive",
        amountName: "transfer_amount",
        currencyName: "transfer_currency",
        amount: draft.transfer_amount || undefined,
        currency: draft.transfer_currency,
        max: MAX_TRANSFER_AMOUNT,
      }),
      h(
        "label",
        {},
        "Pay from your",
        currencySelect("source_currency", draft.source_currency, "Pay from balance"),
      ),
    ),
    h(
      "div",
      { class: "pair" },
      h(
        "label",
        {},
        "Reference they'll see",
        h("input", {
          name: "reference",
          required: true,
          maxlength: 140,
          value: draft.reference,
          placeholder: "Invoice 1042",
        }),
      ),
      h(
        "label",
        {},
        "Reason",
        h(
          "select",
          { name: "reason" },
          ...TRANSFER_REASONS.map((r) =>
            h("option", { value: r, selected: r === draft.reason }, statusLabel(r)),
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "actions" },
      h("button", { type: "submit", class: "btn" }, "Review"),
      h("span", { class: "hint" }, "Nothing is sent until you confirm."),
    ),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const b = beneficiaries.find((x) => x.id === field(form, "beneficiary_id"));
    if (!b) return;
    renderReview(root, beneficiaries, b, {
      beneficiary_id: b.id,
      transfer_amount: Number(field(form, "transfer_amount")),
      transfer_currency: field(form, "transfer_currency"),
      source_currency: field(form, "source_currency"),
      transfer_method: b.methods.includes("LOCAL") || b.methods.length === 0 ? "LOCAL" : "SWIFT",
      reference: field(form, "reference"),
      reason: field(form, "reason"),
      // Made once per review: a second click on Send replays, never pays twice.
      request_id: crypto.randomUUID(),
    });
  });

  mount(root, title("Send money"), steps("Details"), form);
}

function receipt(b: BeneficiaryDto, args: TransferArgs): HTMLElement {
  const line = (term: string, value: string): HTMLElement[] => [
    h("dt", {}, term),
    h("dd", { class: "num" }, value),
  ];
  return h(
    "dl",
    { class: "ledger", style: "display:grid;grid-template-columns:auto 1fr;gap:0" },
    ...[
      line("To", `${b.name}`),
      line("They receive", money(args.transfer_amount, args.transfer_currency)),
      line("Paid from", `${args.source_currency} balance`),
      line("Method", methodLabel(args.transfer_method)),
      line("Reference", args.reference),
      line("Reason", statusLabel(args.reason)),
    ]
      .flat()
      .map((el) => {
        el.setAttribute("style", "padding:10px 0;border-bottom:1px solid var(--rule);margin:0");
        return el;
      }),
  );
}

function renderReview(
  root: HTMLElement,
  beneficiaries: BeneficiaryDto[],
  b: BeneficiaryDto,
  args: TransferArgs,
): void {
  const amount = money(args.transfer_amount, args.transfer_currency);
  const send = h("button", { type: "button", class: "btn" }, `Send ${amount}`);
  const back = h("button", { type: "button", class: "btn quiet" }, "Edit");
  const problem = h("div", {});
  back.addEventListener("click", () => renderDetails(root, beneficiaries, args));

  send.addEventListener("click", async () => {
    busy(send, "Sending…");
    back.disabled = true;
    problem.replaceChildren();
    try {
      const { transfer } = await callTool<{ transfer: TransferDto }>("create_transfer", args);
      const paid = money(transfer.source_amount, transfer.source_currency);
      const track = h("button", { type: "button", class: "btn" }, "Track this transfer");
      track.addEventListener("click", () =>
        renderTracker(root, {
          id: transfer.id,
          short_reference_id: transfer.short_reference_id,
          status: transfer.status,
          amount: transfer.transfer_amount,
          currency: transfer.transfer_currency,
          recipient: b.name,
          reference: String(args.reference ?? ""),
          failure_reason: "",
          updated_at: "",
        }),
      );
      mount(
        root,
        title("Send money"),
        steps("Sent"),
        receipt(b, args),
        outcome(
          `${statusLabel(transfer.status)}: ${amount} to ${b.name}`,
          `You pay ${paid}. Reference ${transfer.short_reference_id}`,
        ),
        h("div", { class: "actions" }, track),
      );
      tellModel(
        `The user sent ${amount} to ${b.name} in the Airwallex sandbox (paid ${paid}). Status ${transfer.status}, reference ${transfer.short_reference_id}.`,
      );
    } catch (error: unknown) {
      busy(send, null);
      back.disabled = false;
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  });

  mount(
    root,
    title("Send money"),
    steps("Review"),
    receipt(b, args),
    h("div", { class: "actions" }, send, back),
    problem,
  );
}

export const payoutView: View<PayoutPayload> = {
  id: PAYOUT_VIEW,
  render: (root, payload) => renderTransfer(root, payload.prefill),
};
