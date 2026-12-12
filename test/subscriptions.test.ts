import { describe, expect, it } from "vitest";
import {
  couponDuration,
  discountLabel,
  durationLabel,
  intervalLabel,
} from "../src/features/subscriptions/logic";
import { toCoupon, toProducts, toSubscription, toSubscriptionItem } from "../src/features/subscriptions/map";
import { CreateCouponInput, StartSubscriptionInput } from "../src/features/subscriptions/schema";

const request_id = "0b8f7a4e-3c1d-4f6a-9d2e-1a2b3c4d5e6f";

describe("labels", () => {
  it("interval_reads_as_plain_words", () => {
    expect(intervalLabel(1, "MONTH")).toBe("month");
    expect(intervalLabel(2, "WEEK")).toBe("2 weeks");
    expect(intervalLabel(0, "")).toBe("");
  });

  it("discount_label_shows_percent_or_amount", () => {
    expect(discountLabel("PERCENTAGE", 10, 0, "")).toBe("10% off");
    expect(discountLabel("FLAT", 0, 5, "USD")).toBe("5.00 USD off");
  });

  it("duration_label_names_each_duration_type", () => {
    expect(durationLabel("ONCE", 0, "")).toBe("First charge only");
    expect(durationLabel("CUSTOM", 3, "MONTH")).toBe("3 months");
  });

  it("custom_duration_is_sent_only_for_the_custom_type", () => {
    expect(couponDuration("CUSTOM", 3)).toEqual({ period: 3, period_unit: "MONTH" });
    expect(couponDuration("ONCE", 3)).toBeUndefined();
  });
});

describe("mapping", () => {
  it("groups_prices_under_their_product_and_marks_recurring", () => {
    const [product] = toProducts(
      { items: [{ id: "prd_1", name: "Pro" }] },
      {
        items: [
          {
            id: "pri_1",
            product_id: "prd_1",
            unit_amount: 29,
            currency: "USD",
            recurring: { period: 1, period_unit: "MONTH" },
          },
          { id: "pri_2", product_id: "prd_other" },
        ],
      },
    );
    expect(product?.prices).toHaveLength(1);
    expect(product?.prices[0]).toMatchObject({ recurring: true, interval: "month", amount: 29 });
  });

  it("maps_a_coupon_without_raw_fields", () => {
    const coupon = toCoupon({
      id: "coup_1",
      name: "Ten",
      discount_model: "PERCENTAGE",
      percentage_off: 10,
      duration_type: "ONCE",
      extra: "x",
    });
    expect(coupon).toMatchObject({ discount: "10% off", duration: "First charge only" });
    expect(JSON.stringify(coupon)).not.toContain("extra");
  });

  it("names_the_subscription_customer_from_the_customer_list", () => {
    const sub = toSubscription({ id: "sub_1", billing_customer_id: "bcus_1", status: "ACTIVE" }, [
      { id: "bcus_1", name: "Maya", email: "" },
    ]);
    expect(sub.customer_name).toBe("Maya");
  });

  it("maps_a_subscription_item_with_its_product_name", () => {
    const item = toSubscriptionItem({
      id: "sit_1",
      quantity: 2,
      price: { unit_amount: 9, currency: "USD", product: { name: "Pro" } },
    });
    expect(item).toMatchObject({ name: "Pro", quantity: 2, amount: 9 });
  });
});

describe("inputs", () => {
  it("a_percentage_coupon_needs_a_percentage", () => {
    const base = { request_id, name: "Ten", discount_model: "PERCENTAGE", duration_type: "ONCE" };
    expect(CreateCouponInput.safeParse(base).success).toBe(false);
    expect(CreateCouponInput.safeParse({ ...base, percentage_off: 10 }).success).toBe(true);
  });

  it("a_fixed_coupon_needs_amount_and_currency", () => {
    const base = { request_id, name: "Five", discount_model: "FLAT", duration_type: "ONCE", amount_off: 5 };
    expect(CreateCouponInput.safeParse(base).success).toBe(false);
    expect(CreateCouponInput.safeParse({ ...base, currency: "USD" }).success).toBe(true);
  });

  it("a_subscription_checkout_rejects_ids_of_the_wrong_kind", () => {
    const ok = { request_id, price_id: "pri_abc123def", customer_id: "bcus_abc123def" };
    expect(StartSubscriptionInput.safeParse(ok).success).toBe(true);
    expect(StartSubscriptionInput.safeParse({ ...ok, price_id: "prd_abc123def" }).success).toBe(false);
  });
});
