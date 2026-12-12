/** Raw Airwallex JSON to the small shapes the widget draws, and request bodies. Pure. */
import { items, num, obj, type Raw, str } from "../../server/read";
import type { DisputeDto, PaymentCustomerDto, PaymentDto, RefundDto } from "./types";

/** "[Inv] inv_xxx" and "[Sub] inv_xxx" are internal order ids; say what the payment was for. */
export function tidyDescription(raw: string): string {
  if (/^\[Inv\]/i.test(raw)) return "Invoice payment";
  if (/^\[Sub\]/i.test(raw)) return "Subscription payment";
  return raw;
}

export function toPayment(raw: Raw): PaymentDto {
  const customer = obj(raw.customer);
  return {
    id: str(raw.id),
    amount: num(raw.amount),
    currency: str(raw.currency),
    status: str(raw.status),
    customer: str(customer.name) || str(customer.email),
    description: tidyDescription(str(raw.merchant_order_id) || str(raw.descriptor)),
    created_at: str(raw.created_at),
    captured_amount: num(raw.captured_amount),
  };
}

export const toPayments = (raw: unknown): PaymentDto[] => items(raw).map(toPayment);

export function toRefund(raw: Raw): RefundDto {
  return {
    id: str(raw.id),
    amount: num(raw.amount),
    currency: str(raw.currency),
    status: str(raw.status),
    reason: str(raw.reason),
    created_at: str(raw.created_at),
  };
}

export function toDispute(raw: Raw): DisputeDto {
  const reason = obj(raw.reason);
  return {
    id: str(raw.id),
    stage: str(raw.stage),
    status: str(raw.status),
    amount: num(raw.amount),
    currency: str(raw.currency),
    reason: str(reason.description) || str(reason.type),
    due_at: str(raw.due_at),
    payment_intent_id: str(raw.payment_intent_id),
    customer: str(raw.customer_name),
  };
}

export function toCustomer(raw: Raw): PaymentCustomerDto {
  return {
    id: str(raw.id),
    name: [str(raw.first_name), str(raw.last_name)].filter(Boolean).join(" "),
    email: str(raw.email),
    created_at: str(raw.created_at),
  };
}

const FINAL_DISPUTE = ["ACCEPTED", "WON", "LOST", "REVERSED", "EXPIRED"];
export const canRespondToDispute = (status: string): boolean => status === "REQUIRES_RESPONSE";
export const isFinalDispute = (status: string): boolean => FINAL_DISPUTE.includes(status);

/** What is still refundable: captured minus refunds that haven't failed. */
export function refundable(payment: PaymentDto, refunds: RefundDto[]): number {
  const taken = refunds.filter((r) => r.status !== "FAILED").reduce((sum, r) => sum + r.amount, 0);
  return Math.max(0, Math.round((payment.captured_amount - taken) * 100) / 100);
}

/** Airwallex wants "2026-12-30T10:00:00+0000", not the ISO "Z" form. */
export function dueIn(days: number, now: Date = new Date()): string {
  const due = new Date(now.getTime() + days * 86_400_000);
  return `${due.toISOString().slice(0, 19)}+0000`;
}

export interface ChallengeInput {
  request_id: string;
  note: string;
  reason: string;
  product_type: string;
}

/**
 * Challenge body for a chargeback. Airwallex also wants an evidence file
 * (uploaded through its file service); the note travels as the file's description.
 */
export function challengeBody(input: ChallengeInput, fileIds: string[] = []): Raw {
  return {
    request_id: input.request_id,
    reason: input.reason,
    product_type: input.product_type,
    product_description: input.note,
    refund_refusal_reason: input.note,
    ...(fileIds.length
      ? {
          supporting_documents: {
            documents: [{ type: "PRIMARY", description: input.note, file_ids: fileIds }],
          },
        }
      : {}),
  };
}
