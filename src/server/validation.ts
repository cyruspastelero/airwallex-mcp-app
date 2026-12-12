/** Input building blocks shared by every feature's schemas. */
import { z } from "zod";

export const Currency = z.string().regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code, e.g. USD");

export const Amount = z
  .number()
  .positive("Amount must be more than zero")
  // Compare with a tolerance: 1.1 * 100 is 110.00000000000001 in floating point.
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use at most 2 decimal places");

/** Made once per confirm screen in the widget, so a double click replays instead of repeating. */
export const RequestId = z.uuid("request_id must be a UUID");

export const EmptyInput = z.object({});
