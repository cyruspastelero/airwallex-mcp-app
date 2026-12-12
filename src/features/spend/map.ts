import { items, num, obj, str } from "../../server/read";
import type { BillDto, CardExpenseDto, SectionDto, VendorDto } from "./types";

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function toBill(raw: unknown, vendorNames: ReadonlyMap<string, string>): BillDto {
  const b = obj(raw);
  const vendorId = str(b.vendor_id);
  return {
    id: str(b.id),
    vendor: vendorNames.get(vendorId) ?? "",
    invoice_number: str(b.invoice_number),
    description: str(b.description),
    amount: num(b.billing_amount),
    currency: str(b.billing_currency),
    status: str(b.status),
    sync_status: str(b.sync_status),
    issued_date: str(b.issued_date),
    due_date: str(b.due_date),
    lines: list(b.line_items)
      .map(obj)
      .map((l) => ({
        description: str(l.description),
        quantity: str(l.quantity),
        total: num(l.total_amount),
      })),
  };
}

export function toVendor(raw: unknown): VendorDto {
  const v = obj(raw);
  const a = obj(v.address);
  return {
    id: str(v.id),
    name: str(v.name) || str(v.business_name) || "Vendor",
    business_name: str(v.business_name),
    status: str(v.status),
    country: str(v.country_code),
    address: [str(a.street_address), str(a.city), str(a.state), str(a.postcode)].filter(Boolean).join(", "),
    owner_email: str(v.owner_email),
    contacts: list(v.contacts)
      .map(obj)
      .map((c) => ({ name: str(c.contact_name), email: str(c.email), phone: str(c.phone_number) })),
  };
}

export function toCardExpense(raw: unknown, cardNames: ReadonlyMap<string, string>): CardExpenseDto {
  const e = obj(raw);
  const tx = obj(e.card_transaction);
  return {
    id: str(e.id),
    merchant: str(e.merchant) || "Card expense",
    amount: num(e.billing_amount) || num(tx.amount),
    currency: str(e.billing_currency) || str(tx.currency),
    card: cardNames.get(str(e.card_id)) ?? "",
    date: str(e.settled_at) || str(e.created_at),
    status: str(e.status),
    description: str(e.description),
  };
}

export const mapItems = <T>(raw: unknown, fn: (v: unknown) => T): T[] => items(raw).map(fn);

/** Newest first; items without a date keep their order at the end. */
export function newestFirst<T>(rows: readonly T[], at: (row: T) => string): T[] {
  const time = (row: T): number => Date.parse(at(row)) || Number.NEGATIVE_INFINITY;
  return [...rows].sort((a, b) => time(b) - time(a));
}

export async function section<T>(load: () => Promise<T[]>, what: string): Promise<SectionDto<T>> {
  try {
    return { items: await load(), error: "" };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return { items: [], error: `Couldn't load ${what}. ${message}` };
  }
}
