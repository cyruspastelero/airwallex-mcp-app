/** Build Airwallex request bodies from the form's conditions and values. Pure. */
import type { Raw } from "../../server/read";
import type { FieldValue, PayeeConditions } from "./types";

function setPath(target: Raw, path: string[], value: string): void {
  let node = target;
  for (const key of path.slice(0, -1)) {
    if (key === "__proto__" || key === "constructor") return;
    const next = node[key];
    if (typeof next !== "object" || next === null) node[key] = {};
    node = node[key] as Raw;
  }
  const last = path[path.length - 1];
  if (last && last !== "__proto__" && last !== "constructor") node[last] = value;
}

function bankDetails(conditions: PayeeConditions): Raw {
  return {
    bank_country_code: conditions.bank_country_code,
    account_currency: conditions.account_currency,
    ...(conditions.local_clearing_system ? { local_clearing_system: conditions.local_clearing_system } : {}),
  };
}

/** The holder's name goes in as company_name, or first and last name, as well as account_name. */
function addNames(beneficiary: Raw, entity: PayeeConditions["entity_type"]): void {
  const bank = beneficiary.bank_details as Raw;
  const name = typeof bank.account_name === "string" ? bank.account_name.trim() : "";
  if (!name) return;
  if (entity === "COMPANY") {
    beneficiary.company_name ??= name;
    return;
  }
  const words = name.split(/\s+/);
  if (words.length < 2) return;
  beneficiary.first_name ??= words.slice(0, -1).join(" ");
  beneficiary.last_name ??= words[words.length - 1];
}

export function beneficiaryBody(conditions: PayeeConditions, values: FieldValue[]): Raw {
  const beneficiary: Raw = { entity_type: conditions.entity_type, bank_details: bankDetails(conditions) };
  const body: Raw = { beneficiary, transfer_methods: [conditions.transfer_method] };
  for (const { path, value } of values) {
    const text = value.trim();
    if (!text) continue;
    if (path === "nickname") body.nickname = text;
    else setPath(beneficiary, path.split(".").slice(1), text);
  }
  addNames(beneficiary, conditions.entity_type);
  return body;
}

export function verifyBody(conditions: PayeeConditions, values: FieldValue[]): Raw {
  const { beneficiary } = beneficiaryBody(conditions, values) as { beneficiary: Raw };
  return {
    entity_type: conditions.entity_type,
    transfer_method: conditions.transfer_method,
    bank_details: beneficiary.bank_details,
  };
}
