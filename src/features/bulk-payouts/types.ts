export const BULK_VIEW = "bulk_payouts";
export const REVIEW_BULK_TOOL = "review_bulk_payouts";
export const MAX_BULK_ROWS = 25;

export interface BulkRowInput {
  recipient: string;
  amount: number;
  currency: string;
  reference?: string;
}

export interface BulkRow extends BulkRowInput {
  /** Set when exactly one saved recipient has this name. */
  recipient_id: string;
  recipient_name: string;
  method: string;
  /** Why this row can't be paid as written; empty when it's ready. */
  problem: string;
}

export interface BulkPayload {
  view: typeof BULK_VIEW;
  rows: BulkRow[];
}
