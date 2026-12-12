import { describe, expect, it } from "vitest";
import {
  daysUntil,
  invoiceTotal,
  lineAmount,
  lineProblem,
  matchCustomer,
} from "../src/features/invoice-builder/logic";
import { toInvoice, toInvoiceSummary } from "../src/features/invoice-builder/map";
import { CreateDraftInput, InvoiceId } from "../src/features/invoice-builder/schema";

const customers = [
  { id: "bcus_aaaaaa", name: "Maya Chen", email: "maya@example.com" },
  { id: "bcus_bbbbbb", name: "Maya Santos", email: "santos@example.com" },
  { id: "bcus_cccccc", name: "Demo User", email: "demo@example.com" },
];

describe("invoice totals", () => {
  it("invoice_total_adds_line_amounts", () => {
    expect(
      invoiceTotal([
        { quantity: 2, unit_amount: 12.5 },
        { quantity: 3, unit_amount: 0.1 },
      ]),
    ).toBe(25.3);
  });

  it("line_amount_avoids_floating_point_noise", () => {
    expect(lineAmount({ quantity: 3, unit_amount: 1.1 })).toBe(3.3);
  });
});

describe("matchCustomer", () => {
  it("matches_an_exact_email_ignoring_case", () => {
    expect(matchCustomer(customers, "DEMO@example.com")?.id).toBe("bcus_cccccc");
  });

  it("does_not_guess_when_a_partial_name_fits_two_customers", () => {
    expect(matchCustomer(customers, "maya")).toBeNull();
  });

  it("matches_a_unique_partial_name", () => {
    expect(matchCustomer(customers, "chen")?.id).toBe("bcus_aaaaaa");
  });

  it("returns_null_when_nothing_was_said", () => {
    expect(matchCustomer(customers, undefined)).toBeNull();
  });
});

describe("daysUntil", () => {
  const now = new Date("2026-12-12T10:00:00Z");
  it("counts_whole_days_to_the_due_date", () => {
    expect(daysUntil("2026-12-26", now)).toBe(14);
  });

  it("never_goes_negative_for_a_past_date", () => {
    expect(daysUntil("2026-12-01", now)).toBe(0);
  });
});

describe("lineProblem", () => {
  it("accepts_a_complete_line", () => {
    expect(lineProblem({ description: "Design", quantity: 2, unit_amount: 12.5 })).toBe("");
  });

  it("rejects_fractional_quantity_and_three_decimals", () => {
    expect(lineProblem({ description: "x", quantity: 1.5, unit_amount: 1 })).toMatch(/whole/);
    expect(lineProblem({ description: "x", quantity: 1, unit_amount: 1.001 })).toMatch(/2 decimal/);
  });
});

describe("mapping", () => {
  it("maps_an_invoice_without_passing_raw_fields_through", () => {
    const invoice = toInvoice(
      {
        id: "inv_1",
        number: "INV-1",
        status: "FINALIZED",
        total_amount: 25,
        billing_customer: { name: "A", email: "a@x.io" },
        secret: "no",
      },
      {
        items: [
          { id: "iit_1", quantity: 2, amount: 25, price: { unit_amount: 12.5, product: { name: "Design" } } },
        ],
      },
      { items: [{ id: "btxn_1", type: "PAYMENT", status: "SUCCEEDED", amount: 25, currency: "USD" }] },
    );
    expect(invoice.lines[0]).toMatchObject({
      description: "Design",
      quantity: 2,
      unit_amount: 12.5,
      amount: 25,
    });
    expect(invoice.transactions).toHaveLength(1);
    expect(JSON.stringify(invoice)).not.toContain("secret");
  });

  it("maps_an_invoice_summary_with_the_customer_name", () => {
    expect(
      toInvoiceSummary({ id: "inv_1", billing_customer: { name: "Maya" }, total_amount: 5 }).customer_name,
    ).toBe("Maya");
  });
});

describe("invoice inputs", () => {
  const base = {
    request_id: "0b8f7a4e-3c1d-4f6a-9d2e-1a2b3c4d5e6f",
    customer_id: "bcus_abc123def",
    currency: "USD",
    due_in_days: 14,
    lines: [{ description: "Work", quantity: 1, unit_amount: 10 }],
  };

  it("accepts_a_valid_draft", () => {
    expect(CreateDraftInput.safeParse(base).success).toBe(true);
  });

  it("rejects_a_draft_without_lines", () => {
    expect(CreateDraftInput.safeParse({ ...base, lines: [] }).success).toBe(false);
  });

  it("rejects_ids_that_are_not_invoice_ids", () => {
    expect(InvoiceId.safeParse("../../x").success).toBe(false);
  });
});
