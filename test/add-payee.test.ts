import { describe, expect, it } from "vitest";
import { beneficiaryBody, verifyBody } from "../src/features/add-payee/build";
import { describeCheck } from "../src/features/add-payee/check";
import { fieldProblem, mergeFields, parseFields } from "../src/features/add-payee/form";
import type { FieldDto, PayeeConditions } from "../src/features/add-payee/types";

const us: PayeeConditions = {
  entity_type: "COMPANY",
  bank_country_code: "US",
  account_currency: "USD",
  transfer_method: "LOCAL",
  local_clearing_system: "ACH",
};

const field = (path: string, extra: Partial<FieldDto> = {}): FieldDto => ({
  path,
  key: path.split(".").pop() ?? path,
  label: path,
  kind: "text",
  required: true,
  options: [],
  pattern: "",
  example: "",
  fixed: "",
  ...extra,
});

describe("add payee form", () => {
  it("schema_controls_are_left_to_the_selectors_and_hidden_required_fields_become_fixed", () => {
    const raw = {
      fields: [
        {
          path: "beneficiary.entity_type",
          required: true,
          enabled: true,
          field: { key: "entity_type", type: "RADIO" },
        },
        {
          path: "beneficiary.bank_details.account_routing_type1",
          required: true,
          enabled: false,
          field: { key: "account_routing_type1", type: "INPUT", example: "aba" },
        },
        {
          path: "beneficiary.type",
          required: true,
          enabled: false,
          field: { key: "type", type: "RADIO", example: "CARD" },
        },
        {
          path: "beneficiary.bank_details.iban",
          required: true,
          enabled: true,
          rule: { pattern: "^DE[0-9]{2}$" },
          field: { key: "iban", type: "INPUT", label: "IBAN" },
        },
      ],
    };
    const fields = parseFields(raw);
    expect(fields.map((f) => f.key)).toEqual(["account_routing_type1", "iban"]);
    expect(fields[0]?.fixed).toBe("aba");
    expect(fields[1]?.pattern).toBe("^DE[0-9]{2}$");
  });

  it("merging_keeps_both_address_fields_and_the_clearing_system_only_fields", () => {
    const base = [field("a.name"), field("a.address")];
    const extra = [field("a.name"), field("a.category"), field("a.number")];
    expect(mergeFields(base, extra).map((f) => f.path)).toEqual([
      "a.name",
      "a.category",
      "a.number",
      "a.address",
    ]);
  });

  it("empty_required_field_is_flagged_and_a_bad_pattern_names_an_example", () => {
    const iban = field("x.iban", { pattern: "^DE[0-9]{2}$", example: "DE04" });
    expect(fieldProblem(iban, "")).toBe("Required");
    expect(fieldProblem(iban, "FR12")).toBe("Check the format, for example DE04");
    expect(fieldProblem(iban, "DE12")).toBe("");
    expect(fieldProblem(field("x.note", { required: false }), "")).toBe("");
  });

  it("body_nests_values_by_path_and_names_a_company_from_the_account_name", () => {
    const body = beneficiaryBody(us, [
      { path: "beneficiary.bank_details.account_name", value: "Demo Supplier Ltd" },
      { path: "beneficiary.bank_details.account_number", value: "123456789" },
      { path: "beneficiary.address.city", value: "Seattle" },
      { path: "nickname", value: "Demo Supplier Ltd" },
      { path: "beneficiary.address.state", value: "" },
    ]) as {
      beneficiary: Record<string, Record<string, string> & string>;
      nickname: string;
      transfer_methods: string[];
    };
    expect(body.transfer_methods).toEqual(["LOCAL"]);
    expect(body.nickname).toBe("Demo Supplier Ltd");
    expect(body.beneficiary.company_name).toBe("Demo Supplier Ltd");
    expect(body.beneficiary.bank_details?.account_number).toBe("123456789");
    expect(body.beneficiary.bank_details?.local_clearing_system).toBe("ACH");
    expect(body.beneficiary.address).toEqual({ city: "Seattle" });
  });

  it("a_person_is_split_into_first_and_last_name", () => {
    const body = beneficiaryBody({ ...us, entity_type: "PERSONAL" }, [
      { path: "beneficiary.bank_details.account_name", value: "Betty Ann Morras" },
    ]) as { beneficiary: Record<string, string> };
    expect(body.beneficiary.first_name).toBe("Betty Ann");
    expect(body.beneficiary.last_name).toBe("Morras");
  });

  it("verify_body_sends_only_entity_method_and_bank_details", () => {
    const body = verifyBody(us, [{ path: "beneficiary.bank_details.account_number", value: "1" }]);
    expect(Object.keys(body).sort()).toEqual(["bank_details", "entity_type", "transfer_method"]);
  });

  it("paths_cannot_reach_prototype_keys", () => {
    beneficiaryBody(us, [{ path: "beneficiary.__proto__.x", value: "1" }]);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it("account_check_results_read_in_plain_words", () => {
    const base = { message: "", name_match: "", resolved_account_name: "" };
    expect(describeCheck({ ...base, code: "VERIFIED", name_match: "FULL_MATCH" }).text).toContain(
      "name matches",
    );
    expect(describeCheck({ ...base, code: "INVALID" }).tone).toBe("bad");
    expect(describeCheck({ ...base, code: "CANNOT_VERIFY" }).text).toContain("can't be checked");
  });
});

describe("payee field paths", () => {
  it("fields_that_override_the_pickers_or_pollute_prototypes_are_rejected", async () => {
    const { CheckInput } = await import("../src/features/add-payee/schema");
    const check = (path: string) =>
      CheckInput.safeParse({ conditions: us, values: [{ path, value: "x" }] }).success;
    expect(check("beneficiary.bank_details.account_number")).toBe(true);
    expect(check("beneficiary.entity_type")).toBe(false);
    expect(check("beneficiary.bank_details.bank_country_code")).toBe(false);
    expect(check("beneficiary.bank_details.account_currency")).toBe(false);
    expect(check("beneficiary.__proto__.x")).toBe(false);
    expect(check("beneficiary.constructor")).toBe(false);
  });
});
