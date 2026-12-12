import { z } from "zod";
import { Amount, Currency, RequestId } from "../../server/validation";
import { MAX_SIMULATED_AMOUNT } from "./types";

export const ShowReceivingInput = z.object({
  currency: Currency.optional().describe("Currency the user wants to receive, e.g. EUR"),
});

export const GlobalAccountIdInput = z.object({ global_account_id: z.uuid() });

export const DirectDebitInput = z.object({
  funding_source_id: z.uuid(),
  amount: Amount,
  currency: Currency,
  request_id: RequestId,
});

export const SimulateDepositInput = z.object({
  global_account_id: z.uuid(),
  amount: Amount.max(MAX_SIMULATED_AMOUNT, `At most ${MAX_SIMULATED_AMOUNT} per simulation`),
});
