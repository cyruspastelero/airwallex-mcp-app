import type { AirwallexClient } from "../../server/airwallex";
import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { items, num, str } from "../../server/read";
import { CashFlowInput } from "./schema";
import {
  CASH_FLOW_RANGES,
  CASH_FLOW_VIEW,
  type CashFlowPayload,
  type CashFlowRange,
  type LedgerEntryDto,
} from "./types";

const DAY_MS = 86_400_000;

/** Card network descriptions arrive padded with underscores and empty fields: "Figma____, ____,". */
export const tidy = (text: string): string =>
  text
    .replace(/_+/g, " ")
    .replace(/(\s*,\s*)+$/, "")
    .replace(/\s+,/g, ",")
    .replace(/\s+/g, " ")
    .trim();
/** The balance history API takes at most 7 days per call. */
const WINDOW_DAYS = 7;

async function loadEntries(airwallex: AirwallexClient, currency: string, range: CashFlowRange, until: Date) {
  const days = CASH_FLOW_RANGES[range];
  const entries: LedgerEntryDto[] = [];
  for (let offset = 0; offset < days; offset += WINDOW_DAYS) {
    const to = new Date(until.getTime() - offset * DAY_MS);
    const from = new Date(to.getTime() - Math.min(WINDOW_DAYS, days - offset) * DAY_MS);
    const query = new URLSearchParams({
      currency,
      from_post_at: from.toISOString(),
      to_post_at: to.toISOString(),
      page_size: "1000",
    });
    for (const e of items(await airwallex.get(`/api/v1/balances/history?${query}`))) {
      entries.push({
        at: str(e.posted_at),
        amount: num(e.amount),
        description: tidy(str(e.description)),
        type: str(e.transaction_type) || str(e.source_type),
      });
    }
  }
  return entries;
}

async function payload(
  airwallex: AirwallexClient,
  currency: string,
  range: CashFlowRange,
): Promise<CashFlowPayload> {
  const until = new Date();
  return {
    view: CASH_FLOW_VIEW,
    currency,
    range,
    until: until.toISOString(),
    entries: await loadEntries(airwallex, currency, range, until),
  };
}

export const cashFlow: Feature = {
  name: "cash-flow",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_cash_flow",
      title: "Show cash flow",
      operation: "Loading cash flow",
      description:
        "Chart money in and out of one Airwallex sandbox balance over 24 hours (hourly), 7 days or 28 days (daily). The user can click a bar to see its entries and ask you about it.",
      input: CashFlowInput,
      async run({ currency, range }) {
        const data = await payload(airwallex, currency, range);
        const moneyIn = data.entries.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0);
        const moneyOut = data.entries.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0);
        return widgetOnlyResult(
          `Charted ${data.entries.length} ${currency} entries over ${range}: ${moneyIn.toFixed(2)} in, ${moneyOut.toFixed(2)} out. The chart already shows these totals: reply in one short sentence and do not repeat the numbers or draw a table.`,
          { ...data },
        );
      },
    });

    actionTool(server, {
      name: "load_cash_flow",
      operation: "Loading cash flow",
      description: "Reload the chart for another currency or range.",
      input: CashFlowInput,
      run: async ({ currency, range }) =>
        result("Cash flow loaded.", { ...(await payload(airwallex, currency, range)) }),
    });
  },
};
