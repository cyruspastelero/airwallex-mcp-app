export const INVOICE_BUILDER_VIEW = "invoice_builder";
export const INVOICE_LIST_VIEW = "invoice_list";

export const MAX_INVOICE_LINES = 20;

export interface BillingCustomerDto {
  id: string;
  name: string;
  email: string;
}

/** A line the person is still editing. */
export interface LineDraft {
  description: string;
  quantity: number;
  unit_amount: number;
}

export interface InvoiceLineDto extends LineDraft {
  id: string;
  amount: number;
}

export interface InvoiceTransactionDto {
  id: string;
  type: string;
  status: string;
  amount: number;
  currency: string;
  at: string;
}

export interface InvoiceDto {
  id: string;
  number: string;
  /** DRAFT, FINALIZED or VOIDED. */
  status: string;
  /** UNPAID or PAID. */
  payment_status: string;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  currency: string;
  total: number;
  due_at: string;
  /** Hosted payment page; empty until the invoice is finalized. */
  hosted_url: string;
  lines: InvoiceLineDto[];
  transactions: InvoiceTransactionDto[];
}

export interface InvoiceSummaryDto {
  id: string;
  number: string;
  customer_name: string;
  currency: string;
  total: number;
  status: string;
  payment_status: string;
}

export interface InvoiceBuilderPayload {
  view: typeof INVOICE_BUILDER_VIEW;
  customers: BillingCustomerDto[];
  /** The customer matched from what the user said, if any. */
  customer: BillingCustomerDto | null;
  currency: string;
  lines: LineDraft[];
  /** Set when the builder opens on an existing invoice. */
  invoice: InvoiceDto | null;
}

export interface InvoiceListPayload {
  view: typeof INVOICE_LIST_VIEW;
  invoices: InvoiceSummaryDto[];
}
