export const PAYMENTS_VIEW = "payments";
export const SHOW_PAYMENTS_TOOL = "show_payments";

export const PAYMENT_STATUSES = [
  "SUCCEEDED",
  "REQUIRES_PAYMENT_METHOD",
  "REQUIRES_CUSTOMER_ACTION",
  "REQUIRES_CAPTURE",
  "PENDING",
  "CANCELLED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Test reason codes the sandbox accepts for a Visa payment. */
export const TEST_DISPUTE_REASONS = [
  { code: "13.1", label: "Product or service not received" },
  { code: "10.4", label: "Fraud, card not present" },
] as const;

export const CHALLENGE_REASONS = [
  { code: "PRODUCT_RECEIVED", label: "The customer received the product or service" },
  { code: "PURCHASE_HISTORY", label: "The customer has bought from us before" },
  { code: "NOT_ENTITLED", label: "The customer is not entitled to a refund" },
  { code: "AUTHENTIC_PRODUCT", label: "The product is genuine and not defective" },
  { code: "OTHER_REASONS", label: "Another reason" },
] as const;

export const PRODUCT_TYPES = [
  { code: "DIGITAL_PRODUCT_OR_SERVICE", label: "Digital product or service" },
  { code: "PHYSICAL_GOODS", label: "Physical goods" },
  { code: "OFFLINE_SERVICE", label: "Offline service" },
  { code: "OTHERS", label: "Something else" },
] as const;

export interface PaymentDto {
  id: string;
  amount: number;
  currency: string;
  status: string;
  /** Customer name or email, whichever the payment has. */
  customer: string;
  /** What the payer was charged for (the merchant's order reference). */
  description: string;
  created_at: string;
  captured_amount: number;
}

export interface RefundDto {
  id: string;
  amount: number;
  currency: string;
  status: string;
  reason: string;
  created_at: string;
}

export interface DisputeDto {
  id: string;
  stage: string;
  status: string;
  amount: number;
  currency: string;
  reason: string;
  due_at: string;
  payment_intent_id: string;
  customer: string;
}

export interface PaymentCustomerDto {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface PaymentsPayload {
  view: typeof PAYMENTS_VIEW;
  payments: PaymentDto[];
  status: PaymentStatus | "";
}
