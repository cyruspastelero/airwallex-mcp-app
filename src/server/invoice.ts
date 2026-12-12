/**
 * Invoice Guard: compare the bank details read from an invoice with the
 * recipient saved in Airwallex.
 *
 * Pure functions, so the rule can be tested without the network. Full account
 * identifiers stay in this module; results carry the last 4 characters only.
 */

/** A saved recipient with full bank identifiers. Server-side only. */
export interface RecipientRecord {
  id: string;
  name: string;
  currency: string;
  country: string;
  methods: string[];
  bank_name: string;
  iban: string;
  account_number: string;
}

/** What the model read off the invoice. Any field may be missing. */
export interface InvoiceDetails {
  supplier_name: string;
  iban?: string;
  account_number?: string;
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
  /** Which identifier was compared, e.g. "IBAN". */
  compared?: "IBAN" | "Account number";
}

const LEGAL_SUFFIXES = new Set([
  "gmbh", "ag", "ltd", "limited", "inc", "llc", "plc", "pte", "pty", "co", "corp", "corporation", "sa", "sarl", "bv", "srl", "kg",
]);

function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t && !LEGAL_SUFFIXES.has(t));
}

const nameKey = (name: string): string => [...new Set(nameTokens(name))].sort().join(" ");

/**
 * The one saved recipient whose name equals the supplier's, ignoring case,
 * punctuation and legal suffixes. A partial or ambiguous match returns nothing:
 * guessing the payee is how money goes to the wrong place.
 */
export function findRecipient(supplier: string, recipients: RecipientRecord[]): RecipientRecord | undefined {
  const key = nameKey(supplier);
  if (!key) return undefined;
  const hits = recipients.filter((r) => nameKey(r.name) === key);
  return hits.length === 1 ? hits[0] : undefined;
}

const normalize = (v: string | undefined): string => (v ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const last4 = (v: string): string => v.slice(-4);

export function checkInvoice(invoice: InvoiceDetails, recipients: RecipientRecord[]): CheckResult {
  const match = findRecipient(invoice.supplier_name, recipients);
  if (!match) return { status: "no_recipient" };

  const recipient = {
    id: match.id,
    name: match.name,
    currency: match.currency,
    country: match.country,
    methods: match.methods,
    bank_name: match.bank_name,
  };

  const invoiceIban = normalize(invoice.iban);
  const invoiceAccount = normalize(invoice.account_number);
  if (!invoiceIban && !invoiceAccount) return { status: "not_on_invoice", recipient };

  const fileIban = normalize(match.iban);
  const fileAccount = normalize(match.account_number);

  // Every identifier on the invoice must agree with the record; one difference is a mismatch.
  // exact: the same kind of identifier compared in full. partial: an IBAN's tail against an account number.
  const checks: { same: boolean; exact: boolean; compared: NonNullable<CheckResult["compared"]>; onFile: string }[] = [];
  if (invoiceIban && fileIban) checks.push({ same: invoiceIban === fileIban, exact: true, compared: "IBAN", onFile: fileIban });
  if (invoiceAccount && fileAccount)
    checks.push({ same: invoiceAccount === fileAccount, exact: true, compared: "Account number", onFile: fileAccount });
  if (invoiceIban && !fileIban && fileAccount)
    checks.push({ same: invoiceIban.endsWith(fileAccount), exact: false, compared: "Account number", onFile: fileAccount });
  if (invoiceAccount && !fileAccount && fileIban)
    checks.push({ same: fileIban.endsWith(invoiceAccount), exact: false, compared: "IBAN", onFile: fileIban });

  if (checks.length === 0) return { status: "unverifiable", recipient };
  const failed = checks.find((c) => !c.same);
  const shown = failed ?? checks.find((c) => c.exact) ?? checks[0]!;
  const status: CheckStatus = failed ? "mismatch" : checks.some((c) => c.exact) ? "match" : "unverifiable";
  return {
    status,
    recipient,
    compared: shown.compared,
    on_file_last4: last4(shown.onFile),
    invoice_last4: last4(invoiceIban || invoiceAccount),
  };
}
