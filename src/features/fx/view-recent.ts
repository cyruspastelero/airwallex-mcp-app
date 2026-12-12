import { rateLabel, statusLabel } from "../../shared/format";
import { callTool, errorMessage } from "../../ui/bridge";
import { errorBox, h, money } from "../../ui/dom";
import type { RecentConversionDto } from "./types";

function row(c: RecentConversionDto): HTMLElement {
  return h(
    "li",
    {},
    h(
      "span",
      {},
      h("strong", {}, `${money(c.sell_amount, c.sell_currency)} → ${money(c.buy_amount, c.buy_currency)}`),
      h(
        "span",
        { class: "hint" },
        [
          c.created_at ? new Date(c.created_at).toLocaleString() : "",
          rateLabel(c.sell_amount, c.sell_currency, c.buy_amount, c.buy_currency),
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    ),
    h("span", { class: "hint" }, statusLabel(c.status || "unknown")),
  );
}

/** A collapsible list of past conversions. It loads the first time it is opened. */
export function recentConversions(): HTMLElement {
  const list = h("ul", { class: "recent" });
  const box = h("details", { class: "recent-box" }, h("summary", {}, "Recent conversions"), list);
  let loaded = false;
  box.addEventListener("toggle", async () => {
    if (!box.open || loaded) return;
    loaded = true;
    list.replaceChildren(h("li", { class: "hint" }, "Loading…"));
    try {
      const { conversions } = await callTool<{ conversions: RecentConversionDto[] }>(
        "list_recent_conversions",
        {},
      );
      list.replaceChildren(
        ...(conversions.length ? conversions.map(row) : [h("li", { class: "hint" }, "No conversions yet.")]),
      );
    } catch (error: unknown) {
      loaded = false;
      list.replaceChildren(errorBox(errorMessage(error)));
    }
  });
  return box;
}
