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
}
