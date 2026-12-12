import { z } from "zod";
import { Amount, Currency, RequestId } from "../../server/validation";
import { DEMO_MERCHANTS, LIMIT_INTERVALS, MAX_CARD_LIMIT, MAX_PERIOD_LIMIT } from "./types";

export const ShowCardInput = z.object({
  nickname: z.string().max(40).optional().describe("Which card, by nickname. Leave out for the most recent."),
});

export const CardIdInput = z.object({ card_id: z.uuid() });

export const CreateCardInput = z.object({
  nickname: z.string().min(1).max(40),
  limit: Amount.max(MAX_CARD_LIMIT, `This server's limit is ${MAX_CARD_LIMIT} USD per purchase`),
  request_id: RequestId,
});

export const FreezeInput = z.object({ card_id: z.uuid(), frozen: z.boolean() });

export const PurchaseInput = z.object({
  card_id: z.uuid(),
  merchant: z.enum(DEMO_MERCHANTS),
  amount: Amount.max(MAX_CARD_LIMIT),
  hold: z.boolean().optional().describe("Hold for capture: authorize now, capture or reverse later."),
});

const LimitRow = z
  .object({ interval: z.enum(LIMIT_INTERVALS), amount: Amount.max(MAX_PERIOD_LIMIT) })
  .refine((l) => l.interval !== "PER_TRANSACTION" || l.amount <= MAX_CARD_LIMIT, {
    message: `This server's limit is ${MAX_CARD_LIMIT} per purchase`,
    path: ["amount"],
  });

export const UpdateLimitsInput = z.object({
  card_id: z.uuid(),
  currency: Currency,
  limits: z
    .array(LimitRow)
    .min(1, "Set at least one limit")
    .max(LIMIT_INTERVALS.length)
    .refine((rows) => new Set(rows.map((r) => r.interval)).size === rows.length, "Each interval once"),
});

const Merchant = z.string().min(1).max(43).optional();

export const TransactionIdInput = z.object({ transaction_id: z.uuid(), merchant: Merchant });

export const RefundInput = z.object({
  card_id: z.uuid(),
  transaction_id: z.uuid(),
  amount: Amount.max(MAX_CARD_LIMIT),
  currency: Currency,
  merchant: Merchant,
});
