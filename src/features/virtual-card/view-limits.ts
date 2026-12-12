import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, errorBox, field, h, money } from "../../ui/dom";
import { buildLimits, intervalLabel, usedShare } from "./limits";
import {
  type CardDto,
  type CardLimitsDto,
  LIMIT_INTERVALS,
  type LimitInterval,
  MAX_CARD_LIMIT,
  MAX_PERIOD_LIMIT,
} from "./types";

function bar(l: CardLimitsDto["limits"][number], currency: string): HTMLElement {
  const used = usedShare(l);
  return h(
    "li",
    { class: "limit" },
    h(
      "span",
      { class: "limit-top" },
      h("span", {}, intervalLabel(l.interval)),
      h("span", { class: "num" }, `${money(l.remaining, currency)} left of ${money(l.amount, currency)}`),
    ),
    h(
      "span",
      {
        class: "limit-bar",
        role: "meter",
        "aria-label": `${intervalLabel(l.interval)} limit used`,
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        "aria-valuenow": String(Math.round(used * 100)),
      },
      h("i", { style: `width: ${(used * 100).toFixed(1)}%`, class: used >= 0.9 ? "hot" : "" }),
    ),
  );
}

/** Limits as bars (remaining vs total per interval), with an inline "Edit limits" form. */
export function limitsPanel(card: CardDto, onUpdated: (card: CardDto) => void): HTMLElement {
  const body = h("div", {});
  const edit = h("button", { type: "button", class: "btn link" }, "Edit limits");
  const problem = h("div", {});
  let current: CardLimitsDto | null = null;

  const draw = (): void => {
    if (!current) return;
    const list = current.limits.length
      ? h("ul", { class: "limits" }, ...current.limits.map((l) => bar(l, current?.currency ?? "USD")))
      : h("p", { class: "hint" }, "No limits set on this card.");
    body.replaceChildren(list);
  };

  const load = async (): Promise<void> => {
    try {
      current = (await callTool<{ limits: CardLimitsDto }>("get_card_limits", { card_id: card.id })).limits;
      draw();
    } catch (error: unknown) {
      body.replaceChildren(errorBox(errorMessage(error)));
    }
  };

  edit.addEventListener("click", () => {
    if (!current) return;
    edit.disabled = true;
    body.replaceChildren(
      limitsForm(card, current, (fresh, updated) => {
        current = fresh;
        edit.disabled = false;
        if (updated) onUpdated(updated);
        draw();
      }),
    );
  });

  void load();
  return h(
    "section",
    {},
    h("div", { class: "limits-head" }, h("h2", { class: "sub" }, "Limits"), edit),
    body,
    problem,
  );
}

function limitsForm(
  card: CardDto,
  current: CardLimitsDto,
  done: (limits: CardLimitsDto, card: CardDto | null) => void,
): HTMLElement {
  const problem = h("div", {});
  const save = h("button", { type: "submit", class: "btn" }, "Save limits");
  const cancel = h("button", { type: "button", class: "btn quiet" }, "Cancel");
  const input = (interval: LimitInterval): HTMLElement =>
    h(
      "label",
      {},
      `${intervalLabel(interval)} (${current.currency})`,
      h("input", {
        name: interval,
        type: "number",
        min: "0.01",
        max: interval === "PER_TRANSACTION" ? MAX_CARD_LIMIT : MAX_PERIOD_LIMIT,
        step: "0.01",
        placeholder: "No limit",
        value: current.limits.find((l) => l.interval === interval)?.amount ?? "",
      }),
    );
  const form = h(
    "form",
    { class: "limits-form" },
    ...LIMIT_INTERVALS.map(input),
    h("div", { class: "actions" }, save, cancel),
    problem,
  );
  cancel.addEventListener("click", () => done(current, null));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    busy(save, "Saving…");
    problem.replaceChildren();
    const values = Object.fromEntries(LIMIT_INTERVALS.map((i) => [i, field(form, i)]));
    try {
      const res = await callTool<{ limits: CardLimitsDto; card: CardDto }>("update_card_limits", {
        card_id: card.id,
        currency: current.currency,
        limits: buildLimits(values),
      });
      tellModel(`The user changed the limits on the card "${card.nickname}" ending ${card.last4}.`);
      done(res.limits, res.card);
    } catch (error: unknown) {
      busy(save, null);
      problem.replaceChildren(errorBox(errorMessage(error)));
    }
  });
  return form;
}
