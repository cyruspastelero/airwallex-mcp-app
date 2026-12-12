import { describe, expect, it } from "vitest";
import { ConversionInput, QuoteInput } from "../src/features/fx/schema";
import { PaymentLinkInput } from "../src/features/payment-link/schema";
import { TransferInput } from "../src/features/payout/schema";

const requestId = "3f1c2b8e-8d1a-4b7e-9a51-6f3c1e2d4a5b";

describe("input validation", () => {
  it("rejects_currencies_that_are_not_three_letter_codes", () => {
    expect(
      QuoteInput.safeParse({ sell_currency: "usd", buy_currency: "EUR", sell_amount: 10 }).success,
    ).toBe(false);
    expect(
      QuoteInput.safeParse({ sell_currency: "USDT", buy_currency: "EUR", sell_amount: 10 }).success,
    ).toBe(false);
  });

  it("rejects_zero_negative_and_sub_cent_amounts", () => {
    for (const amount of [0, -5, 1.234]) {
      expect(
        PaymentLinkInput.safeParse({ title: "x", amount, currency: "USD", reusable: false })
          .success,
      ).toBe(false);
    }
  });

  it("accepts_ordinary_two_decimal_amounts_despite_float_rounding", () => {
    for (const amount of [1.1, 19.99, 0.29, 1234.57]) {
      expect(
        PaymentLinkInput.safeParse({ title: "x", amount, currency: "USD", reusable: false })
          .success,
      ).toBe(true);
    }
  });

  it("rejects_a_quote_with_the_same_currency_on_both_sides", () => {
    expect(
      QuoteInput.safeParse({ sell_currency: "USD", buy_currency: "USD", sell_amount: 10 }).success,
    ).toBe(false);
  });

  it("caps_a_single_transfer_at_ten_thousand", () => {
    const base = {
      beneficiary_id: "ben_1",
      transfer_currency: "USD",
      source_currency: "USD",
      transfer_method: "LOCAL",
      reference: "INV-1",
      reason: "business_expenses",
      request_id: requestId,
    };
    expect(TransferInput.safeParse({ ...base, transfer_amount: 10_000 }).success).toBe(true);
    expect(TransferInput.safeParse({ ...base, transfer_amount: 10_000.01 }).success).toBe(false);
  });

  it("requires_a_uuid_request_id_on_every_write", () => {
    expect(
      ConversionInput.safeParse({
        quote_id: "q",
        sell_currency: "USD",
        buy_currency: "EUR",
        sell_amount: 10,
        request_id: "not-a-uuid",
      }).success,
    ).toBe(false);
  });
});
