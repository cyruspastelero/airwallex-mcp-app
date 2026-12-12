import { describe, expect, it } from "vitest";
import { checkRows } from "../src/features/bulk-payouts/check";
import type { RecipientRecord } from "../src/features/invoice-guard/check";

const recipient = (name: string, currency: string, methods = ["LOCAL"]): RecipientRecord => ({
  id: `id-${name}`,
  name,
  currency,
  country: "DE",
  methods,
  bank_name: "",
  iban: "",
  account_number: "",
});

const saved = [
  recipient("Nordlicht Studio GmbH", "EUR"),
  recipient("Acme Ltd", "USD"),
  recipient("Acme Ltd", "USD"),
];

describe("checkRows", () => {
  it("marks_a_row_ready_when_one_saved_recipient_matches_by_name_and_currency", () => {
    const [row] = checkRows([{ recipient: "Nordlicht Studio", amount: 100, currency: "EUR" }], saved);
    expect(row?.problem).toBe("");
    expect(row?.recipient_id).toBe("id-Nordlicht Studio GmbH");
    expect(row?.method).toBe("LOCAL");
  });

  it("flags_unknown_and_ambiguous_names_instead_of_guessing", () => {
    const rows = checkRows(
      [
        { recipient: "Nobody Inc", amount: 5, currency: "USD" },
        { recipient: "Acme Ltd", amount: 5, currency: "USD" },
      ],
      saved,
    );
    expect(rows.every((r) => r.problem.startsWith("No single saved recipient"))).toBe(true);
    expect(rows.every((r) => r.recipient_id === "")).toBe(true);
  });

  it("flags_a_currency_the_recipient_is_not_paid_in", () => {
    const [row] = checkRows([{ recipient: "Nordlicht Studio GmbH", amount: 100, currency: "USD" }], saved);
    expect(row?.problem).toContain("paid in EUR");
  });

  it("flags_amounts_over_the_per_transfer_limit", () => {
    const [row] = checkRows([{ recipient: "Nordlicht Studio GmbH", amount: 50_000, currency: "EUR" }], saved);
    expect(row?.problem).toContain("limit");
  });
});
