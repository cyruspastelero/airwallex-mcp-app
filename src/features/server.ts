/**
 * Every feature's server half. To add a widget, run `npm run new:feature <name>`
 * or see docs/adding-a-widget.md; it adds one line here and one in views.ts.
 */
import type { Feature } from "../server/kit";
import { balances } from "./balances/server";
import { fx } from "./fx/server";
import { invoiceGuard } from "./invoice-guard/server";
import { paymentLink } from "./payment-link/server";
import { payout } from "./payout/server";

export const features: Feature[] = [balances, fx, paymentLink, payout, invoiceGuard];
