import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { items, obj, type Raw } from "../../server/read";
import { challengeBody, dueIn, toCustomer, toDispute, toPayments, toRefund } from "./map";
import {
  AcceptDisputeInput,
  ChallengeDisputeInput,
  CreateRefundInput,
  DisputeIdInput,
  EmptyListInput,
  ListPaymentsInput,
  PaymentIdInput,
  ResolveDisputeInput,
  ShowPaymentsInput,
  SimulateDisputeInput,
} from "./schema";
import { PAYMENTS_VIEW, type PaymentsPayload, SHOW_PAYMENTS_TOOL } from "./types";

const PAGE = "page_size=20";
const DISPUTE = "/api/v1/pa/payment_disputes";
const SIMULATE = "/api/v1/simulation/pa/payment_disputes";

export const payments: Feature = {
  name: "payments",
  register(server, { airwallex }) {
    const loadPayments = async (status?: string) =>
      toPayments(
        await airwallex.get(`/api/v1/pa/payment_intents?${PAGE}${status ? `&status=${status}` : ""}`),
      );

    widgetTool(server, {
      name: SHOW_PAYMENTS_TOOL,
      title: "Show payments",
      operation: "Loading payments",
      description:
        "Show recent customer payments (payment intents) in the Airwallex sandbox, with refunds, disputes and payment customers. Optionally filter by status. Read-only: refunds and dispute answers happen on the user's click in the widget.",
      input: ShowPaymentsInput,
      async run({ status }) {
        const list = await loadPayments(status);
        return widgetOnlyResult(
          `The payments widget is open with ${list.length} recent payments: reply in one short sentence and do not list the payments yourself. The user refunds or handles disputes in the widget.`,
          { view: PAYMENTS_VIEW, payments: list, status: status ?? "" } satisfies PaymentsPayload,
        );
      },
    });

    actionTool(server, {
      name: "payments_list",
      operation: "Loading payments",
      description: "Widget only: list recent payments, optionally by status.",
      input: ListPaymentsInput,
      run: async ({ status }) => result("Loaded payments.", { payments: await loadPayments(status) }),
    });

    actionTool(server, {
      name: "payments_refunds",
      operation: "Loading refunds",
      description: "Widget only: list the refunds of one payment.",
      input: PaymentIdInput,
      async run({ payment_intent_id }) {
        const raw = await airwallex.get(`/api/v1/pa/refunds?payment_intent_id=${payment_intent_id}&${PAGE}`);
        return result("Loaded refunds.", { refunds: items(raw).map(toRefund) });
      },
    });

    actionTool(server, {
      name: "payments_refund_create",
      operation: "Creating the refund",
      description: "Widget only: refund a payment, in full (no amount) or in part.",
      input: CreateRefundInput,
      async run({ request_id, payment_intent_id, amount, reason }) {
        const body: Raw = { request_id, payment_intent_id };
        if (amount !== undefined) body.amount = amount;
        if (reason) body.reason = reason;
        const refund = toRefund(obj(await airwallex.post("/api/v1/pa/refunds/create", body)));
        return result(`Refund ${refund.id} is ${refund.status}.`, { refund });
      },
    });

    actionTool(server, {
      name: "payments_disputes",
      operation: "Loading disputes",
      description: "Widget only: list payment disputes.",
      input: EmptyListInput,
      async run() {
        const raw = await airwallex.get(`${DISPUTE}?${PAGE}`);
        return result("Loaded disputes.", { disputes: items(raw).map(toDispute) });
      },
    });

    actionTool(server, {
      name: "payments_dispute_accept",
      operation: "Accepting the dispute",
      description: "Widget only: accept a dispute (the customer wins).",
      input: AcceptDisputeInput,
      async run({ request_id, dispute_id }) {
        const raw = await airwallex.post(`${DISPUTE}/${dispute_id}/accept`, { request_id, reason: "OTHERS" });
        return result("Dispute accepted.", { dispute: toDispute(obj(raw)) });
      },
    });

    actionTool(server, {
      name: "payments_dispute_challenge",
      operation: "Challenging the dispute",
      description: "Widget only: challenge a chargeback with a short evidence note.",
      input: ChallengeDisputeInput,
      async run({ dispute_id, ...input }) {
        const raw = await airwallex.post(`${DISPUTE}/${dispute_id}/challenge`, challengeBody(input));
        return result("Dispute challenged.", { dispute: toDispute(obj(raw)) });
      },
    });

    actionTool(server, {
      name: "payments_sim_dispute",
      operation: "Raising a test dispute",
      description: "Widget only, sandbox: raise a test chargeback on a succeeded payment.",
      input: SimulateDisputeInput,
      async run({ payment_intent_id, reason_code }) {
        const raw = await airwallex.post(`${SIMULATE}/create`, {
          payment_intent_id,
          reason_code,
          stage: "CHARGEBACK",
          due_at: dueIn(14),
          comment: "Sandbox test dispute",
        });
        return result("Test dispute raised.", { dispute: toDispute(obj(raw)) });
      },
    });

    actionTool(server, {
      name: "payments_sim_escalate",
      operation: "Escalating the test dispute",
      description: "Widget only, sandbox: the bank rejects the challenge and escalates.",
      input: DisputeIdInput,
      async run({ dispute_id }) {
        const raw = await airwallex.post(`${SIMULATE}/${dispute_id}/escalate`, {
          due_at: dueIn(14),
          comment: "Sandbox: the bank rejected the evidence",
        });
        return result("Test dispute escalated.", { dispute: toDispute(obj(raw)) });
      },
    });

    actionTool(server, {
      name: "payments_sim_resolve",
      operation: "Deciding the test dispute",
      description: "Widget only, sandbox: decide a test dispute for the merchant or the customer.",
      input: ResolveDisputeInput,
      async run({ dispute_id, in_favor_of }) {
        const raw = await airwallex.post(`${SIMULATE}/${dispute_id}/resolve`, {
          in_favor_of,
          comment: "Sandbox decision",
        });
        return result("Test dispute decided.", { dispute: toDispute(obj(raw)) });
      },
    });

    actionTool(server, {
      name: "payments_customers",
      operation: "Loading payment customers",
      description: "Widget only: list payment customers.",
      input: EmptyListInput,
      async run() {
        const raw = await airwallex.get(`/api/v1/pa/customers?${PAGE}`);
        return widgetOnlyResult("Loaded customers.", { customers: items(raw).map(toCustomer) });
      },
    });
  },
};
