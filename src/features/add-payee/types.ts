export const ADD_PAYEE_VIEW = "add_payee";
export const SHOW_ADD_PAYEE_TOOL = "show_add_payee";

export type EntityType = "COMPANY" | "PERSONAL";
export type TransferMethod = "LOCAL" | "SWIFT";

/** What decides which fields a payee needs. */
export interface PayeeConditions {
  entity_type: EntityType;
  bank_country_code: string;
  account_currency: string;
  transfer_method: TransferMethod;
  local_clearing_system?: string;
}

export interface Option {
  label: string;
  value: string;
}

/** One form field, as Airwallex's beneficiary form schema describes it. */
export interface FieldDto {
  /** Where the value goes in the request, e.g. "beneficiary.bank_details.iban". */
  path: string;
  /** Short name, e.g. "iban". Used to pre-fill. */
  key: string;
  label: string;
  kind: "text" | "select";
  required: boolean;
  options: Option[];
  /** Regular expression the value must match; empty when there is none. */
  pattern: string;
  example: string;
  /** Set for fields the person never sees but the API needs (e.g. the routing code type). */
  fixed: string;
}

export interface PayeeFormDto {
  fields: FieldDto[];
  countries: Option[];
  currencies: Option[];
  clearing_systems: Option[];
  /** The clearing system the fields were built for, when there is one. */
  clearing?: string;
}

export interface FieldValue {
  path: string;
  value: string;
}

export interface PayeePrefill {
  conditions: Partial<PayeeConditions>;
  /** Pre-filled values by field key. Reaches the widget only, never the model. */
  values: Record<string, string>;
}

export interface AddPayeePayload {
  view: typeof ADD_PAYEE_VIEW;
  prefill: PayeePrefill;
}

export interface VerifyDto {
  code: string;
  message: string;
  name_match: string;
  resolved_account_name: string;
}

export interface CreatedPayeeDto {
  id: string;
  name: string;
  country: string;
  currency: string;
  method: string;
}
