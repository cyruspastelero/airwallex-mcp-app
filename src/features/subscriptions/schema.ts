import { z } from "zod";
import { Amount, Currency, RequestId } from "../../server/validation";
import { INTERVALS } from "./types";

const id = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}_[A-Za-z0-9]{6,40}$`), `Not a ${prefix} id`);

export const ProductId = id("prd");

export const ShowPlansInput = z.object({});

export const CreateProductPriceInput = z.object({
  request_id: RequestId,
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(300).optional(),
  currency: Currency,
  amount: Amount,
  interval: z.enum(INTERVALS),
});

export const CreateCouponInput = z
  .object({
    request_id: RequestId,
    name: z.string().trim().min(1).max(100),
    discount_model: z.enum(["PERCENTAGE", "FLAT"]),
    percentage_off: z.number().gt(0).max(100).optional(),
    amount_off: Amount.optional(),
    currency: Currency.optional(),
    duration_type: z.enum(["ONCE", "CUSTOM", "INDEFINITELY"]),
    duration_months: z.number().int().min(1).max(120).optional(),
  })
  .superRefine((v, ctx) => {
    const need = (ok: boolean, path: string, message: string): void => {
      if (!ok) ctx.addIssue({ code: "custom", path: [path], message });
    };
    if (v.discount_model === "PERCENTAGE")
      need(v.percentage_off !== undefined, "percentage_off", "Add a percentage");
    else
      need(
        v.amount_off !== undefined && v.currency !== undefined,
        "amount_off",
        "Add an amount and currency",
      );
    if (v.duration_type === "CUSTOM")
      need(v.duration_months !== undefined, "duration_months", "Add a number of months");
  });

export const StartSubscriptionInput = z.object({
  request_id: RequestId,
  price_id: id("pri"),
  customer_id: id("bcus"),
  coupon_id: id("coup").optional(),
  quantity: z.number().int().min(1).max(10_000).default(1),
});

export const SubscriptionIdInput = z.object({ subscription_id: id("sub") });
