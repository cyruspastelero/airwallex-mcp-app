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

/** Share of the shorter name's words that appear in the other name. */
function nameScore(a: string, b: string): number {
  const ta = nameTokens(a);
  const tb = new Set(nameTokens(b));
  if (ta.length === 0 || tb.size === 0) return 0;
  const shorter = ta.length <= tb.size ? ta : [...tb];
  const longer = ta.length <= tb.size ? tb : new Set(ta);
  return shorter.filter((t) => longer.has(t)).length / shorter.length;
}

/** Best recipient whose name covers every word of the invoice supplier (or vice versa). */
export function findRecipient(supplier: string, recipients: RecipientRecord[]): RecipientRecord | undefined {
  let best: { r: RecipientRecord; score: number } | undefined;
  for (const r of recipients) {
    const score = nameScore(supplier, r.name);
    if (score === 1 && (!best || nameTokens(r.name).length < nameTokens(best.r.name).length)) best = { r, score };
  }
  return best?.r;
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

  let compared: CheckResult["compared"];
  let onFile = "";
  let onInvoice = "";
  if (invoiceIban && fileIban) {
    [compared, onFile, onInvoice] = ["IBAN", fileIban, invoiceIban];
  } else if (invoiceAccount && fileAccount) {
    [compared, onFile, onInvoice] = ["Account number", fileAccount, invoiceAccount];
  } else if (invoiceIban && fileAccount) {
    // An IBAN embeds the domestic account number at its end.
    [compared, onFile, onInvoice] = ["Account number", fileAccount, invoiceIban.slice(-fileAccount.length)];
  } else {
    return { status: "unverifiable", recipient };
  }

  return {
    status: onFile === onInvoice ? "match" : "mismatch",
    recipient,
    compared,
    on_file_last4: last4(onFile),
    invoice_last4: last4(invoiceIban || invoiceAccount),
  };
}
