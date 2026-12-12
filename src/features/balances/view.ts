import { callTool, errorMessage } from "../../ui/bridge";
import { busy, currencyName, errorBox, figure, flag, h, mount, timeNow, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import "./view.css";
import { BALANCES_VIEW, type BalanceDto, type BalancesPayload } from "./types";

function row(b: BalanceDto): HTMLElement {
  return h(
    "li",
    { class: "currency" },
    flag(b.currency),
    h("span", { class: "code" }, b.currency),
    h(
      "span",
      { class: "value num" },
      `${figure(b.available, b.currency)} ${b.currency}`,
      b.pending !== 0 ? h("small", {}, `${figure(b.pending, b.currency)} pending`) : null,
    ),
    h("span", { class: "name" }, currencyName(b.currency)),
  );
}

/** The title bar, with the business name as a quiet line under the heading. */
function heading(business: string, ...aside: HTMLElement[]): HTMLElement {
  const bar = title("Available balances", ...aside);
  if (business) bar.querySelector("h1")?.append(h("small", { class: "subtitle" }, business));
  return bar;
}

export function renderBalances(root: HTMLElement, balances: BalanceDto[], business = ""): void {
  const refresh = h("button", { type: "button", class: "btn link" }, "Refresh");
  const updated = h("span", {}, `Updated ${timeNow()}`);
  const problem = h("div", {});

  refresh.addEventListener("click", async () => {
    busy(refresh, "Refreshing…");
    problem.replaceChildren();
    try {
      const data = await callTool<{ balances: BalanceDto[] }>("refresh_balances", {});
      renderBalances(root, data.balances, business);
    } catch (error: unknown) {
      busy(refresh, null);
      problem.replaceChildren(errorBox(`Couldn't refresh. ${errorMessage(error)}`));
    }
  });

  const held = balances.filter((b) => b.total !== 0 || b.pending !== 0);
  const empty = balances.length - held.length;

  const body =
    held.length === 0
      ? h(
          "p",
          { class: "hint" },
          "No money in this account yet. Add funds in the Airwallex sandbox, then refresh.",
        )
      : h("ul", { class: "ledger", "aria-label": "Available balance per currency" }, ...held.map(row));

  mount(
    root,
    heading(business, updated, refresh),
    body,
    empty > 0
      ? h(
          "p",
          { class: "foot" },
          `${empty} other ${empty === 1 ? "currency has" : "currencies have"} no balance.`,
        )
      : null,
    problem,
  );
}

export const balancesView: View<BalancesPayload> = {
  id: BALANCES_VIEW,
  render: (root, payload) => renderBalances(root, payload.balances, payload.business),
};
