export const CASH_FLOW_VIEW = "cash_flow";

export const CASH_FLOW_RANGES = { "24h": 1, "7d": 7, "28d": 28 } as const;
export type CashFlowRange = keyof typeof CASH_FLOW_RANGES;

export interface LedgerEntryDto {
  at: string;
  amount: number;
  description: string;
  type: string;
}

export interface CashFlowPayload {
  view: typeof CASH_FLOW_VIEW;
  currency: string;
  range: CashFlowRange;
  /** ISO time the range ends (now, when loaded). */
  until: string;
  entries: LedgerEntryDto[];
}
