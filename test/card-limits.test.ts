import { describe, expect, it } from "vitest";
import { buildLimits, toCardLimits, usedShare } from "../src/features/virtual-card/limits";
import { RefundInput, UpdateLimitsInput } from "../src/features/virtual-card/schema";
import { toCardholderLine, toCardTransaction } from "../src/features/virtual-card/server";
import { txnState } from "../src/features/virtual-card/txn";

describe("card limits", () => {
  it("maps_remaining_and_total_per_interval", () => {
    const limits = toCardLimits({
      currency: "USD",
      limits: [{ interval: "MONTHLY", amount: 2000, remaining: 1745 }],
    });
    expect(limits.limits[0]).toEqual({ interval: "MONTHLY", amount: 2000, remaining: 1745 });
  });

  it("used_share_is_clamped_between_zero_and_one", () => {
    expect(usedShare({ interval: "DAILY", amount: 100, remaining: 25 })).toBe(0.75);
    expect(usedShare({ interval: "DAILY", amount: 100, remaining: -50 })).toBe(1);
    expect(usedShare({ interval: "DAILY", amount: 0, remaining: 0 })).toBe(0);
  });

  it("blank_form_fields_mean_no_limit", () => {
    expect(buildLimits({ PER_TRANSACTION: "500", DAILY: "", MONTHLY: " 2000 " })).toEqual([
      { interval: "PER_TRANSACTION", amount: 500 },
      { interval: "MONTHLY", amount: 2000 },
    ]);
  });

  it("update_needs_at_least_one_limit_and_caps_the_per_purchase_limit", () => {
    const card_id = "f20ed7ef-6451-47ee-9da3-c486277679e8";
    expect(UpdateLimitsInput.safeParse({ card_id, currency: "USD", limits: [] }).success).toBe(false);
    expect(
      UpdateLimitsInput.safeParse({
        card_id,
        currency: "USD",
        limits: [{ interval: "PER_TRANSACTION", amount: 5000 }],
      }).success,
    ).toBe(false);
    expect(
      UpdateLimitsInput.safeParse({
        card_id,
        currency: "USD",
        limits: [{ interval: "MONTHLY", amount: 5000 }],
      }).success,
    ).toBe(true);
  });
});

describe("card purchases", () => {
  it("a_pending_authorization_can_be_captured_and_a_cleared_one_refunded", () => {
    expect(txnState("AUTHORIZATION", "PENDING")).toBe("pending");
    expect(txnState("CLEARING", "APPROVED")).toBe("captured");
    expect(txnState("REFUND", "APPROVED")).toBe("refund");
    expect(txnState("AUTHORIZATION", "REVERSED")).toBe("reversed");
    expect(txnState("CLEARING", "FAILED")).toBe("declined");
  });

  it("transaction_mapping_carries_the_state", () => {
    const t = toCardTransaction({
      transaction_id: "t1",
      transaction_type: "AUTHORIZATION",
      status: "PENDING",
      billing_amount: -1,
      billing_currency: "USD",
      merchant: { name: "Notion____" },
    });
    expect(t).toMatchObject({ state: "pending", amount: 1, merchant: "Notion" });
  });

  it("refund_needs_a_transaction_id", () => {
    expect(
      RefundInput.safeParse({ card_id: "f20ed7ef-6451-47ee-9da3-c486277679e8", amount: 1, currency: "USD" })
        .success,
    ).toBe(false);
  });

  it("cardholder_line_prefers_the_name_on_card", () => {
    expect(
      toCardholderLine({
        status: "PENDING",
        individual: { name: { first_name: "A", last_name: "B", name_on_card: "Treasury Demo" } },
      }),
    ).toEqual({ name: "Treasury Demo", status: "PENDING" });
  });
});
