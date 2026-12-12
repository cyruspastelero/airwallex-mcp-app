import { statusLabel } from "../../shared/format";
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, h, money, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import type { TransferDto } from "../payout/types";
import { MAX_TRANSFER_AMOUNT } from "../payout/types";
import { renderTracker } from "../transfer-tracker/view";
import { BULK_VIEW, type BulkPayload, type BulkRow, REVIEW_BULK_TOOL } from "./types";
import "./view.css";

interface Line {
  row: BulkRow;
  pick: HTMLInputElement;
  amount: HTMLInputElement;
  status: HTMLElement;
  requestId: string;
}

const defaultReference = (): string =>
  `Batch ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;

function totalsLabel(lines: Line[]): string {
  const sums = new Map<string, number>();
  for (const l of lines) sums.set(l.row.currency, (sums.get(l.row.currency) ?? 0) + Number(l.amount.value));
  return [...sums].map(([c, n]) => money(n, c)).join(" + ");
}

function renderBatch(root: HTMLElement, rows: BulkRow[]): void {
  const pay = h("button", { type: "button", class: "btn" }, "");
  const summary = h("p", { class: "hint", role: "status" });
  const lines: Line[] = rows.map((row) => ({
    row,
    pick: h("input", {
      type: "checkbox",
      checked: !row.problem,
      disabled: Boolean(row.problem),
      "aria-label": `Pay ${row.recipient}`,
    }),
    amount: h("input", {
      type: "number",
      min: "0.01",
      max: MAX_TRANSFER_AMOUNT,
      step: "0.01",
      value: String(row.amount),
      disabled: Boolean(row.problem),
      "aria-label": `Amount for ${row.recipient}`,
    }),
    status: h(
      "td",
      { class: "state" },
      row.problem
        ? h("span", { class: "flag-bad" }, "Needs attention")
        : h("span", { class: "flag-ok" }, "Ready"),
    ),
    requestId: crypto.randomUUID(),
  }));
  const chosen = (): Line[] =>
    lines.filter((l) => l.pick.checked && !l.pick.disabled && Number(l.amount.value) > 0);
  const refresh = (): void => {
    const n = chosen().length;
    pay.disabled = n === 0;
    pay.textContent = n
      ? `Pay ${n} ${n === 1 ? "transfer" : "transfers"}: ${totalsLabel(chosen())}`
      : "Nothing selected";
  };
  for (const l of lines) {
    l.pick.addEventListener("change", refresh);
    l.amount.addEventListener("input", refresh);
  }

  const table = h(
    "table",
    { class: "batch" },
    h(
      "thead",
      {},
      h(
        "tr",
        {},
        h("th", {}, ""),
        h("th", {}, "Recipient"),
        h("th", {}, "Amount"),
        h("th", {}, "Reference"),
        h("th", {}, "Status"),
      ),
    ),
    h(
      "tbody",
      {},
      ...lines.map((l) =>
        h(
          "tr",
          { class: l.row.problem ? "bad" : "" },
          h("td", {}, l.pick),
          h(
            "td",
            {},
            h(
              "div",
              { class: "who" },
              h("strong", {}, l.row.recipient),
              h(
                "span",
                { class: `hint${l.row.problem ? " why" : ""}` },
                l.row.problem || `Saved as ${l.row.recipient_name}`,
              ),
            ),
          ),
          h("td", {}, h("div", { class: "amt" }, l.amount, h("span", { class: "code" }, l.row.currency))),
          h("td", { class: "hint" }, l.row.reference || defaultReference()),
          l.status,
        ),
      ),
    ),
  );

  pay.addEventListener("click", async () => {
    const batch = chosen();
    busy(pay, "Paying…");
    for (const l of lines) {
      l.pick.disabled = true;
      l.amount.disabled = true;
    }
    let sent = 0;
    for (const l of batch) {
      l.status.replaceChildren(h("span", { class: "hint" }, "Sending…"));
      try {
        const { transfer } = await callTool<{ transfer: TransferDto }>("create_transfer", {
          beneficiary_id: l.row.recipient_id,
          transfer_amount: Number(l.amount.value),
          transfer_currency: l.row.currency,
          source_currency: l.row.currency,
          transfer_method: l.row.method,
          reference: l.row.reference || defaultReference(),
          reason: "business_expenses",
          request_id: l.requestId,
        });
        sent += 1;
        const track = h("button", { type: "button", class: "link" }, "Track");
        track.addEventListener("click", () =>
          renderTracker(root, {
            id: transfer.id,
            short_reference_id: transfer.short_reference_id,
            status: transfer.status,
            amount: transfer.transfer_amount,
            currency: transfer.transfer_currency,
            recipient: l.row.recipient_name,
            reference: l.row.reference ?? "",
            failure_reason: "",
            updated_at: "",
          }),
        );
        l.status.replaceChildren(h("span", { class: "flag-ok" }, statusLabel(transfer.status)), " ", track);
      } catch (error: unknown) {
        l.status.replaceChildren(
          h("span", { class: "flag-bad", title: errorMessage(error) }, "Failed"),
          h("span", { class: "hint why" }, errorMessage(error)),
        );
      }
    }
    pay.remove();
    summary.textContent = `Sent ${sent} of ${batch.length}.${rows.some((r) => r.problem) ? " Rows that need attention were not paid." : ""}`;
    tellModel(
      `The user paid ${sent} of ${rows.length} rows from the batch in the Airwallex sandbox (${totalsLabel(batch)}).`,
    );
  });

  const flagged = rows.filter((r) => r.problem).length;
  mount(
    root,
    title("Pay a batch"),
    h(
      "p",
      { class: "hint" },
      flagged
        ? `${rows.length - flagged} ready. ${flagged} ${flagged === 1 ? "needs" : "need"} attention and won't be paid.`
        : `All ${rows.length} rows match a saved recipient.`,
    ),
    h("div", { class: "scroll" }, table),
    h("div", { class: "actions" }, pay),
    summary,
  );
  refresh();
}

/** While the model is still writing the list: show the rows arriving. */
function renderArriving(root: HTMLElement, args: Record<string, unknown>): void {
  const rows = Array.isArray(args.rows) ? (args.rows as Partial<BulkRow>[]) : [];
  mount(
    root,
    title("Pay a batch"),
    h(
      "p",
      { class: "hint", role: "status" },
      `Reading the list… ${rows.length} ${rows.length === 1 ? "row" : "rows"} so far`,
    ),
    h(
      "div",
      { class: "scroll" },
      h(
        "table",
        { class: "batch" },
        h(
          "tbody",
          {},
          ...rows.map((r) =>
            h(
              "tr",
              { class: "arriving" },
              h("td", {}, h("strong", {}, r.recipient ?? "…")),
              h(
                "td",
                { class: "num" },
                typeof r.amount === "number" ? money(r.amount, r.currency ?? "USD") : "…",
              ),
              h("td", { class: "hint" }, "Checking…"),
            ),
          ),
        ),
      ),
    ),
  );
}

export const bulkPayoutsView: View<BulkPayload> = {
  id: BULK_VIEW,
  render: (root, payload) => renderBatch(root, payload.rows),
  input: { tool: REVIEW_BULK_TOOL, partial: renderArriving, complete: renderArriving },
};
