/** Match each pasted row to one saved recipient and say what's wrong with it, if anything. Pure. */
import type { RecipientRecord } from "../invoice-guard/check";
import { findRecipient } from "../invoice-guard/check";
import { MAX_TRANSFER_AMOUNT } from "../payout/types";
import type { BulkRow, BulkRowInput } from "./types";

export function checkRows(rows: BulkRowInput[], recipients: RecipientRecord[]): BulkRow[] {
  return rows.map((row) => {
    const match = findRecipient(row.recipient, recipients);
    const base = {
      ...row,
      recipient_id: match?.id ?? "",
      recipient_name: match?.name ?? "",
      method: match?.methods[0] ?? "",
    };
    if (!match) return { ...base, problem: `No single saved recipient named "${row.recipient}"` };
    if (match.currency && match.currency !== row.currency) {
      return { ...base, problem: `${match.name} is paid in ${match.currency}, not ${row.currency}` };
    }
    if (row.amount > MAX_TRANSFER_AMOUNT) {
      return {
        ...base,
        problem: `Over this server's ${MAX_TRANSFER_AMOUNT.toLocaleString()} limit per transfer`,
      };
    }
    if (!base.method) return { ...base, problem: `${match.name} has no payment method on file` };
    return { ...base, problem: "" };
  });
}
