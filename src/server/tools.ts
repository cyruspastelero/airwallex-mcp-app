import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import type { AirwallexClient } from "./airwallex";
import { checkInvoice } from "./invoice";
import {
  toRecipientRecords,
  toBalances,
  toBeneficiaries,
  toConversion,
  toPaymentLink,
  toQuote,
  toTransfer,
} from "./mappers";
import {
  ConversionInput,
  EmptyInput,
  PaymentLinkInput,
  QuoteInput,
  ReviewInvoiceInput,
  ShowFxInput,
  ShowPaymentLinkInput,
  ShowTransferInput,
  TransferInput,
} from "./schemas";

export const UI_URI = "ui://airwallex/app.html";

type View = "balances" | "fx" | "payment_link" | "transfer" | "invoice";

interface ToolResult {
  [key: string]: unknown;
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

const result = (text: string, structuredContent: Record<string, unknown>): ToolResult => ({
  content: [{ type: "text", text }],
  structuredContent,
});

/** Run an Airwallex call; on failure return a tool error naming the operation. */
async function attempt(operation: string, run: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await run();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    console.error(JSON.stringify({ level: "error", operation, message }));
    return { content: [{ type: "text", text: `${operation} failed. ${message}` }], isError: true };
  }
}

/** Model-visible tools open the widget. Writes are app-only: a user must click. */
const modelMeta = { ui: { resourceUri: UI_URI } };
const appOnlyMeta = { ui: { resourceUri: UI_URI, visibility: ["app" as const] } };

function registerWidgets(server: McpServer, airwallex: AirwallexClient): void {
  registerAppTool(
    server,
    "show_balances",
    {
      title: "Show Airwallex balances",
      description:
        "Show the Airwallex sandbox wallet balances per currency as an interactive dashboard.",
      inputSchema: EmptyInput,
      annotations: { readOnlyHint: true },
      _meta: modelMeta,
    },
    () =>
      attempt("Loading balances", async () => {
        const balances = toBalances(await airwallex.get("/api/v1/balances/current"));
        const held = balances.filter((b) => b.total !== 0);
        const top = held.slice(0, 3).map((b) => `${b.currency} ${b.available}`).join(", ");
        const text = held.length
          ? `The widget is showing ${held.length} currencies with a balance (largest: ${top}). Don't repeat them as a table; answer follow-up questions from these figures.`
          : "The widget shows no balances yet.";
        return result(text, {
          view: "balances" satisfies View,
          balances,
        });
      }),
  );

  registerAppTool(
    server,
    "show_fx_quote",
    {
      title: "Open FX quote and convert",
      description:
        "Open a widget where the user gets a live Airwallex sandbox FX quote and can convert. Pre-fill any currencies or amount the user mentioned. This does not convert anything by itself; the user confirms in the widget.",
      inputSchema: ShowFxInput,
      annotations: { readOnlyHint: true },
      _meta: modelMeta,
    },
    async (args) =>
      result("Opened the FX widget. The user picks the amount and confirms there.", {
        view: "fx" satisfies View,
        prefill: args,
      }),
  );

  registerAppTool(
    server,
    "show_payment_link_form",
    {
      title: "Open payment link creator",
      description:
        "Open a form to create an Airwallex sandbox payment link. Pre-fill title, amount and currency if the user gave them. The user creates the link in the form.",
      inputSchema: ShowPaymentLinkInput,
      annotations: { readOnlyHint: true },
      _meta: modelMeta,
    },
    async (args) =>
      result("Opened the payment link form. The user creates the link there.", {
        view: "payment_link" satisfies View,
        prefill: args,
      }),
  );

  registerAppTool(
    server,
    "show_transfer_form",
    {
      title: "Open payout form",
      description:
        "Open a form to send an Airwallex sandbox transfer to a saved beneficiary. Pre-fill what the user said. Nothing is sent until the user reviews and confirms in the form.",
      inputSchema: ShowTransferInput,
      annotations: { readOnlyHint: true },
      _meta: modelMeta,
    },
    async (args) =>
      result("Opened the payout form. The user reviews and confirms there.", {
        view: "transfer" satisfies View,
        prefill: args,
      }),
  );
}

const CHECK_SUMMARY: Record<string, string> = {
  match: "The invoice's bank details match the saved recipient.",
  mismatch:
    "WARNING: the invoice's bank details DIFFER from the saved recipient. This is a common invoice-fraud pattern. Do not suggest paying to the new details; the widget only allows paying the account on file or holding the payment.",
  not_on_invoice: "The invoice shows no bank details; the widget will pay the account on file.",
  unverifiable: "The invoice's bank details can't be compared with the saved recipient's format.",
  no_recipient: "No saved recipient matches this supplier, so the widget will not pay it.",
};

