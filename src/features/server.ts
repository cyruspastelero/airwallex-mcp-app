/**
 * Every feature's server half. To add a widget, run `npm run new:feature <name>`
 * or see docs/adding-a-widget.md; it adds one line here and one in views.ts.
 */
import type { Feature } from "../server/kit";
import { addPayee } from "./add-payee/server";
import { balances } from "./balances/server";
import { bulkPayouts } from "./bulk-payouts/server";
import { cashFlow } from "./cash-flow/server";
import { fx } from "./fx/server";
import { invoiceBuilder } from "./invoice-builder/server";
import { invoiceGuard } from "./invoice-guard/server";
import { paymentLink } from "./payment-link/server";
import { payments } from "./payments/server";
import { payout } from "./payout/server";
import { receiveMoney } from "./receive-money/server";
import { spend } from "./spend/server";
import { subscriptions } from "./subscriptions/server";
import { transferTracker } from "./transfer-tracker/server";
import { virtualCard } from "./virtual-card/server";

export const features: Feature[] = [
  balances,
  fx,
  paymentLink,
  payout,
  invoiceGuard,
  transferTracker,
  virtualCard,
  cashFlow,
  bulkPayouts,
  invoiceBuilder,
  subscriptions,
  payments,
  addPayee,
  receiveMoney,
  spend,
];
