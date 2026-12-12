import { z } from "zod";
import { Amount, RequestId } from "../../server/validation";
import { DEMO_MERCHANTS, MAX_CARD_LIMIT } from "./types";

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
});
