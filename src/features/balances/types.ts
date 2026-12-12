export const BALANCES_VIEW = "balances";

export interface BalanceDto {
  currency: string;
  available: number;
  pending: number;
  total: number;
}

export interface BalancesPayload {
  view: typeof BALANCES_VIEW;
  balances: BalanceDto[];
  /** Business name from the account, shown under the title. Empty when unavailable. */
  business: string;
}
