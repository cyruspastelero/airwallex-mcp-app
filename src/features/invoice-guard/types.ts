export const INVOICE_VIEW = "invoice";

/** The model-visible tool; its streamed arguments fill the widget as the model writes them. */
export const REVIEW_INVOICE_TOOL = "review_invoice_payment";

/** What the model read off the invoice, for the bank-detail check. */
export interface InvoiceDetails {
  supplier_name: string;
  iban?: string;
  account_number?: string;
}

/** Invoice fields the widget shows. Bank identifiers are stripped by the server. */
export interface InvoiceFields {
  supplier_name?: string;
  invoice_number?: string;
  amount?: number;
  currency?: string;
  due_date?: string;
  bank_name?: string;
}

export type CheckStatus = "match" | "mismatch" | "not_on_invoice" | "unverifiable" | "no_recipient";

export interface CheckResult {
  status: CheckStatus;
  recipient?: {
    id: string;
    name: string;
    currency: string;
    country: string;
    methods: string[];
    bank_name: string;
  };
  on_file_last4?: string;
  invoice_last4?: string;
  /** Which identifier was compared. */
  compared?: "IBAN" | "Account number";
}

export interface InvoicePayload {
  view: typeof INVOICE_VIEW;
  invoice: InvoiceFields;
  check: CheckResult;
}
