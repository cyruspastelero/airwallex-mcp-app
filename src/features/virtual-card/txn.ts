import type { TxnState } from "./types";

/** Where a card transaction stands, from the API's type and status. */
export function txnState(type: string, status: string): TxnState {
  if (status === "FAILED" || status === "DECLINED") return "declined";
  if (status === "REVERSED") return "reversed";
  if (type === "REFUND") return "refund";
  if (type === "AUTHORIZATION" && status === "PENDING") return "pending";
  if (type === "CLEARING" && status === "APPROVED") return "captured";
  return "other";
}
