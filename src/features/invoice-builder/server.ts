import type { AirwallexClient } from "../../server/airwallex";
import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { items, obj, str } from "../../server/read";
import { matchCustomer } from "./logic";
import { toBillingCustomer, toInvoice, toInvoiceSummary } from "./map";
import {
  CreateCustomerInput,
  CreateDraftInput,
  InvoiceId,
  InvoiceIdInput,
  ShowInvoiceBuilderInput,
  ShowInvoicesInput,
} from "./schema";
import {
  type BillingCustomerDto,
  INVOICE_BUILDER_VIEW,
  INVOICE_LIST_VIEW,
  type InvoiceBuilderPayload,
  type InvoiceDto,
  type InvoiceListPayload,
} from "./types";

/** The invoice with its lines and payment transactions, as the widget draws it. */
export async function loadInvoice(airwallex: AirwallexClient, id: string): Promise<InvoiceDto> {
  const [invoice, lines, transactions] = await Promise.all([
    airwallex.get(`/api/v1/invoices/${id}`),
    airwallex.get(`/api/v1/invoices/${id}/line_items?page_size=100`),
    airwallex.get(`/api/v1/billing_transactions?invoice_id=${id}&page_size=50`),
  ]);
  return toInvoice(invoice, lines, transactions);
}

async function listCustomers(airwallex: AirwallexClient): Promise<BillingCustomerDto[]> {
  return items(await airwallex.get("/api/v1/billing_customers?page_size=100")).map(toBillingCustomer);
}

const describe = (i: InvoiceDto): string => `${i.number || i.id} is ${i.status}`;

export const invoiceBuilder: Feature = {
  name: "invoice-builder",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_invoice_builder",
      title: "Show the invoice builder",
      operation: "Opening the invoice builder",
      description:
        "Open the Airwallex sandbox invoice builder, pre-filled with the customer (name or email), currency and line items the user mentioned. The user creates, finalizes, and marks invoices paid or void in the widget.",
      input: ShowInvoiceBuilderInput,
      async run({ customer, currency, lines }) {
        const customers = await listCustomers(airwallex);
        const match = matchCustomer(customers, customer);
        const payload: InvoiceBuilderPayload = {
          view: INVOICE_BUILDER_VIEW,
          customers,
          customer: match,
          currency: currency ?? "USD",
          lines: lines ?? [],
          invoice: null,
        };
        const note = lines?.length
          ? ` with ${lines.length} line${lines.length === 1 ? "" : "s"} filled in`
          : "";
        return widgetOnlyResult(
          `The invoice builder is open${note}: reply in one short sentence and do not list the lines or customers yourself. The user creates the draft in the widget.`,
          payload as unknown as Record<string, unknown>,
        );
      },
    });

    widgetTool(server, {
      name: "show_invoices",
      title: "Show recent invoices",
      operation: "Loading invoices",
      description:
        "Show the sandbox's recent billing invoices. Clicking one opens it in the invoice builder.",
      input: ShowInvoicesInput,
      async run() {
        const invoices = items(await airwallex.get("/api/v1/invoices?page_size=20")).map(toInvoiceSummary);
        const payload: InvoiceListPayload = { view: INVOICE_LIST_VIEW, invoices };
        return widgetOnlyResult(
          `The invoice list is open with ${invoices.length} invoices: reply in one short sentence and do not list them yourself.`,
          payload as unknown as Record<string, unknown>,
        );
      },
    });

    actionTool(server, {
      name: "create_billing_customer",
      operation: "Creating the billing customer",
      description: "Create a billing customer (name and email) for an invoice.",
      input: CreateCustomerInput,
      async run({ request_id, name, email }) {
        const created = obj(
          await airwallex.post("/api/v1/billing_customers/create", {
            request_id,
            name,
            email,
            type: "INDIVIDUAL",
          }),
        );
        const customer = toBillingCustomer(created);
        return result(`Created billing customer ${customer.name}`, { customer });
      },
    });

    actionTool(server, {
      name: "create_draft_invoice",
      operation: "Creating the draft invoice",
      description:
        "Create a DRAFT invoice with its line items. Nothing is sent to the customer until it is finalized.",
      input: CreateDraftInput,
      async run({ request_id, customer_id, currency, due_in_days, lines }) {
        const created = obj(
          await airwallex.post("/api/v1/invoices/create", {
            request_id,
            billing_customer_id: customer_id,
            currency,
            collection_method: "CHARGE_ON_CHECKOUT",
            days_until_due: due_in_days,
          }),
        );
        const parsedId = InvoiceId.safeParse(str(created.id));
        if (!parsedId.success)
          throw new Error("Creating the draft invoice failed: Airwallex returned an unexpected invoice id");
        const id = parsedId.data;
        try {
          await airwallex.post(`/api/v1/invoices/${id}/add_line_items`, {
            request_id: `${request_id}-lines`,
            line_items: lines.map((l) => ({
              description: l.description,
              quantity: l.quantity,
              price: {
                pricing_model: "PER_UNIT",
                unit_amount: l.unit_amount,
                product: { name: l.description },
              },
            })),
          });
        } catch (error: unknown) {
          const why = error instanceof Error ? error.message : "Unexpected error";
          throw new Error(`The draft ${id} was created but its lines were not added. ${why}`);
        }
        const invoice = await loadInvoice(airwallex, id);
        return result(`Created draft ${describe(invoice)}`, { invoice });
      },
    });

    actionTool(server, {
      name: "get_invoice",
      operation: "Loading the invoice",
      description: "Load one invoice with its lines and payment transactions.",
      input: InvoiceIdInput,
      async run({ invoice_id }) {
        const invoice = await loadInvoice(airwallex, invoice_id);
        return result(`Loaded ${describe(invoice)}`, { invoice });
      },
    });

    const step = (name: string, operation: string, description: string, action: string): void =>
      actionTool(server, {
        name,
        operation,
        description,
        input: InvoiceIdInput,
        async run({ invoice_id }) {
          await airwallex.post(`/api/v1/invoices/${invoice_id}/${action}`, {});
          const invoice = await loadInvoice(airwallex, invoice_id);
          return result(`Invoice ${describe(invoice)}`, { invoice });
        },
      });

    step(
      "finalize_invoice",
      "Finalizing the invoice",
      "Finalize a DRAFT invoice so the customer can pay it.",
      "finalize",
    );
    step(
      "mark_invoice_paid",
      "Marking the invoice paid",
      "Mark a finalized invoice as paid outside Airwallex.",
      "mark_as_paid",
    );
    step(
      "void_invoice",
      "Voiding the invoice",
      "Void a finalized, unpaid invoice. This cannot be undone.",
      "void",
    );
  },
};
