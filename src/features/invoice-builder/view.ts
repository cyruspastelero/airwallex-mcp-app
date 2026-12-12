import type { View } from "../../ui/view";
import {
  INVOICE_BUILDER_VIEW,
  INVOICE_LIST_VIEW,
  type InvoiceBuilderPayload,
  type InvoiceListPayload,
} from "./types";
import { renderInvoice } from "./view-detail";
import { renderBuilder } from "./view-form";
import { renderInvoiceList } from "./view-list";
import "./view.css";

export { renderInvoice };

export const invoiceBuilderView: View<InvoiceBuilderPayload> = {
  id: INVOICE_BUILDER_VIEW,
  render: renderBuilder,
};

export const invoiceListView: View<InvoiceListPayload> = {
  id: INVOICE_LIST_VIEW,
  render: (root, payload) => renderInvoiceList(root, payload.invoices),
};
