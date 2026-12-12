import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { items, num, obj, str } from "../../server/read";
import { SimulateStepInput, TrackTransferInput, TransferIdInput } from "./schema";
import { TRACKER_VIEW, type TrackedTransferDto, type TrackerPayload } from "./types";

export function toTrackedTransfer(raw: unknown): TrackedTransferDto {
  const t = obj(raw);
  const beneficiary = obj(t.beneficiary);
  const bank = obj(beneficiary.bank_details);
  return {
    id: str(t.id),
    short_reference_id: str(t.short_reference_id),
    status: str(t.status),
    amount: num(t.transfer_amount) || num(t.amount_beneficiary_receives),
    currency: str(t.transfer_currency),
    recipient: str(beneficiary.company_name) || str(bank.account_name) || "the recipient",
    reference: str(t.reference),
    failure_reason: str(t.failure_reason),
    updated_at: str(t.updated_at) || str(t.last_updated_at),
  };
}

export const transferTracker: Feature = {
  name: "transfer-tracker",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "track_transfer",
      title: "Track a transfer",
      operation: "Loading the transfer",
      description:
        "Show a live tracker for an Airwallex sandbox transfer: Scheduled, Processing, Sent, Paid. It keeps updating on its own. Use when the user asks where a payment is, or wants to follow one they just sent.",
      input: TrackTransferInput,
      async run({ reference }) {
        const list = items(await airwallex.get("/api/v1/transfers?page_size=50")).map(toTrackedTransfer);
        const transfer = reference
          ? list.find((t) => t.short_reference_id.toUpperCase() === reference.trim().toUpperCase())
          : list[0];
        if (!transfer) {
          throw new Error(reference ? `No transfer with reference ${reference}` : "No transfers yet");
        }
        return widgetOnlyResult(
          `Tracking transfer ${transfer.short_reference_id}: currently ${transfer.status}. The widget updates by itself; reply in one short sentence.`,
          { view: TRACKER_VIEW, transfer } satisfies TrackerPayload,
        );
      },
    });

    actionTool(server, {
      name: "get_transfer",
      operation: "Checking the transfer",
      description: "Read the current status of a transfer for the tracker.",
      input: TransferIdInput,
      async run({ transfer_id }) {
        const transfer = toTrackedTransfer(await airwallex.get(`/api/v1/transfers/${transfer_id}`));
        return result(`Transfer ${transfer.short_reference_id} is ${transfer.status}`, { transfer });
      },
    });

    // Sandbox only: moves the transfer to its next status, as the bank would.
    actionTool(server, {
      name: "simulate_transfer_step",
      operation: "Simulating the bank's update",
      description: "Sandbox simulation: move a transfer to its next status.",
      input: SimulateStepInput,
      async run({ transfer_id, next_status }) {
        const body =
          next_status === "FAILED"
            ? { next_status, failure_type: "INVALID_ACCOUNT_NAME_OR_NUMBER" }
            : { next_status };
        const raw = await airwallex.post(`/api/v1/simulation/transfers/${transfer_id}/transition`, body);
        const transfer = toTrackedTransfer(raw);
        return result(`Transfer ${transfer.short_reference_id} is ${transfer.status}`, { transfer });
      },
    });
  },
};
