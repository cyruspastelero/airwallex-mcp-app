import { describe, expect, it } from "vitest";
import { newestFirst, section, toBill, toCardExpense, toVendor } from "../src/features/spend/map";

describe("spend mapping", () => {
  it("bill_shows_the_vendor_name_and_numeric_amount", () => {
    const bill = toBill(
      {
        id: "b1",
        vendor_id: "v1",
        billing_amount: "551.0",
        billing_currency: "USD",
        status: "AWAITING_PAYMENT",
        due_date: "2026-03-01",
        line_items: [{ description: "Desk", quantity: "5", total_amount: "500.0" }],
      },
      new Map([["v1", "Acme"]]),
    );
    expect(bill).toMatchObject({ vendor: "Acme", amount: 551, due_date: "2026-03-01" });
    expect(bill.lines).toEqual([{ description: "Desk", quantity: "5", total: 500 }]);
  });

  it("bill_without_a_known_vendor_has_a_blank_vendor", () => {
    expect(toBill({ vendor_id: "nope" }, new Map()).vendor).toBe("");
  });

  it("vendor_falls_back_to_business_name", () => {
    expect(toVendor({ business_name: "Acme Pty" }).name).toBe("Acme Pty");
  });

  it("card_expense_uses_the_card_nickname", () => {
    const e = toCardExpense(
      { id: "e1", card_id: "c1", merchant: "Notion", billing_amount: "12.5", billing_currency: "USD" },
      new Map([["c1", "Team card"]]),
    );
    expect(e).toMatchObject({ card: "Team card", amount: 12.5, merchant: "Notion" });
  });

  it("newest_first_puts_undated_rows_last", () => {
    const rows = [{ d: "" }, { d: "2026-01-01" }, { d: "2026-02-01" }];
    expect(newestFirst(rows, (r) => r.d).map((r) => r.d)).toEqual(["2026-02-01", "2026-01-01", ""]);
  });

  it("one_failing_tab_does_not_hide_the_others", async () => {
    const bad = await section(
      async () => Promise.reject(new Error("401 Admin permissions required")),
      "card expenses",
    );
    expect(bad.items).toEqual([]);
    expect(bad.error).toContain("Couldn't load card expenses");
    expect((await section(async () => [1], "bills")).error).toBe("");
  });
});
