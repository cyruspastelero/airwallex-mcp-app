import { z } from "zod";
import { Currency, RequestId } from "../../server/validation";

const Country = z.string().regex(/^[A-Z]{2}$/, "Use a 2-letter country code, e.g. US");

export const ShowAddPayeeInput = z.object({
  name: z.string().trim().max(200).optional().describe("Account holder or company name"),
  entity_type: z.enum(["COMPANY", "PERSONAL"]).optional(),
  bank_country_code: Country.optional().describe("Country of the bank account"),
  account_currency: Currency.optional(),
  transfer_method: z.enum(["LOCAL", "SWIFT"]).optional(),
  iban: z.string().trim().max(40).optional(),
  account_number: z.string().trim().max(40).optional(),
  routing_number: z.string().trim().max(20).optional().describe("ABA, sort code, BSB, or similar"),
  swift_code: z.string().trim().max(11).optional(),
});

export const Conditions = z.object({
  entity_type: z.enum(["COMPANY", "PERSONAL"]),
  bank_country_code: Country,
  account_currency: Currency,
  transfer_method: z.enum(["LOCAL", "SWIFT"]),
  local_clearing_system: z
    .string()
    .regex(/^[A-Z0-9_]{2,30}$/)
    .optional(),
});

/** Fields the page sets from the country, currency and entity pickers; a value must not override them. */
const LOCKED_PATHS = new Set([
  "beneficiary.entity_type",
  "beneficiary.bank_details.bank_country_code",
  "beneficiary.bank_details.account_currency",
  "beneficiary.bank_details.local_clearing_system",
]);
const UNSAFE_KEYS = /(^|\.)(__proto__|constructor|prototype)(\.|$)/;
export const isAllowedPath = (path: string): boolean => !LOCKED_PATHS.has(path) && !UNSAFE_KEYS.test(path);

const Values = z
  .array(
    z.object({
      path: z
        .string()
        .regex(/^(nickname|beneficiary(\.[a-z0-9_]+){1,4})$/, "Not a payee field")
        .refine(isAllowedPath, "Not a payee field"),
      value: z.string().max(200),
    }),
  )
  .max(40);

export const FormInput = z.object({ conditions: Conditions });
export const CheckInput = z.object({ conditions: Conditions, values: Values });
export const SaveInput = z.object({ request_id: RequestId, conditions: Conditions, values: Values });
