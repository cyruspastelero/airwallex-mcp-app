import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import type { AirwallexClient } from "./airwallex";
import {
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
  ShowFxInput,
  ShowPaymentLinkInput,
  ShowTransferInput,
  TransferInput,
} from "./schemas";

export const UI_URI = "ui://airwallex/app.html";

type View = "balances" | "fx" | "payment_link" | "transfer";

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
  registerActions(server, airwallex);

  registerAppResource(
    server,
    "Airwallex sandbox widgets",
    UI_URI,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => ({
      contents: [{ uri: UI_URI, mimeType: RESOURCE_MIME_TYPE, text: appHtml }],
    }),
  );

  return server;
}
