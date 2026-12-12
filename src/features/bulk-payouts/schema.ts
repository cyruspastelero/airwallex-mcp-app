import { z } from "zod";
import { Amount, Currency } from "../../server/validation";
import { MAX_BULK_ROWS } from "./types";

export const BulkInput = z.object({
  rows: z
    .array(
      z.object({
        recipient: z.string().min(1).max(100).describe("Recipient name exactly as written in the list"),
        amount: Amount,
        currency: Currency,
        reference: z.string().max(140).optional(),
      }),
    )
    .min(1)
    .max(MAX_BULK_ROWS, `At most ${MAX_BULK_ROWS} rows per batch`),
});
