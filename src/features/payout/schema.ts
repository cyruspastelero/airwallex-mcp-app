import { z } from "zod";
import { Amount, Currency, RequestId } from "../../server/validation";
import { MAX_TRANSFER_AMOUNT, TRANSFER_REASONS } from "./types";

export const ShowTransferInput = z.object({
  beneficiary_name: z.string().max(100).optional().describe("Who to pay; matched in the picker"),
  transfer_amount: Amount.optional(),
  transfer_currency: Currency.optional(),
  reference: z.string().max(140).optional(),
});

export const TransferInput = z.object({
  beneficiary_id: z.string().min(1),
  transfer_amount: Amount.max(
    MAX_TRANSFER_AMOUNT,
    `This server's limit is ${MAX_TRANSFER_AMOUNT} per transfer`,
  ),
  transfer_currency: Currency,
  source_currency: Currency,
  transfer_method: z.enum(["LOCAL", "SWIFT"]),
  reference: z.string().min(1).max(140),
  reason: z.enum(TRANSFER_REASONS),
  request_id: RequestId,
});
