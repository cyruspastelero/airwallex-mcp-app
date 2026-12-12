import { type Feature, widgetOnlyResult, widgetTool } from "../../server/kit";
import { log } from "../../server/log";
import { items, str } from "../../server/read";
import { EmptyInput } from "../../server/validation";
import { mapItems, newestFirst, section, toBill, toCardExpense, toVendor } from "./map";
import { SPEND_VIEW, type SpendPayload } from "./types";

export const spend: Feature = {
  name: "spend",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_spend",
      title: "Show Spend",
      operation: "Loading Spend",
      description:
        "Show the sandbox account's Spend data in tabs: bills, vendors and card expenses. Read-only.",
      input: EmptyInput,
      async run() {
        const vendors = await section(
          async () => mapItems(await airwallex.get("/api/v1/spend/vendors?page_size=50"), toVendor),
          "vendors",
        );
        const names = new Map(vendors.items.map((v) => [v.id, v.name]));
        const [bills, expenses] = await Promise.all([
          section(
            async () =>
              newestFirst(
                mapItems(await airwallex.get("/api/v1/spend/bills?page_size=50"), (b) => toBill(b, names)),
                (b) => b.due_date,
              ),
            "bills",
          ),
          section(async () => {
            const cards = await cardNames();
            const raw = await airwallex.get("/api/v1/spend/expenses?page_size=50");
            return newestFirst(
              mapItems(raw, (e) => toCardExpense(e, cards)),
              (e) => e.date,
            );
          }, "card expenses"),
        ]);
        const payload: SpendPayload = { view: SPEND_VIEW, bills, vendors, expenses };
        return widgetOnlyResult(
          `The Spend widget is open: ${bills.items.length} bills, ${vendors.items.length} vendors, ${expenses.items.length} card expenses. Reply in one short sentence and do not list or tabulate them yourself; the user can browse them in the widget.`,
          payload as unknown as Record<string, unknown>,
        );
      },
    });

    /** Card names are a nice-to-have on the expenses tab, so a failure here is not fatal. */
    async function cardNames(): Promise<Map<string, string>> {
      try {
        const raw = await airwallex.get("/api/v1/issuing/cards?page_size=100");
        return new Map(
          items(raw).map((c) => [
            str(c.card_id),
            str(c.nick_name) || `Card ending ${str(c.card_number).slice(-4)}`,
          ]),
        );
      } catch (error: unknown) {
        log.warn("Loading card names failed", {
          message: error instanceof Error ? error.message : "Unexpected error",
        });
        return new Map();
      }
    }
  },
};
