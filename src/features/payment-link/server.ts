import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { num, obj, str } from "../../server/read";
import { httpsUrl } from "../https-url";
import { PaymentLinkIdInput, PaymentLinkInput, ShowPaymentLinkInput } from "./schema";
import { PAYMENT_LINK_VIEW, type PaymentLinkDto, type PaymentLinkPayload } from "./types";

export function toPaymentLink(raw: unknown): PaymentLinkDto {
  const l = obj(raw);
  return {
    id: str(l.id),
    url: httpsUrl(str(l.url)),
    title: str(l.title),
    amount: num(l.amount),
    currency: str(l.currency),
    reusable: l.reusable === true,
    status: str(l.status),
    paid_count: num(l.successful_payment_intent_count),
  };
}

export const paymentLink: Feature = {
  name: "payment-link",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_payment_link_form",
      title: "Open payment link creator",
      operation: "Opening the payment link form",
      description:
        "Open a form to create an Airwallex sandbox payment link. Pre-fill title, amount and currency if the user gave them. The user creates the link in the form.",
      input: ShowPaymentLinkInput,
      run: async (prefill) =>
        widgetOnlyResult(
          "The payment link form is open and filled in: reply in one short sentence and do not draw the link details yourself. The user creates the link in the widget.",
          {
            view: PAYMENT_LINK_VIEW,
            prefill,
          } satisfies PaymentLinkPayload,
        ),
    });

    actionTool(server, {
      name: "create_payment_link",
      operation: "Creating the payment link",
      description: "Create a fixed-amount payment link.",
      input: PaymentLinkInput,
      async run(args) {
        const link = toPaymentLink(await airwallex.post("/api/v1/pa/payment_links/create", args));
        return result(`Payment link created: ${link.url}`, { link });
      },
    });

    actionTool(server, {
      name: "get_payment_link",
      operation: "Checking the payment link",
      description: "Read a payment link's status, so the widget can show when it's paid.",
      input: PaymentLinkIdInput,
      async run({ id }) {
        const link = toPaymentLink(await airwallex.get(`/api/v1/pa/payment_links/${id}`));
        return result(`Payment link is ${link.status}`, { link });
      },
    });
  },
};
