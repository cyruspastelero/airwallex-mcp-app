import { rateLabel, statusLabel } from "../../shared/format";
import { callTool, errorMessage, tellModel } from "../../ui/bridge";
import { busy, currencySelect, errorBox, field, figure, h, money, mount, outcome, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import { recentConversions } from "./view-recent";
import "./recent.css";
import { type ConversionDto, FX_VIEW, type FxPayload, type FxPrefill, type QuoteDto } from "./types";

const HOLD_MS = 15 * 60_000;

export function renderFx(root: HTMLElement, prefill: FxPrefill = {}): void {
  let quote: QuoteDto | null = null;
  // One request_id per quote: a second click on Convert replays, never converts twice.
  let requestId = "";
  let timer: ReturnType<typeof setInterval> | undefined;

  const sellAmount = h("input", {
    class: "big num",
    name: "sell_amount",
    type: "number",
    inputmode: "decimal",
    min: "1",
    step: "0.01",
    required: true,
    value: prefill.sell_amount ?? 1000,
    "aria-label": "Amount to sell",
  });
  const sellCurrency = currencySelect(
    "sell_currency",
    prefill.sell_currency ?? "USD",
    "Currency to sell",
    "code",
  );
  const buyCurrency = currencySelect(
    "buy_currency",
    prefill.buy_currency ?? "EUR",
    "Currency to get",
    "code",
  );
  const buyAmount = h("output", { class: "big num pending", "aria-live": "polite" }, "—");
  const swap = h(
    "button",
    { type: "button", class: "swap", "aria-label": "Swap currencies", title: "Swap" },
    "⇅",
  );
  const rate = h("span", {}, "Get a rate to see what you'll receive");
  const clock = h("span", { class: "num" });
  const meta = h("p", { class: "meta" }, rate, clock);
  const bar = h("i", { style: "transform: scaleX(0)" });
  const action = h("button", { type: "submit", class: "btn wide" }, "Get rate");
  const after = h("div", {});

  const form = h(
    "form",
    { novalidate: false },
    h(
      "div",
      { class: "legs" },
      h("div", { class: "leg" }, h("span", { class: "cap" }, "You sell"), sellAmount, sellCurrency),
      h("div", { class: "swap-line" }, swap),
      h("div", { class: "leg" }, h("span", { class: "cap" }, "You get"), buyAmount, buyCurrency),
    ),
    meta,
    h("div", { class: "hold", "aria-hidden": "true" }, bar),
    h("div", { class: "actions" }, action),
    after,
  );

  /** Any edit makes the quote stale: back to "Get rate". */
  function invalidate(): void {
    quote = null;
    clearInterval(timer);
    buyAmount.textContent = "—";
    buyAmount.classList.add("pending");
    rate.textContent = "Get a rate to see what you'll receive";
    clock.textContent = "";
    meta.classList.remove("expiring");
    bar.style.transform = "scaleX(0)";
    action.textContent = "Get rate";
    action.disabled = false;
    after.replaceChildren();
  }

  function showQuote(q: QuoteDto): void {
    quote = q;
    requestId = crypto.randomUUID();
    buyAmount.textContent = figure(q.buy_amount, q.buy_currency);
    buyAmount.classList.remove("pending");
    rate.textContent = rateLabel(q.sell_amount, q.sell_currency, q.buy_amount, q.buy_currency);
    action.textContent = `Convert ${money(q.sell_amount, q.sell_currency)} to ${money(q.buy_amount, q.buy_currency)}`;
    const ends = Date.parse(q.valid_to_at) || Date.now() + HOLD_MS;
    const tick = (): void => {
      if (!form.isConnected) {
        clearInterval(timer);
        return;
      }
      const left = Math.max(0, ends - Date.now());
      const s = Math.round(left / 1000);
      clock.textContent =
        left > 0 ? `Rate held ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "Rate expired";
      meta.classList.toggle("expiring", left < 60_000);
      bar.style.transform = `scaleX(${left / HOLD_MS})`;
      if (left === 0) {
        clearInterval(timer);
        quote = null;
        action.textContent = "Get a new rate";
      }
    };
    tick();
    timer = setInterval(tick, 1000);
  }

  for (const el of [sellAmount, sellCurrency, buyCurrency]) el.addEventListener("input", invalidate);
  swap.addEventListener("click", () => {
    const from = sellCurrency.value;
    sellCurrency.value = buyCurrency.value;
    buyCurrency.value = from;
    invalidate();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    after.replaceChildren();
    if (!quote) {
      busy(action, "Getting rate…");
      try {
        const res = await callTool<{ quote: QuoteDto }>("create_fx_quote", {
          sell_currency: field(form, "sell_currency"),
          buy_currency: field(form, "buy_currency"),
          sell_amount: Number(field(form, "sell_amount")),
        });
        busy(action, null);
        showQuote(res.quote);
      } catch (error: unknown) {
        busy(action, null, "Get rate");
        after.replaceChildren(errorBox(errorMessage(error)));
      }
      return;
    }
    await convert(quote);
  });

  async function convert(q: QuoteDto): Promise<void> {
    busy(action, "Converting…");
    try {
      const { conversion } = await callTool<{ conversion: ConversionDto }>("create_conversion", {
        quote_id: q.quote_id,
        sell_currency: q.sell_currency,
        buy_currency: q.buy_currency,
        sell_amount: q.sell_amount,
        request_id: requestId,
      });
      clearInterval(timer);
      for (const el of [sellAmount, sellCurrency, buyCurrency, swap]) el.setAttribute("disabled", "");
      form.classList.add("settled");
      rate.textContent = `Converted at ${rate.textContent}`;
      meta.replaceChildren(rate);
      form.querySelector(".hold")?.remove();
      const again = h("button", { type: "button", class: "btn quiet" }, "New conversion");
      again.addEventListener("click", () =>
        renderFx(root, {
          sell_currency: q.sell_currency,
          buy_currency: q.buy_currency,
          sell_amount: q.sell_amount,
        }),
      );
      action.replaceWith(again);
      const sold = money(conversion.sell_amount, conversion.sell_currency);
      const got = money(conversion.buy_amount, conversion.buy_currency);
      after.replaceChildren(
        outcome(
          `${statusLabel(conversion.status)}: ${sold} to ${got}`,
          `Reference ${conversion.short_reference_id}`,
        ),
        h("div", { class: "actions" }, again),
      );
      tellModel(
        `The user converted ${sold} to ${got} in the Airwallex sandbox. Status ${conversion.status}, reference ${conversion.short_reference_id}.`,
      );
    } catch (error: unknown) {
      requestId = crypto.randomUUID(); // a retry after a failure is a new request, not a replay
      busy(action, null);
      after.replaceChildren(errorBox(errorMessage(error)));
    }
  }

  mount(root, title("Convert currency"), form, recentConversions());
}

export const fxView: View<FxPayload> = {
  id: FX_VIEW,
  render: (root, payload) => renderFx(root, payload.prefill),
};
