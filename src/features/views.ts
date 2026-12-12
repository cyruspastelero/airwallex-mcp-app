/** Every feature's widget half. Keep in step with server.ts. */
import type { View } from "../ui/view";
import { balancesView } from "./balances/view";
import { fxView } from "./fx/view";
import { invoiceGuardView } from "./invoice-guard/view";
import { paymentLinkView } from "./payment-link/view";
import { payoutView } from "./payout/view";

// Each view narrows its own payload; the router only knows `view` ids.
export const views: View<never>[] = [balancesView, fxView, paymentLinkView, payoutView, invoiceGuardView];
