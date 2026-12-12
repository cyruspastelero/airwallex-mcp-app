/** Group ledger entries into chart bars: hourly for 24 hours, daily otherwise. Pure, no DOM. */
import { CASH_FLOW_RANGES, type CashFlowRange, type LedgerEntryDto } from "./types";

export interface Bucket {
  start: number;
  label: string;
  moneyIn: number;
  moneyOut: number;
  entries: LedgerEntryDto[];
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function bucketize(entries: LedgerEntryDto[], range: CashFlowRange, until: Date): Bucket[] {
  const hourly = range === "24h";
  const step = hourly ? HOUR : DAY;
  const count = hourly ? 24 : CASH_FLOW_RANGES[range];
  // Align the last bucket to the hour or the local day that contains `until`.
  const end = new Date(until);
  if (hourly) end.setMinutes(0, 0, 0);
  else end.setHours(0, 0, 0, 0);
  const first = end.getTime() - (count - 1) * step;

  const label = (t: number): string =>
    hourly
      ? new Date(t).toLocaleTimeString(undefined, { hour: "numeric" })
      : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const buckets: Bucket[] = Array.from({ length: count }, (_, i) => ({
    start: first + i * step,
    label: label(first + i * step),
    moneyIn: 0,
    moneyOut: 0,
    entries: [],
  }));

  for (const e of entries) {
    const t = Date.parse(e.at);
    if (Number.isNaN(t)) continue;
    const i = Math.floor((t - first) / step);
    const b = buckets[i];
    if (!b) continue;
    if (e.amount >= 0) b.moneyIn += e.amount;
    else b.moneyOut += -e.amount;
    b.entries.push(e);
  }
  return buckets;
}

export function totals(buckets: Bucket[]): { moneyIn: number; moneyOut: number } {
  return buckets.reduce(
    (sum, b) => ({ moneyIn: sum.moneyIn + b.moneyIn, moneyOut: sum.moneyOut + b.moneyOut }),
    { moneyIn: 0, moneyOut: 0 },
  );
}
