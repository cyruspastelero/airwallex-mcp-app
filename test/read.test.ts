import { describe, expect, it } from "vitest";
import { toBalances } from "../src/features/balances/server";
import { toTransfer } from "../src/features/payout/server";

describe("reading Airwallex responses", () => {
  it("sorts_balances_largest_first_and_drops_rows_without_a_currency", () => {
    const balances = toBalances([
      { currency: "EUR", available_amount: 5, pending_amount: 0, total_amount: 5 },
      { currency: "", total_amount: 99 },
      { currency: "USD", available_amount: "10.5", pending_amount: 1, total_amount: 11.5 },
    ]);
    expect(balances.map((b) => b.currency)).toEqual(["USD", "EUR"]);
    expect(balances[0]?.available).toBe(10.5);
  });

  it("returns_empty_values_instead_of_crashing_on_an_unexpected_body", () => {
    expect(toBalances({ unexpected: true })).toEqual([]);
    expect(toTransfer(null).status).toBe("");
  });

  it("falls_back_to_the_newer_transfer_amount_fields", () => {
    const transfer = toTransfer({
      amount_beneficiary_receives: 25,
      amount_payer_pays: 25.4,
      status: "SCHEDULED",
    });
    expect(transfer.transfer_amount).toBe(25);
    expect(transfer.source_amount).toBe(25.4);
  });
});
