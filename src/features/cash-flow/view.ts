import { askModel, callTool, displayModeButton, errorMessage } from "../../ui/bridge";
import { currencySelect, errorBox, h, money, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import { type Bucket, bucketize, totals } from "./buckets";
import { CASH_FLOW_VIEW, type CashFlowPayload, type CashFlowRange } from "./types";
import "./view.css";

const SVG = "http://www.w3.org/2000/svg";
const W = 640;
const H = 220;
const MID = 100;
const RANGE_LABEL: Record<CashFlowRange, string> = { "24h": "24 hours", "7d": "7 days", "28d": "28 days" };

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function chart(
  buckets: Bucket[],
  currency: string,
  selected: number,
  onPick: (i: number) => void,
): SVGSVGElement {
  const peak = Math.max(1, ...buckets.map((b) => Math.max(b.moneyIn, b.moneyOut)));
  const slot = W / buckets.length;
  const bar = Math.max(3, Math.min(28, slot * 0.6));
  const labelEvery = Math.ceil(buckets.length / 7);
  const root = svg("svg", {
    viewBox: `0 0 ${W} ${H}`,
    class: "flow",
    role: "group",
    "aria-label": `Money in and out, ${currency}`,
  });
  root.append(svg("line", { x1: 0, x2: W, y1: MID, y2: MID, class: "axis" }));
  buckets.forEach((b, i) => {
    const x = i * slot + (slot - bar) / 2;
    const up = (b.moneyIn / peak) * (MID - 8);
    const down = (b.moneyOut / peak) * (MID - 28);
    const g = svg("g", {
      class: `bucket${i === selected ? " on" : ""}${b.entries.length ? "" : " empty"}`,
      tabindex: 0,
      role: "button",
    });
    g.setAttribute(
      "aria-label",
      `${b.label}: ${money(b.moneyIn, currency)} in, ${money(b.moneyOut, currency)} out`,
    );
    g.append(svg("rect", { x: i * slot, y: 0, width: slot, height: H - 20, class: "hit" }));
    if (up > 0)
      g.append(
        svg("rect", { x, y: MID - Math.max(up, 2), width: bar, height: Math.max(up, 2), rx: 3, class: "in" }),
      );
    if (down > 0)
      g.append(svg("rect", { x, y: MID, width: bar, height: Math.max(down, 2), rx: 3, class: "out" }));
    if (i % labelEvery === 0 || i === buckets.length - 1) {
      const t = svg("text", { x: i * slot + slot / 2, y: H - 4, "text-anchor": "middle", class: "tick" });
      t.textContent = b.label;
      g.append(t);
    }
    g.addEventListener("click", () => onPick(i));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onPick(i);
      }
    });
    root.append(g);
  });
  return root;
}

function detail(b: Bucket | undefined, currency: string, range: CashFlowRange): HTMLElement {
  if (!b || b.entries.length === 0)
    return h("p", { class: "hint" }, "Pick a bar with activity to see what moved.");
  const ask = h("button", { type: "button", class: "btn" }, "Ask about this");
  ask.addEventListener("click", () => {
    const lines = b.entries
      .slice(0, 8)
      .map((e) => `- ${e.description || e.type}: ${money(e.amount, currency)}`)
      .join("\n");
    askModel(
      `In my Airwallex sandbox ${currency} balance, ${range === "24h" ? "at" : "on"} ${b.label} there were ${b.entries.length} entries (${money(b.moneyIn, currency)} in, ${money(b.moneyOut, currency)} out):\n${lines}\nWhat stands out, and is anything unusual?`,
    ).catch(() => {
      // ChatGPT refuses new messages while it is still replying; let the user try again.
      ask.textContent = "Couldn't send. Try again";
      setTimeout(() => {
        ask.textContent = "Ask about this";
      }, 4000);
    });
  });
  return h(
    "div",
    { class: "picked" },
    h("div", { class: "picked-head" }, h("strong", {}, b.label), ask),
    h(
      "ul",
      { class: "entries" },
      ...b.entries.map((e) =>
        h(
          "li",
          {},
          h("span", {}, e.description || e.type),
          h("span", { class: `num ${e.amount < 0 ? "" : "plus"}` }, money(e.amount, currency)),
        ),
      ),
    ),
  );
}

export function renderCashFlow(root: HTMLElement, data: CashFlowPayload): void {
  const buckets = bucketize(data.entries, data.range, new Date(data.until));
  const sum = totals(buckets);
  let selected = buckets.map((b) => b.entries.length > 0).lastIndexOf(true);
  const chartBox = h("div", { class: "chart" });
  const detailBox = h("div", {});
  const problem = h("div", {});

  const draw = (): void => {
    chartBox.replaceChildren(
      chart(buckets, data.currency, selected, (i) => {
        selected = i;
        draw();
      }),
    );
    detailBox.replaceChildren(detail(buckets[selected], data.currency, data.range));
  };

  const reload = async (currency: string, range: CashFlowRange): Promise<void> => {
    problem.replaceChildren();
    root.setAttribute("aria-busy", "true");
    try {
      renderCashFlow(root, await callTool<CashFlowPayload>("load_cash_flow", { currency, range }));
    } catch (error: unknown) {
      problem.replaceChildren(errorBox(errorMessage(error)));
    } finally {
      root.removeAttribute("aria-busy");
    }
  };

  const ranges = h(
    "div",
    { class: "seg", role: "group", "aria-label": "Range" },
    ...(Object.keys(RANGE_LABEL) as CashFlowRange[]).map((r) => {
      const b = h("button", { type: "button", "aria-pressed": String(r === data.range) }, RANGE_LABEL[r]);
      b.addEventListener("click", () => void reload(data.currency, r));
      return b;
    }),
  );
  const currency = currencySelect("currency", data.currency, "Currency", "code");
  currency.addEventListener("change", () => void reload(currency.value, data.range));

  mount(
    root,
    title(`Cash flow`, displayModeButton("fullscreen", "Full screen")),
    h("div", { class: "tools" }, currency, ranges),
    h(
      "dl",
      { class: "stats" },
      h(
        "div",
        {},
        h("dt", {}, "Money in"),
        h("dd", { class: "num plus" }, money(sum.moneyIn, data.currency)),
      ),
      h("div", {}, h("dt", {}, "Money out"), h("dd", { class: "num" }, money(sum.moneyOut, data.currency))),
      h(
        "div",
        {},
        h("dt", {}, "Net"),
        h("dd", { class: "num" }, money(sum.moneyIn - sum.moneyOut, data.currency)),
      ),
    ),
    chartBox,
    detailBox,
    problem,
  );
  draw();
}

export const cashFlowView: View<CashFlowPayload> = {
  id: CASH_FLOW_VIEW,
  render: renderCashFlow,
};
