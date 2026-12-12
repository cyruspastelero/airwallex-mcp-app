import { z } from "zod";
import { Amount, Currency } from "../../server/validation";

export const ReviewInvoiceInput = z.object({
  supplier_name: z.string().min(1).max(140).describe("Supplier name exactly as printed on the invoice"),
  invoice_number: z.string().min(1).max(60).describe("Invoice number, used as the payment reference"),
  amount: Amount.describe("Total amount due"),
  currency: Currency.describe("Currency of the amount due"),
  due_date: z.string().max(40).optional().describe("Due date as printed"),
  iban: z.string().max(40).optional().describe("IBAN printed on the invoice, if any"),
  account_number: z
    .string()
    .max(40)
    .optional()
    .describe("Bank account number printed on the invoice, if there is no IBAN"),
  bank_name: z.string().max(140).optional().describe("Bank name printed on the invoice, if any"),
});
