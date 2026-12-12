import { listRecipients } from "../../server/beneficiaries";
import { type Feature, widgetOnlyResult, widgetTool } from "../../server/kit";
import { checkInvoice } from "./check";
import { ReviewInvoiceInput } from "./schema";
import { type CheckStatus, INVOICE_VIEW, type InvoicePayload, REVIEW_INVOICE_TOOL } from "./types";

/** What the model is told, per outcome. The widget shows the person the same thing. */
const CHECK_SUMMARY: Record<CheckStatus, string> = {
  match: "The invoice's bank details match the saved recipient.",
  mismatch:
    "WARNING: the invoice's bank details DIFFER from the saved recipient. This is a common invoice-fraud pattern. Do not suggest paying to the new details; the widget only allows paying the account on file or holding the payment.",
  not_on_invoice: "The invoice shows no bank details; the widget will pay the account on file.",
  unverifiable: "The invoice's bank details can't be fully compared with the saved recipient's.",
  no_recipient: "No saved recipient matches this supplier exactly, so the widget will not pay it.",
};

/**
 * Invoice Guard: the model reads a pasted invoice; the server compares its bank
 * details with the saved recipient. Paying reuses the payout feature's
 * create_transfer, so this feature adds no write tool of its own.
 */
export const invoiceGuard: Feature = {
  name: "invoice-guard",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: REVIEW_INVOICE_TOOL,
      title: "Review an invoice payment",
      operation: "Checking the invoice",
      description:
        "Use when the user pastes or attaches a supplier invoice and wants to pay it. Read the fields off the invoice and pass them exactly as printed, including any IBAN or account number. The widget checks the bank details against the saved Airwallex recipient and lets the user pay only after review. This tool never moves money.",
      input: ReviewInvoiceInput,
      async run(args) {
        const check = checkInvoice(args, await listRecipients(airwallex));
        // Full account numbers stay here: the widget and model get the last 4 only.
        const { iban: _iban, account_number: _account, ...invoice } = args;
        // Widget-only data: with it in structuredContent, ChatGPT redraws the comparison as a table.
        return widgetOnlyResult(
          `${CHECK_SUMMARY[check.status]} The widget already shows the comparison: reply in one short sentence and do not list the bank details again. The user decides in the widget.`,
          {
            view: INVOICE_VIEW,
            invoice,
            check,
          } satisfies InvoicePayload,
        );
      },
    });
  },
};
