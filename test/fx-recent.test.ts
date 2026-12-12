import { describe, expect, it } from "vitest";
import { businessName } from "../src/features/balances/server";
import { toRecentConversion } from "../src/features/fx/recent";

describe("recent conversions", () => {
  it("maps_a_conversion_row", () => {
    expect(
      toRecentConversion({
        conversion_id: "c1",
        short_reference_id: "C1",
        status: "SETTLED",
        sell_amount: 1000,
        sell_currency: "USD",
        buy_amount: 920.2,
        buy_currency: "EUR",
        created_at: "2026-12-12T09:54:38+0000",
      }),
    ).toMatchObject({ status: "SETTLED", buy_amount: 920.2, created_at: "2026-12-12T09:54:38+0000" });
  });
});

describe("account business name", () => {
  it("reads_the_english_business_name", () => {
    expect(
      businessName({
        account_details: {
          business_details: { business_name: "Sandbox Business", business_name_english: "Sandbox Business" },
        },
      }),
    ).toBe("Sandbox Business");
  });

  it("is_blank_when_the_account_has_none", () => {
    expect(businessName({})).toBe("");
  });
});
