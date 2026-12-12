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
}

export interface CardTransactionDto {
  id: string;
  merchant: string;
  amount: number;
  currency: string;
  approved: boolean;
  failure_reason: string;
  at: string;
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
