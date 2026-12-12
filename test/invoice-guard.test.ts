import { describe, expect, it } from "vitest";
import { checkInvoice, type RecipientRecord } from "../src/features/invoice-guard/check";

const onFile: RecipientRecord[] = [
  {
    id: "ben_nordlicht",
    name: "Nordlicht Studio GmbH",
    currency: "EUR",
    country: "DE",
    methods: ["LOCAL"],
    bank_name: "Commerzbank",
    iban: "DE89370400440532013000",
    account_number: "",
  },
  {
    id: "ben_acme",
    name: "Acme Supplies Inc.",
    currency: "USD",
    country: "US",
    methods: ["LOCAL"],
    bank_name: "Chase",
    iban: "",
    account_number: "000123456789",
  },
];

const lookalikes: RecipientRecord[] = [
  ...onFile,
  {
    id: "ben_acme_holdings",
    name: "Acme Holdings",
    currency: "USD",
    country: "US",
    methods: ["LOCAL"],
    bank_name: "Citi",
    iban: "",
    account_number: "000555",
  },
];

describe("checkInvoice", () => {
  it("does_not_pick_a_recipient_whose_name_only_partly_matches", () => {
    expect(checkInvoice({ supplier_name: "Acme", account_number: "000123456789" }, lookalikes).status).toBe(
      "no_recipient",
    );
    expect(
      checkInvoice({ supplier_name: "Nordlicht Studio Berlin", iban: "DE89370400440532013000" }, onFile)
        .status,
    ).toBe("no_recipient");
  });

  it("flags_a_mismatch_when_any_identifier_on_the_invoice_differs", () => {
    const result = checkInvoice(
      { supplier_name: "Acme Supplies Inc", account_number: "000123456789", iban: "GB33BUKB20201555555555" },
      onFile,
    );
    expect(result.status).toBe("mismatch");
  });

  it("never_calls_an_iban_a_match_when_only_its_tail_equals_the_account_on_file", () => {
    const result = checkInvoice(
      { supplier_name: "Acme Supplies", iban: "GB33BUKB20201000123456789" },
      onFile,
    );
    expect(result.status).toBe("unverifiable");
  });

  it("matches_the_supplier_by_name_ignoring_case_and_legal_suffixes", () => {
    const result = checkInvoice({ supplier_name: "NORDLICHT STUDIO" }, onFile);
    expect(result.recipient?.id).toBe("ben_nordlicht");
  });

  it("reports_a_match_when_the_invoice_iban_equals_the_one_on_file_despite_spacing", () => {
    const result = checkInvoice(
      { supplier_name: "Nordlicht Studio GmbH", iban: "de89 3704 0044 0532 0130 00" },
      onFile,
    );
    expect(result.status).toBe("match");
  });

  it("flags_a_mismatch_when_the_invoice_lists_a_different_iban", () => {
    const result = checkInvoice(
      { supplier_name: "Nordlicht Studio GmbH", iban: "DE44500105175407324931" },
      onFile,
    );
    expect(result.status).toBe("mismatch");
    expect(result.on_file_last4).toBe("3000");
    expect(result.invoice_last4).toBe("4931");
  });

  it("compares_plain_account_numbers_when_there_is_no_iban", () => {
    expect(
      checkInvoice({ supplier_name: "Acme Supplies", account_number: "000123456789" }, onFile).status,
    ).toBe("match");
    expect(
      checkInvoice({ supplier_name: "Acme Supplies", account_number: "000999888777" }, onFile).status,
    ).toBe("mismatch");
  });

  it("says_the_invoice_has_no_bank_details_when_none_were_read", () => {
    expect(checkInvoice({ supplier_name: "Acme Supplies" }, onFile).status).toBe("not_on_invoice");
  });

  it("reports_no_recipient_for_an_unknown_supplier", () => {
    const result = checkInvoice(
      { supplier_name: "Totally New Vendor Ltd", iban: "GB33BUKB20201555555555" },
      onFile,
    );
    expect(result.status).toBe("no_recipient");
    expect(result.recipient).toBeUndefined();
  });

  it("never_returns_full_account_identifiers", () => {
    const result = checkInvoice(
      { supplier_name: "Nordlicht Studio GmbH", iban: "DE44500105175407324931" },
      onFile,
    );
    const json = JSON.stringify(result);
    expect(json).not.toContain("DE89370400440532013000");
    expect(json).not.toContain("DE44500105175407324931");
  });
});
