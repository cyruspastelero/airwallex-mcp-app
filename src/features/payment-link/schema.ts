import { z } from "zod";
import { Amount, Currency } from "../../server/validation";

export const ShowPaymentLinkInput = z.object({
  title: z.string().max(100).optional().describe("Shown on the checkout page"),
  amount: Amount.optional(),
  currency: Currency.optional(),
});

export const PaymentLinkInput = z.object({
  title: z.string().min(1).max(100),
  amount: Amount,
  currency: Currency,
  reusable: z.boolean(),
  description: z.string().max(500).optional(),
});

export const PaymentLinkIdInput = z.object({
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
});
