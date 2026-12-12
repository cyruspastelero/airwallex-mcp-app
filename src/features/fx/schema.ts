import { z } from "zod";
import { Amount, Currency, RequestId } from "../../server/validation";

export const ShowFxInput = z.object({
  sell_currency: Currency.optional().describe("Currency to sell, e.g. USD"),
  buy_currency: Currency.optional().describe("Currency to buy, e.g. EUR"),
  sell_amount: Amount.optional().describe("Amount of sell_currency to convert"),
});

const QuoteFields = z.object({ sell_currency: Currency, buy_currency: Currency, sell_amount: Amount });

const differentCurrencies = (v: { sell_currency: string; buy_currency: string }): boolean =>
  v.sell_currency !== v.buy_currency;
const sameCurrencyMessage = { message: "Pick two different currencies", path: ["buy_currency"] };

export const QuoteInput = QuoteFields.refine(differentCurrencies, sameCurrencyMessage);

export const ConversionInput = QuoteFields.extend({
  quote_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  request_id: RequestId,
}).refine(differentCurrencies, sameCurrencyMessage);
