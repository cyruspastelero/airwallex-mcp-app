import { describe, expect, it } from "vitest";
import { toDeposit, toGlobalAccount, toLinkedAccount } from "../src/features/receive-money/map";
import { detailRows, routingFor } from "../src/features/receive-money/rows";
import { DirectDebitInput, SimulateDepositInput } from "../src/features/receive-money/schema";

const rawAccount = {
  id: "1f6c7385-1365-4e64-85bb-a93b80ca903f",
  account_name: "Sandbox Business",
  account_number: "-",
  country_code: "SG",
  status: "PROCESSING",
  swift_code: "DBSSSGSG",
  institution: {
    name: "DBS Bank Ltd",
    address: "12 Marina Boulevard",
    city: "Singapore",
    zip_code: "018982",
  },
  supported_features: [
    {
      type: "DEPOSIT",
      currency: "SGD",
      transfer_method: "SWIFT",
      routing_codes: [
        { type: "bank_code", value: "7171" },
        { type: "swift", value: "DBSSSGSG" },
      ],
    },
    {
      type: "DEPOSIT",
      currency: "SGD",
      transfer_method: "LOCAL",
      local_clearing_system: "FAST",
      routing_codes: [
        { type: "bank_code", value: "7171" },
        { type: "branch_code", value: "072" },
      ],
    },
    {
      type: "DEPOSIT",
      currency: "EUR",
      transfer_method: "SWIFT",
      routing_codes: [{ type: "bank_code", value: "7171" }],
    },
  ],
};

describe("global account mapping", () => {
  const account = toGlobalAccount(rawAccount);

  it("treats_a_dash_account_number_as_not_issued_yet", () => {
    expect(account.account_number).toBe("");
  });

  it("lists_each_receivable_currency_once", () => {
    expect(account.currencies).toEqual(["SGD", "EUR"]);
  });

  it("prefers_local_rails_over_swift_for_a_currency", () => {
    expect(routingFor(account, "SGD")?.method).toBe("LOCAL");
    expect(routingFor(account, "EUR")?.method).toBe("SWIFT");
  });

  it("detail_rows_skip_empty_values_and_show_swift_once", () => {
    const rows = detailRows(account, "SGD");
    const labels = rows.map((r) => r.label);
    expect(labels).not.toContain("Account number");
    expect(labels.filter((l) => l === "SWIFT code")).toHaveLength(1);
    expect(rows.find((r) => r.label === "Branch code")?.value).toBe("072");
    expect(rows.find((r) => r.label === "Method")?.value).toBe("Local transfer (FAST)");
  });
});

describe("linked account mapping", () => {
  it("reads_bank_details_from_the_regional_key_and_keeps_only_the_last_four_digits", () => {
    const linked = toLinkedAccount({
      id: "x",
      status: "SUCCEEDED",
      type: "US_BANK",
      supported_currencies: ["USD"],
      capabilities: { direct_debit_deposit: true },
      us_bank: { account_name: "Tester", account_number: "89098199202" },
    });
    expect(linked).toMatchObject({ name: "Tester", last4: "9202", can_debit: true, currencies: ["USD"] });
    expect(JSON.stringify(linked)).not.toContain("89098199202");
  });

  it("cannot_top_up_when_direct_debit_is_not_supported", () => {
    expect(toLinkedAccount({ capabilities: { direct_debit_deposit: false } }).can_debit).toBe(false);
  });
});

describe("deposits and inputs", () => {
  it("maps_a_direct_debit_deposit_response", () => {
    expect(
      toDeposit({
        deposit_id: "d1",
        amount: 120.05,
        currency: "USD",
        status: "PENDING",
        type: "DIRECT_DEBIT",
      }),
    ).toMatchObject({
      id: "d1",
      status: "PENDING",
    });
  });

  it("direct_debit_needs_a_request_id_and_a_positive_amount", () => {
    const base = { funding_source_id: "1f6c7385-1365-4e64-85bb-a93b80ca903f", amount: 10, currency: "USD" };
    expect(DirectDebitInput.safeParse(base).success).toBe(false);
    expect(DirectDebitInput.safeParse({ ...base, request_id: crypto.randomUUID() }).success).toBe(true);
    expect(DirectDebitInput.safeParse({ ...base, amount: 0, request_id: crypto.randomUUID() }).success).toBe(
      false,
    );
  });

  it("simulated_deposits_are_capped", () => {
    const id = "1f6c7385-1365-4e64-85bb-a93b80ca903f";
    expect(SimulateDepositInput.safeParse({ global_account_id: id, amount: 100 }).success).toBe(true);
    expect(SimulateDepositInput.safeParse({ global_account_id: id, amount: 1_000_000 }).success).toBe(false);
  });
});
