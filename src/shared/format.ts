/** Formatting shared by the widget and its tests. No DOM, no dependencies. */

/**
 * "1 USD = 0.9202 EUR", read in the direction the person is converting.
 *
 * Airwallex's `client_rate` is quoted for the currency pair (EURUSD), not the
 * sell → buy direction, so it is never shown directly. The two amounts are
 * the source of truth.
 */
export function rateLabel(sell: number, sellCurrency: string, buy: number, buyCurrency: string): string {
  if (!(sell > 0) || !(buy > 0)) return "";
  return `1 ${sellCurrency} = ${(buy / sell).toFixed(4)} ${buyCurrency}`;
}

/** API codes as words: "SETTLED" → "Settled", "business_expenses" → "Business expenses". */
export function statusLabel(code: string): string {
  const words = code.toLowerCase().replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
