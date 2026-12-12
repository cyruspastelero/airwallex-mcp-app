import { z } from "zod";
import { Amount, Currency, RequestId } from "../../server/validation";
import { MAX_INVOICE_LINES } from "./types";

const LineInput = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(100_000),
  unit_amount: Amount,
});

export const InvoiceId = z.string().regex(/^inv_[A-Za-z0-9]{6,40}$/, "Not an invoice id");
const CustomerId = z.string().regex(/^bcus_[A-Za-z0-9]{6,40}$/, "Not a billing customer id");

export const ShowInvoiceBuilderInput = z.object({
  customer: z.string().trim().max(100).optional().describe("Customer name or email the user mentioned"),
  currency: Currency.optional(),
  lines: z
    .array(LineInput)
    .max(MAX_INVOICE_LINES)
    .optional()
    .describe("Line items the user mentioned: description, quantity, unit amount"),
});

export const ShowInvoicesInput = z.object({});

export const CreateCustomerInput = z.object({
  request_id: RequestId,
  name: z.string().trim().min(1).max(100),
  email: z.email().max(200),
});

export const CreateDraftInput = z.object({
  request_id: RequestId,
  customer_id: CustomerId,
  currency: Currency,
  due_in_days: z.number().int().min(0).max(365),
  lines: z.array(LineInput).min(1).max(MAX_INVOICE_LINES),
});

export const InvoiceIdInput = z.object({ invoice_id: InvoiceId });