/** Ask the host to allow clipboard writes in the widget frame ("Copy link"). */
const widgetMeta = { ui: { permissions: { clipboardWrite: {} } } };

function registerInvoiceGuard(server: McpServer, airwallex: AirwallexClient): void {
  registerAppTool(
    server,
    "review_invoice_payment",
    {
      title: "Review an invoice payment",
      description:
        "Use when the user pastes or attaches a supplier invoice and wants to pay it. Read the fields off the invoice and pass them exactly as printed, including any IBAN or account number. The widget checks the bank details against the saved Airwallex recipient and lets the user pay only after review. This tool never moves money.",
      inputSchema: ReviewInvoiceInput,
      annotations: { readOnlyHint: true },
      _meta: modelMeta,
    },
    (args) =>
      attempt("Checking the invoice", async () => {
        const recipients = toRecipientRecords(await airwallex.get("/api/v1/beneficiaries?page_size=100"));
        const check = checkInvoice(args, recipients);
        const { iban: _iban, account_number: _account, ...invoice } = args;
        return result(`${CHECK_SUMMARY[check.status]} The user reviews and decides in the widget.`, {
          view: "invoice" satisfies View,
          invoice,
          check,
        });
      }),
  );
}

function registerActions(server: McpServer, airwallex: AirwallexClient): void {
  registerAppTool(
    server,
    "create_fx_quote",
    {
      description: "Get a 15-minute guaranteed FX quote.",
      inputSchema: QuoteInput,
      _meta: appOnlyMeta,
    },
    (args) =>
      attempt("Getting a quote", async () => {
        const quote = toQuote(
          await airwallex.post("/api/v1/fx/quotes/create", { ...args, validity: "MIN_15" }),
        );
        return result(`Quote ${quote.quote_id} at ${quote.client_rate}`, { quote });
      }),
  );

  registerAppTool(
    server,
    "create_conversion",
    {
      description: "Convert at a quoted rate.",
      inputSchema: ConversionInput,
      _meta: appOnlyMeta,
    },
    (args) =>
      attempt("Converting", async () => {
        const conversion = toConversion(
          await airwallex.post("/api/v1/fx/conversions/create", args),
        );
        return result(`Conversion ${conversion.short_reference_id} ${conversion.status}`, {
          conversion,
        });
      }),
  );

  registerAppTool(
    server,
    "create_payment_link",
    {
      description: "Create a fixed-amount payment link.",
      inputSchema: PaymentLinkInput,
      _meta: appOnlyMeta,
    },
    (args) =>
      attempt("Creating the payment link", async () => {
        const link = toPaymentLink(await airwallex.post("/api/v1/pa/payment_links/create", args));
        return result(`Payment link created: ${link.url}`, { link });
      }),
  );

  registerAppTool(
    server,
    "list_beneficiaries",
    {
      description: "List saved beneficiaries.",
      inputSchema: EmptyInput,
      _meta: appOnlyMeta,
    },
    () =>
      attempt("Loading beneficiaries", async () => {
        const beneficiaries = toBeneficiaries(
          await airwallex.get("/api/v1/beneficiaries?page_size=100"),
        );
        return result(`${beneficiaries.length} beneficiaries`, { beneficiaries });
      }),
  );

  registerAppTool(
    server,
    "create_transfer",
    {
      description: "Send a transfer to a saved beneficiary.",
      inputSchema: TransferInput,
      _meta: appOnlyMeta,
    },
    (args) =>
      attempt("Sending the transfer", async () => {
        const transfer = toTransfer(await airwallex.post("/api/v1/transfers/create", args));
        return result(`Transfer ${transfer.short_reference_id} ${transfer.status}`, { transfer });
      }),
  );
}

export function createServer(airwallex: AirwallexClient, appHtml: string): McpServer {
  const server = new McpServer({ name: "airwallex-sandbox-apps", version: "0.1.0" });

  registerWidgets(server, airwallex);
  registerInvoiceGuard(server, airwallex);
  registerActions(server, airwallex);

  registerAppResource(
    server,
    "Airwallex sandbox widgets",
    UI_URI,
    { mimeType: RESOURCE_MIME_TYPE, _meta: widgetMeta },
    async () => ({
      contents: [{ uri: UI_URI, mimeType: RESOURCE_MIME_TYPE, text: appHtml, _meta: widgetMeta }],
    }),
  );

  return server;
}
