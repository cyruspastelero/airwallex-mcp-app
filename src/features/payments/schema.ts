import { z } from "zod";
import { Amount, RequestId } from "../../server/validation";
import { CHALLENGE_REASONS, PAYMENT_STATUSES, PRODUCT_TYPES, TEST_DISPUTE_REASONS } from "./types";

const Id = z.string().regex(/^[A-Za-z0-9_-]{5,64}$/, "Not a valid id");
const codes = <T extends readonly { code: string }[]>(list: T) =>
  z.enum(list.map((c) => c.code) as [string, ...string[]]);

export const ShowPaymentsInput = z.object({
  status: z.enum(PAYMENT_STATUSES).optional().describe("Only show payments with this status"),
});

export const ListPaymentsInput = z.object({ status: z.enum(PAYMENT_STATUSES).optional() });
export const PaymentIdInput = z.object({ payment_intent_id: Id });
export const EmptyListInput = z.object({});

export const CreateRefundInput = z.object({
  request_id: RequestId,
  payment_intent_id: Id,
  /** Leave out to refund everything not yet refunded. */
  amount: Amount.optional(),
  reason: z.string().trim().max(128).optional(),
});

export const AcceptDisputeInput = z.object({ request_id: RequestId, dispute_id: Id });

export const ChallengeDisputeInput = z.object({
  request_id: RequestId,
  dispute_id: Id,
  note: z.string().trim().min(3, "Write a short note for the evidence").max(500),
  reason: codes(CHALLENGE_REASONS).default("OTHER_REASONS"),
  product_type: codes(PRODUCT_TYPES).default("DIGITAL_PRODUCT_OR_SERVICE"),
});

export const SimulateDisputeInput = z.object({
  payment_intent_id: Id,
  reason_code: codes(TEST_DISPUTE_REASONS).default("13.1"),
});
export const DisputeIdInput = z.object({ dispute_id: Id });
export const ResolveDisputeInput = z.object({
  dispute_id: Id,
  in_favor_of: z.enum(["MERCHANT", "CUSTOMER"]),
});
