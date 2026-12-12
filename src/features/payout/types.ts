export const PAYOUT_VIEW = "payout";

/** Largest single transfer this server will send, in the transfer currency. */
export const MAX_TRANSFER_AMOUNT = 10_000;

/** A subset of Airwallex's accepted transfer reasons. */
export const TRANSFER_REASONS = [
  "business_expenses",
  "goods_purchased",
  "professional_business_services",
  "technical_services",
  "bill_payment",
  "transfer_to_own_account",
  "wages_salary",
  "travel",
  "other_services",
] as const;

export interface PayoutPrefill {
  beneficiary_name?: string;
  transfer_amount?: number;
  transfer_currency?: string;
  reference?: string;
}

export interface PayoutPayload {
  view: typeof PAYOUT_VIEW;
  prefill: PayoutPrefill;
}

export interface BeneficiaryDto {
  id: string;
  name: string;
  currency: string;
  country: string;
  methods: string[];
}

export interface TransferDto {
  id: string;
  short_reference_id: string;
  status: string;
  transfer_amount: number;
  transfer_currency: string;
  source_amount: number;
  source_currency: string;
  fee: number;
}
