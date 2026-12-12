import { z } from "zod";
import { Currency } from "../../server/validation";

export const CashFlowInput = z.object({
  currency: Currency.default("USD").describe("Which balance to chart"),
  range: z.enum(["24h", "7d", "28d"]).default("7d").describe("24h is hourly; 7d and 28d are daily"),
});
