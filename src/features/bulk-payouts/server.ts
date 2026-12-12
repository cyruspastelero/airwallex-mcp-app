import { listRecipients } from "../../server/beneficiaries";
import { type Feature, widgetOnlyResult, widgetTool } from "../../server/kit";
import { checkRows } from "./check";
import { BulkInput } from "./schema";
import { BULK_VIEW, type BulkPayload, REVIEW_BULK_TOOL } from "./types";

export const bulkPayouts: Feature = {
  name: "bulk-payouts",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: REVIEW_BULK_TOOL,
      title: "Review a batch of payouts",
      operation: "Checking the batch",
      description:
        "Use when the user pastes a list or spreadsheet of people or suppliers to pay. Pass every row as written. The widget matches each row to a saved Airwallex sandbox recipient, flags problems, lets the user fix amounts, and pays only the rows they approve. This tool never moves money.",
      input: BulkInput,
      async run({ rows }) {
        const checked = checkRows(rows, await listRecipients(airwallex));
        const flagged = checked.filter((r) => r.problem).length;
        return widgetOnlyResult(
          `${checked.length} rows: ${checked.length - flagged} ready, ${flagged} need attention. The table shows them; reply in one short sentence and let the user approve in the widget.`,
          { view: BULK_VIEW, rows: checked } satisfies BulkPayload,
        );
      },
    });
  },
};
