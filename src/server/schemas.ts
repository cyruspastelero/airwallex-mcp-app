import { z } from "zod";
import { MAX_TRANSFER_AMOUNT, TRANSFER_REASONS } from "../shared/constants";

const Currency = z
  .string()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code, e.g. USD");

const Amount = z
  .number()
  .positive("Amount must be more than zero")
  // Compare with a tolerance: 1.1 * 100 is 110.00000000000001 in floating point.
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use at most 2 decimal places");

const RequestId = z.uuid("request_id must be a UUID");

// ---- Model-visible tools: they only open a widget, pre-filled ----

export const ShowFxInput = z.object({
  sell_currency: Currency.optional().describe("Currency to sell, e.g. USD"),
  buy_currency: Currency.optional().describe("Currency to buy, e.g. EUR"),
  sell_amount: Amount.optional().describe("Amount of sell_currency to convert"),
});

export const ShowPaymentLinkInput = z.object({
  title: z.string().max(100).optional().describe("Shown on the checkout page"),
  amount: Amount.optional(),
  currency: Currency.optional(),
});

export const ShowTransferInput = z.object({
  beneficiary_name: z.string().max(100).optional().describe("Who to pay; matched in the picker"),
  transfer_amount: Amount.optional(),
  transfer_currency: Currency.optional(),
  reference: z.string().max(140).optional(),
});

export const ReviewInvoiceInput = z.object({
  supplier_name: z.string().min(1).max(140).describe("Supplier name exactly as printed on the invoice"),
  invoice_number: z.string().min(1).max(60).describe("Invoice number, used as the payment reference"),
  amount: Amount.describe("Total amount due"),
  currency: Currency.describe("Currency of the amount due"),
  due_date: z.string().max(40).optional().describe("Due date as printed"),
  iban: z.string().max(40).optional().describe("IBAN printed on the invoice, if any"),
  account_number: z.string().max(40).optional().describe("Bank account number printed on the invoice, if there is no IBAN"),
  bank_name: z.string().max(140).optional().describe("Bank name printed on the invoice, if any"),
});

// ---- App-only tools: called from a button in the widget ----

const QuoteFields = z.object({
  sell_currency: Currency,
  buy_currency: Currency,
  sell_amount: Amount,
});

const differentCurrencies = (v: { sell_currency: string; buy_currency: string }): boolean =>
  v.sell_currency !== v.buy_currency;
const sameCurrencyMessage = { message: "Pick two different currencies", path: ["buy_currency"] };

export const QuoteInput = QuoteFields.refine(differentCurrencies, sameCurrencyMessage);

export const ConversionInput = QuoteFields.extend({
  quote_id: z.string().min(1),
  request_id: RequestId,
}).refine(differentCurrencies, sameCurrencyMessage);

export const PaymentLinkInput = z.object({
  title: z.string().min(1).max(100),
  amount: Amount,
  currency: Currency,
  reusable: z.boolean(),
  description: z.string().max(500).optional(),
});

export const TransferInput = z.object({
  beneficiary_id: z.string().min(1),
  transfer_amount: Amount.max(MAX_TRANSFER_AMOUNT, `Sandbox PoC limit is ${MAX_TRANSFER_AMOUNT}`),
  transfer_currency: Currency,
  source_currency: Currency,
  transfer_method: z.enum(["LOCAL", "SWIFT"]),
  reference: z.string().min(1).max(140),
  reason: z.enum(TRANSFER_REASONS),
  request_id: RequestId,
});

export const EmptyInput = z.object({});

// ---- DTOs sent to the UI: only the fields it shows, never raw API bodies ----

export interface BalanceDto {
  currency: string;
  available: number;
  pending: number;
  total: number;
}

export interface QuoteDto {
  quote_id: string;
  sell_currency: string;
  buy_currency: string;
  sell_amount: number;
  buy_amount: number;
  client_rate: number;
  valid_to_at: string;
}

export interface ConversionDto {
  conversion_id: string;
  short_reference_id: string;
  status: string;
  sell_amount: number;
  sell_currency: string;
  buy_amount: number;
  buy_currency: string;
  client_rate: number;
}

export interface PaymentLinkDto {
  id: string;
  url: string;
  title: string;
  amount: number;
  currency: string;
  reusable: boolean;
}

export interface BeneficiaryDto {
  id: string;
  name: string;
  currency: string;
  country: string;
  methods: string[];
}

export interface TransferDto {
  id: string;
  short_reference_id: string;
  status: string;
  transfer_amount: number;
  transfer_currency: string;
  source_amount: number;
  source_currency: string;
  fee: number;
}
