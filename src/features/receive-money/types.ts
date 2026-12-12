export const RECEIVE_VIEW = "receive_money";

export interface RoutingCodeDto {
  type: string;
  value: string;
}

/** How one currency is received: the method (LOCAL or SWIFT) and its bank codes. */
export interface RoutingDto {
  currency: string;
  method: string;
  clearing: string;
  codes: RoutingCodeDto[];
}

export interface GlobalAccountDto {
  id: string;
  name: string;
  nickname: string;
  status: string;
  country: string;
  bank_name: string;
  bank_address: string;
  swift: string;
  account_number: string;
  iban: string;
  codes: RoutingCodeDto[];
  routing: RoutingDto[];
  currencies: string[];
}

export interface IncomingTransactionDto {
  id: string;
  amount: number;
  currency: string;
  status: string;
  payer: string;
  at: string;
}

export interface DepositDto {
  id: string;
  amount: number;
  currency: string;
  status: string;
  type: string;
  at: string;
}

export interface LinkedAccountDto {
  id: string;
  name: string;
  last4: string;
  type: string;
  status: string;
  currencies: string[];
  can_debit: boolean;
}

export interface ReceivingOverviewDto {
  accounts: GlobalAccountDto[];
  linked: LinkedAccountDto[];
  deposits: DepositDto[];
}

export interface ReceivePayload extends ReceivingOverviewDto {
  view: typeof RECEIVE_VIEW;
  currency: string;
}

/** Largest amount the sandbox simulations in this widget accept. */
export const MAX_SIMULATED_AMOUNT = 10_000;

export interface DetailRow {
  label: string;
  value: string;
}
