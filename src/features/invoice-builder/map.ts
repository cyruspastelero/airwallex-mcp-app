/** Raw Airwallex JSON to the small DTOs the widget needs. */
import { items, num, obj, str } from "../../server/read";
import { httpsUrl } from "../https-url";
import type {
  BillingCustomerDto,
  InvoiceDto,
  InvoiceLineDto,
  InvoiceSummaryDto,
  InvoiceTransactionDto,
} from "./types";

export function toBillingCustomer(raw: unknown): BillingCustomerDto {
  const c = obj(raw);
  return { id: str(c.id), name: str(c.name) || str(c.nickname), email: str(c.email) };
}

export function toInvoiceLine(raw: unknown): InvoiceLineDto {
  const l = obj(raw);
  const price = obj(l.price);
  return {
    id: str(l.id),
    description: str(l.description) || str(obj(price.product).name) || str(l.label),
    quantity: num(l.quantity) || 1,
    unit_amount: num(price.unit_amount) || num(price.flat_amount),
    amount: num(l.amount),
  };
}

export function toTransaction(raw: unknown): InvoiceTransactionDto {
  const t = obj(raw);
  return {
    id: str(t.id),
    type: str(t.type),
    status: str(t.status),
    amount: num(t.amount),
    currency: str(t.currency),
    at: str(t.succeeded_at) || str(t.created_at),
  };
}

export function toInvoiceSummary(raw: unknown): InvoiceSummaryDto {
  const i = obj(raw);
  return {
    id: str(i.id),
    number: str(i.number),
    customer_name: str(obj(i.billing_customer).name) || str(obj(i.billing_customer).email),
    currency: str(i.currency),
    total: num(i.total_amount),
    status: str(i.status),
    payment_status: str(i.payment_status),
  };
}

export function toInvoice(rawInvoice: unknown, rawLines: unknown, rawTransactions: unknown): InvoiceDto {
  const i = obj(rawInvoice);
  const customer = obj(i.billing_customer);
  return {
    id: str(i.id),
    number: str(i.number),
    status: str(i.status),
    payment_status: str(i.payment_status),
    customer_id: str(i.billing_customer_id),
    customer_name: str(customer.name),
    customer_email: str(customer.email),
    currency: str(i.currency),
    total: num(i.total_amount),
    due_at: str(i.due_at),
    hosted_url: httpsUrl(str(i.hosted_url)),
    lines: items(rawLines).map(toInvoiceLine),
    transactions: items(rawTransactions).map(toTransaction),
  };
}
