import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { num, obj, str } from "../../server/read";
import { EmptyInput } from "../../server/validation";
import { BALANCES_VIEW, type BalanceDto, type BalancesPayload } from "./types";

export function toBalances(raw: unknown): BalanceDto[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map(obj)
    .map((b) => ({
      currency: str(b.currency),
      available: num(b.available_amount),
      pending: num(b.pending_amount),
      total: num(b.total_amount),
    }))
    .filter((b) => b.currency !== "")
    .sort((a, b) => b.total - a.total || a.currency.localeCompare(b.currency));
}

export const balances: Feature = {
  name: "balances",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_balances",
      title: "Show Airwallex balances",
      operation: "Loading balances",
      description: "Show the Airwallex sandbox wallet balances per currency as an interactive dashboard.",
      input: EmptyInput,
      async run() {
        const all = toBalances(await airwallex.get("/api/v1/balances/current"));
        const held = all.filter((b) => b.total !== 0);
        // The figures go to the widget only, so the chat doesn't print them a second time.
        const text = held.length
          ? `The widget above shows the balances for ${held.length} currencies (${held.map((b) => b.currency).join(", ")}). Reply in one short sentence and don't list the amounts; the user can see them. If they later ask about a figure, call show_balances again.`
          : "The widget shows no balances yet.";
        return widgetOnlyResult(text, { view: BALANCES_VIEW, balances: all } satisfies BalancesPayload);
      },
    });

    // Refresh button. App-only, so its plain structuredContent never reaches the model, and it
    // works in hosts that drop `_meta` from results of tools the widget calls.
    actionTool(server, {
      name: "refresh_balances",
      operation: "Refreshing balances",
      description: "Reload the balances shown in the widget.",
      input: EmptyInput,
      async run() {
        const all = toBalances(await airwallex.get("/api/v1/balances/current"));
        return result("Balances refreshed.", { balances: all });
      },
    });
  },
};
