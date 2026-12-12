import { describe, expect, it } from "vitest";
import {
  challengeBody,
  dueIn,
  isFinalDispute,
  refundable,
  toDispute,
  toPayment,
} from "../src/features/payments/map";

const payment = toPayment({
  id: "int_1",
  amount: 12,
  currency: "USD",
  status: "SUCCEEDED",
  captured_amount: 12,
  merchant_order_id: "Invoice 2050",
  customer: { name: "Test Payer", email: "payer@example.com" },
});

describe("payments", () => {
  it("payment_shows_customer_name_before_email", () => {
    expect(payment.customer).toBe("Test Payer");
    expect(toPayment({ customer: { email: "a@b.co" } }).customer).toBe("a@b.co");
  });

  it("refundable_is_captured_minus_refunds_that_did_not_fail", () => {
    const refund = (amount: number, status: string) => ({
      id: "r",
      amount,
      currency: "USD",
      status,
      reason: "",
      created_at: "",
    });
    expect(refundable(payment, [refund(1, "RECEIVED"), refund(5, "FAILED")])).toBe(11);
    expect(refundable(payment, [refund(12, "SETTLED")])).toBe(0);
  });

  it("dispute_maps_reason_description_and_knows_final_states", () => {
    const d = toDispute({
      id: "dst_1",
      status: "WON",
      amount: 12,
      reason: { description: "Not received", type: "X" },
    });
    expect(d.reason).toBe("Not received");
    expect(isFinalDispute(d.status)).toBe(true);
    expect(isFinalDispute("REQUIRES_RESPONSE")).toBe(false);
  });

  it("due_date_uses_the_plus_0000_form_airwallex_accepts", () => {
    expect(dueIn(14, new Date("2026-12-12T10:00:00Z"))).toBe("2026-12-26T10:00:00+0000");
  });

  it("challenge_body_carries_the_note_and_attaches_files_only_when_given", () => {
    const input = {
      request_id: "r",
      note: "Delivered on 3 Dec",
      reason: "PRODUCT_RECEIVED",
      product_type: "OTHERS",
    };
    expect(challengeBody(input)).not.toHaveProperty("supporting_documents");
    const withFile = challengeBody(input, ["file_1"]) as {
      supporting_documents: { documents: { file_ids: string[] }[] };
    };
    expect(withFile.supporting_documents.documents[0]?.file_ids).toEqual(["file_1"]);
  });
});

describe("payment descriptions", () => {
  it("invoice_and_subscription_order_ids_read_as_plain_words", () => {
    expect(toPayment({ merchant_order_id: "[Inv] inv_abc123" }).description).toBe("Invoice payment");
    expect(toPayment({ merchant_order_id: "[Sub] inv_abc123" }).description).toBe("Subscription payment");
    expect(toPayment({ merchant_order_id: "Invoice 2050" }).description).toBe("Invoice 2050");
  });
});
