/** Shared by the server (validation) and the widget (pickers). No dependencies. */

/** Largest single transfer this PoC will send, in the transfer currency. */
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
