import { listRecipients, toBeneficiaryDto } from "../../server/beneficiaries";
import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { num, obj, str } from "../../server/read";
import { EmptyInput } from "../../server/validation";
import { ShowTransferInput, TransferInput } from "./schema";
import { PAYOUT_VIEW, type PayoutPayload, type TransferDto } from "./types";

export function toTransfer(raw: unknown): TransferDto {
  const t = obj(raw);
  return {
    id: str(t.id),
    short_reference_id: str(t.short_reference_id),
    status: str(t.status),
    transfer_amount: num(t.transfer_amount) || num(t.amount_beneficiary_receives),
    transfer_currency: str(t.transfer_currency),
    source_amount: num(t.source_amount) || num(t.amount_payer_pays),
    source_currency: str(t.source_currency),
    fee: num(t.fee_amount) || num(t.fee),
  };
}

export const payout: Feature = {
  name: "payout",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_transfer_form",
      title: "Open payout form",
      operation: "Opening the payout form",
      description:
        "Open a form to send an Airwallex sandbox transfer to a saved beneficiary. Pre-fill what the user said. Nothing is sent until the user reviews and confirms in the form.",
      input: ShowTransferInput,
      run: async (prefill) =>
        widgetOnlyResult(
          "The payout form is open and filled in: reply in one short sentence and do not draw the payment details yourself. The user reviews and confirms in the widget.",
          {
            view: PAYOUT_VIEW,
            prefill,
          } satisfies PayoutPayload,
        ),
    });

    actionTool(server, {
      name: "list_beneficiaries",
      operation: "Loading beneficiaries",
      description: "List saved beneficiaries.",
      input: EmptyInput,
      async run() {
        const beneficiaries = (await listRecipients(airwallex)).map(toBeneficiaryDto);
        return result(`${beneficiaries.length} beneficiaries`, { beneficiaries });
      },
    });

    actionTool(server, {
      name: "create_transfer",
      operation: "Sending the transfer",
      description: "Send a transfer to a saved beneficiary.",
      input: TransferInput,
      async run(args) {
        const transfer = toTransfer(await airwallex.post("/api/v1/transfers/create", args));
        return result(`Transfer ${transfer.short_reference_id} ${transfer.status}`, { transfer });
      },
    });
  },
};
