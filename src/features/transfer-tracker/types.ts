export const TRACKER_VIEW = "transfer_tracker";

/** The happy path, in order. FAILED and CANCELLED can happen from any of them. */
export const TRANSFER_STAGES = ["SCHEDULED", "PROCESSING", "SENT", "PAID"] as const;
export const FINAL_STATUSES = ["PAID", "FAILED", "CANCELLED"];

export interface TrackedTransferDto {
  id: string;
  short_reference_id: string;
  status: string;
  amount: number;
  currency: string;
  recipient: string;
  reference: string;
  failure_reason: string;
  updated_at: string;
}

export interface TrackerPayload {
  view: typeof TRACKER_VIEW;
  transfer: TrackedTransferDto;
}
