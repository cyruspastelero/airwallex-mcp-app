import { describe, expect, it } from "vitest";
import { bucketize, totals } from "../src/features/cash-flow/buckets";
import { tidy } from "../src/features/cash-flow/server";
import type { LedgerEntryDto } from "../src/features/cash-flow/types";

const entry = (at: Date, amount: number): LedgerEntryDto => ({
  at: at.toISOString(),
  amount,
  description: "",
  type: "PAYOUT",
});

describe("bucketize", () => {
  const until = new Date(2026, 11, 12, 16, 30);

  it("makes_24_hourly_bars_for_the_24h_range", () => {
    const bars = bucketize([], "24h", until);
    expect(bars).toHaveLength(24);
    expect(new Date(bars.at(-1)?.start ?? 0).getHours()).toBe(16);
  });

  it("makes_one_bar_per_day_for_day_ranges", () => {
    expect(bucketize([], "7d", until)).toHaveLength(7);
    expect(bucketize([], "28d", until)).toHaveLength(28);
  });

  it("splits_money_in_and_money_out_into_the_right_bar", () => {
    const bars = bucketize(
      [
        entry(new Date(2026, 11, 12, 16, 5), -25),
        entry(new Date(2026, 11, 12, 16, 50), 100),
        entry(new Date(2026, 11, 12, 9, 0), -10),
      ],
      "24h",
      until,
    );
    const last = bars.at(-1);
    expect(last?.moneyIn).toBe(100);
    expect(last?.moneyOut).toBe(25);
    expect(bars.find((b) => new Date(b.start).getHours() === 9)?.moneyOut).toBe(10);
  });

  it("ignores_entries_outside_the_range_and_bad_dates", () => {
    const bars = bucketize(
      [entry(new Date(2026, 10, 1), -5), { at: "not a date", amount: 3, description: "", type: "" }],
      "7d",
      until,
    );
    expect(totals(bars)).toEqual({ moneyIn: 0, moneyOut: 0 });
  });
});

describe("tidy", () => {
  it("strips_card_network_padding_from_descriptions", () => {
    expect(tidy("Figma____________________, ____________,")).toBe("Figma");
    expect(tidy("Pay USD 1.00 to  (US USD LOCAL)")).toBe("Pay USD 1.00 to (US USD LOCAL)");
  });
});
