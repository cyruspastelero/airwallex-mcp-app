import type { BalanceDto } from "../../server/schemas";
import { callTool, errorMessage } from "../bridge";
import { errorBox, h, header, money, mount } from "../dom";

export function renderBalances(root: HTMLElement, balances: BalanceDto[]): void {
  const refresh = h("button", { type: "button", class: "secondary" }, "Refresh");
  refresh.addEventListener("click", async () => {
    refresh.setAttribute("disabled", "");
    refresh.textContent = "Refreshing…";
    try {
      const data = await callTool<{ balances: BalanceDto[] }>("show_balances", {});
      renderBalances(root, data.balances);
    } catch (error: unknown) {
      root.append(errorBox(errorMessage(error)));
      refresh.removeAttribute("disabled");
      refresh.textContent = "Refresh";
    }
  });

  const nonZero = balances.filter((b) => b.total !== 0 || b.pending !== 0);
  const shown = nonZero.length > 0 ? nonZero : balances;

  const cards =
    shown.length === 0
      ? h("p", { class: "muted" }, "No balances yet. Add funds in the sandbox to see them here.")
      : h(
          "div",
          { class: "grid" },
          ...shown.map((b) =>
            h(
              "article",
              { class: "card" },
              h("p", { class: "label" }, b.currency),
              h("p", { class: "amount" }, money(b.available, b.currency)),
              h(
                "p",
                { class: "muted small" },
                `Pending ${money(b.pending, b.currency)} · Total ${money(b.total, b.currency)}`,
              ),
            ),
          ),
        );

  const hidden = balances.length - shown.length;
  mount(
    root,
    header("Wallet balances", "Available now, per currency"),
    cards,
    h(
      "footer",
      { class: "row" },
      h("span", { class: "muted small" }, hidden > 0 ? `${hidden} empty currencies hidden` : ""),
      refresh,
    ),
  );
}
