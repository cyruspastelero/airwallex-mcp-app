/**
 * Turn raw Airwallex responses into the small DTOs the UI needs.
 *
 * Raw bodies are typed `unknown` and read field by field, so a missing or
 * renamed field shows up as an empty value, not a crash or a leaked object.
 */
import type {
  BalanceDto,
  BeneficiaryDto,
  ConversionDto,
  PaymentLinkDto,
  QuoteDto,
  TransferDto,
} from "./schemas";
import type { RecipientRecord } from "./invoice";

type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
};

export function toBalances(raw: unknown): BalanceDto[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map(obj)
    .map((b) => ({
      currency: str(b.currency),
      available: num(b.available_amount),
      pending: num(b.pending_amount),
      total: num(b.total_amount),
    }))
    .filter((b) => b.currency !== "")
    .sort((a, b) => b.total - a.total || a.currency.localeCompare(b.currency));
}

export function toQuote(raw: unknown): QuoteDto {
  const q = obj(raw);
  return {
    quote_id: str(q.quote_id),
    sell_currency: str(q.sell_currency),
    buy_currency: str(q.buy_currency),
    sell_amount: num(q.sell_amount),
    buy_amount: num(q.buy_amount),
    client_rate: num(q.client_rate),
    valid_to_at: str(q.valid_to_at),
  };
}

export function toConversion(raw: unknown): ConversionDto {
  const c = obj(raw);
  return {
    conversion_id: str(c.conversion_id) || str(c.id),
    short_reference_id: str(c.short_reference_id),
    status: str(c.status),
    sell_amount: num(c.sell_amount),
    sell_currency: str(c.sell_currency),
    buy_amount: num(c.buy_amount),
    buy_currency: str(c.buy_currency),
    client_rate: num(c.client_rate),
  };
}

export function toPaymentLink(raw: unknown): PaymentLinkDto {
  const l = obj(raw);
  return {
    id: str(l.id),
    url: str(l.url),
    title: str(l.title),
    amount: num(l.amount),
    currency: str(l.currency),
    reusable: l.reusable === true,
  };
}

function beneficiaryName(b: Raw, bank: Raw): string {
  const person = [str(b.first_name), str(b.last_name)].filter(Boolean).join(" ");
  return str(b.company_name) || person || str(bank.account_name) || "Unnamed beneficiary";
}

export function toBeneficiaries(raw: unknown): BeneficiaryDto[] {
  const items = Array.isArray(obj(raw).items) ? (obj(raw).items as unknown[]) : [];
  return items.map(obj).map((item) => {
    const b = obj(item.beneficiary);
    const bank = obj(b.bank_details);
    const methods = Array.isArray(item.transfer_methods)
      ? item.transfer_methods
      : Array.isArray(item.payment_methods)
        ? item.payment_methods
        : [];
    return {
      id: str(item.id) || str(item.beneficiary_id),
      name: str(item.nickname) || beneficiaryName(b, bank),
      currency: str(bank.account_currency),
      country: str(bank.bank_country_code),
      methods: methods.map(str).filter(Boolean),
    };
  });
}

export function toTransfer(raw: unknown): TransferDto {
  const t = obj(raw);
  return {
    id: str(t.id),
    short_reference_id: str(t.short_reference_id),
    status: str(t.status),
    transfer_amount: num(t.transfer_amount) || num(t.amount_beneficiary_receives),
    transfer_currency: str(t.transfer_currency),
    source_amount: num(t.source_amount) || num(t.amount_payer_pays),
    source_currency: str(t.source_currency),
    fee: num(t.fee_amount) || num(t.fee),
  };
}

/** Saved recipients with full bank identifiers, for the server-side Invoice Guard check only. */
export function toRecipientRecords(raw: unknown): RecipientRecord[] {
  const items = Array.isArray(obj(raw).items) ? (obj(raw).items as unknown[]) : [];
  return items.map(obj).map((item) => {
    const b = obj(item.beneficiary);
    const bank = obj(b.bank_details);
    const methods = Array.isArray(item.transfer_methods) ? item.transfer_methods.map(str).filter(Boolean) : [];
    return {
      id: str(item.id) || str(item.beneficiary_id),
      name: str(item.nickname) || beneficiaryName(b, bank),
      currency: str(bank.account_currency),
      country: str(bank.bank_country_code),
      methods,
      bank_name: str(bank.bank_name),
      iban: str(bank.iban),
      account_number: str(bank.account_number),
    };
  });
}
