import { num, obj, str } from "../../server/read";
import { type CardLimitsDto, LIMIT_INTERVALS, type LimitDto, type LimitInterval } from "./types";

export function toCardLimits(raw: unknown): CardLimitsDto {
  const c = obj(raw);
  const list = Array.isArray(c.limits) ? c.limits : [];
  const limits: LimitDto[] = list.map(obj).map((l) => ({
    interval: str(l.interval),
    amount: num(l.amount),
    remaining: num(l.remaining),
  }));
  return { currency: str(c.currency) || "USD", limits };
}

/** Share of a limit already used, 0 to 1. A negative or oversized remainder is clamped. */
export function usedShare(limit: LimitDto): number {
  if (!(limit.amount > 0)) return 0;
  return Math.min(1, Math.max(0, (limit.amount - limit.remaining) / limit.amount));
}

const NAMES: Record<string, string> = {
  PER_TRANSACTION: "Per purchase",
  DAILY: "Per day",
  WEEKLY: "Per week",
  MONTHLY: "Per month",
  YEARLY: "Per year",
  ALL_TIME: "In total",
};
export const intervalLabel = (interval: string): string => NAMES[interval] ?? interval;

/** Form values to API limits: blank fields mean "no limit" and are left out. */
export function buildLimits(
  values: Partial<Record<LimitInterval, string>>,
): { interval: LimitInterval; amount: number }[] {
  return LIMIT_INTERVALS.flatMap((interval) => {
    const raw = (values[interval] ?? "").trim();
    return raw === "" ? [] : [{ interval, amount: Number(raw) }];
  });
}
