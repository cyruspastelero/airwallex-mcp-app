/** Turn Airwallex's beneficiary form schema into fields, and check values against its rules. Pure. */
import { obj, type Raw, str } from "../../server/read";
import type { FieldDto, Option, PayeeFormDto } from "./types";

/** Fields the form draws as its own selectors, not from the schema. */
const CONTROL_KEYS = [
  "entity_type",
  "bank_country_code",
  "account_currency",
  "transfer_method",
  "local_clearing_system",
];

function optionsOf(field: Raw): Option[] {
  const list = field.options;
  return Array.isArray(list)
    ? list
        .map(obj)
        .map((o) => ({ label: str(o.label), value: str(o.value) }))
        .filter((o) => o.value)
    : [];
}

const fieldsOf = (raw: unknown): Raw[] => {
  const list = obj(raw).fields;
  return Array.isArray(list) ? list.map(obj) : [];
};

function controlOptions(raw: unknown, key: string): Option[] {
  const found = fieldsOf(raw).find((f) => str(obj(f.field).key) === key);
  return found ? optionsOf(obj(found.field)) : [];
}

export function parseFields(raw: unknown): FieldDto[] {
  const out: FieldDto[] = [];
  for (const entry of fieldsOf(raw)) {
    const field = obj(entry.field);
    const key = str(field.key);
    const path = str(entry.path);
    if (!path || CONTROL_KEYS.includes(key) || path === "beneficiary.type") continue;
    const required = entry.required === true;
    const options = optionsOf(field);
    const example = str(field.example);
    const fixed = entry.enabled === false ? str(field.default) || example : "";
    if (entry.enabled === false && !(required && fixed)) continue;
    const type = str(field.type);
    out.push({
      path,
      key,
      label: str(field.label) || key,
      kind: type === "SELECT" || type === "RADIO" ? "select" : "text",
      required,
      options,
      pattern: options.length ? "" : str(obj(entry.rule).pattern),
      example,
      fixed,
    });
  }
  return out;
}

/**
 * Airwallex hides some fields (like the account type for US ACH) until a
 * clearing system is chosen, and others (the address) once it is. Show the
 * union so the form asks for everything either answer needs.
 */
export function mergeFields(base: FieldDto[], extra: FieldDto[]): FieldDto[] {
  const merged = [...base];
  extra.forEach((field, index) => {
    const at = merged.findIndex((f) => f.path === field.path);
    if (at >= 0) {
      merged[at] = field;
      return;
    }
    const before = extra
      .slice(0, index)
      .reverse()
      .find((f) => merged.some((m) => m.path === f.path));
    const after = before ? merged.findIndex((m) => m.path === before.path) : -1;
    merged.splice(after + 1, 0, field);
  });
  return merged;
}

export function toForm(base: unknown, withClearing?: unknown): PayeeFormDto {
  const fields = mergeFields(parseFields(base), withClearing ? parseFields(withClearing) : []);
  return {
    fields,
    countries: controlOptions(base, "bank_country_code"),
    currencies: controlOptions(base, "account_currency"),
    clearing_systems: controlOptions(base, "local_clearing_system"),
  };
}

/** Why a value can't be saved, in words; empty when it is fine. */
export function fieldProblem(field: FieldDto, value: string): string {
  const text = value.trim();
  if (!text) return field.required && !field.fixed ? "Required" : "";
  if (field.options.length && !field.options.some((o) => o.value === text)) return "Pick one of the options";
  if (field.pattern) {
    try {
      if (!new RegExp(field.pattern).test(text)) {
        return field.example ? `Check the format, for example ${field.example}` : "Check the format";
      }
    } catch {
      return "";
    }
  }
  return "";
}
