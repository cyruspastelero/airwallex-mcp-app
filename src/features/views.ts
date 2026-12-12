/** Every feature's widget half. Keep in step with server.ts. */
import type { View } from "../ui/view";
import { addPayeeView } from "./add-payee/view";
import { balancesView } from "./balances/view";
import { bulkPayoutsView } from "./bulk-payouts/view";
import { cashFlowView } from "./cash-flow/view";
import { fxView } from "./fx/view";
import { invoiceBuilderView, invoiceListView } from "./invoice-builder/view";
import { invoiceGuardView } from "./invoice-guard/view";
import { paymentLinkView } from "./payment-link/view";
import { paymentsView } from "./payments/view";
import { payoutView } from "./payout/view";
import { receiveMoneyView } from "./receive-money/view";
import { spendView } from "./spend/view";
import { plansView } from "./subscriptions/view";
import { transferTrackerView } from "./transfer-tracker/view";
import { virtualCardView } from "./virtual-card/view";

// Each view narrows its own payload; the router only knows `view` ids.
export const views: View<never>[] = [
  balancesView,
  fxView,
  paymentLinkView,
  payoutView,
  invoiceGuardView,
  transferTrackerView,
  virtualCardView,
  cashFlowView,
  bulkPayoutsView,
  invoiceBuilderView,
  invoiceListView,
  plansView,
  paymentsView,
  addPayeeView,
  receiveMoneyView,
  spendView,
];
