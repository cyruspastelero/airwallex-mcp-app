/** Pure helpers for the invoice builder: totals, matching, due dates. No DOM, no network. */
import type { BillingCustomerDto, LineDraft } from "./types";

const cents = (n: number): number => Math.round(n * 100) / 100;

export function lineAmount(line: Pick<LineDraft, "quantity" | "unit_amount">): number {
  return cents(line.quantity * line.unit_amount);
}

export function invoiceTotal(lines: Pick<LineDraft, "quantity" | "unit_amount">[]): number {
  return cents(lines.reduce((sum, l) => sum + lineAmount(l), 0));
}

/** Find the customer the user named: exact email, exact name, then a name containing the words. */
export function matchCustomer(
  customers: BillingCustomerDto[],
  query: string | undefined,
): BillingCustomerDto | null {
  const q = query?.trim().toLowerCase();
  if (!q) return null;
  const exact = customers.find((c) => c.email.toLowerCase() === q || c.name.toLowerCase() === q);
  if (exact) return exact;
  const words = q.split(/\s+/).filter(Boolean);
  const partial = customers.filter((c) => {
    const hay = `${c.name} ${c.email}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  // Ambiguous names must not silently pick someone else's customer.
  return partial.length === 1 ? (partial[0] ?? null) : null;
}

const DAY_MS = 86_400_000;

/** Whole days from today to a YYYY-MM-DD date, never negative. */
export function daysUntil(date: string, now: Date = new Date()): number {
  const target = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(target)) return 0;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(0, Math.round((target - today) / DAY_MS));
}

/** A line is ready when it has words, a whole quantity and an amount with at most 2 decimals. */
export function lineProblem(line: LineDraft): string {
  if (!line.description.trim()) return "Add a description";
  if (!Number.isInteger(line.quantity) || line.quantity < 1) return "Quantity must be a whole number";
  if (!(line.unit_amount > 0)) return "Amount must be more than zero";
  if (Math.abs(line.unit_amount * 100 - Math.round(line.unit_amount * 100)) > 1e-6) {
    return "Use at most 2 decimal places";
  }
  return "";
}
