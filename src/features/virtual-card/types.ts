export const CARD_VIEW = "virtual_card";

/** Largest per-purchase limit or simulated purchase this server accepts, in USD. */
export const MAX_CARD_LIMIT = 1_000;
export const DEMO_MERCHANTS = ["Figma", "AWS", "Notion", "Google Ads", "Uber"] as const;

export interface CardDto {
  id: string;
  nickname: string;
  last4: string;
  brand: string;
  status: string;
  limit: number;
  limit_currency: string;
  cardholder_name: string;
  cardholder_status: string;
}

export interface CardTransactionDto {
  id: string;
  merchant: string;
  amount: number;
  currency: string;
  approved: boolean;
  failure_reason: string;
  at: string;
  /** What the person can do with it next; see txnState. */
  state: TxnState;
}

export type TxnState = "pending" | "captured" | "refund" | "reversed" | "declined" | "other";

export const LIMIT_INTERVALS = ["PER_TRANSACTION", "DAILY", "WEEKLY", "MONTHLY"] as const;
export type LimitInterval = (typeof LIMIT_INTERVALS)[number];
/** Largest daily, weekly or monthly limit the edit form accepts, in the card's currency. */
export const MAX_PERIOD_LIMIT = 100_000;

export interface LimitDto {
  interval: string;
  amount: number;
  remaining: number;
}

export interface CardLimitsDto {
  currency: string;
  limits: LimitDto[];
}

/** Full card details. Only the reveal tool returns these, and only to the widget. */
export interface CardSecretsDto {
  number: string;
  cvv: string;
  expiry: string;
  name_on_card: string;
}

export interface CardPayload {
  view: typeof CARD_VIEW;
  card: CardDto | null;
}
