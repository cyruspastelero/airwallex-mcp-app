import type { ConversionDto, QuoteDto } from "../../server/schemas";
import { callTool, errorMessage } from "../bridge";
import { currencySelect, errorBox, field, h, header, money, mount } from "../dom";

interface FxPrefill {
  sell_currency?: string;
  buy_currency?: string;
  sell_amount?: number;
}

export function renderFx(root: HTMLElement, prefill: FxPrefill = {}): void {
  const form = h(
    "form",
    { class: "stack" },
    h(
      "div",
      { class: "row wrap" },
      currencySelect("sell_currency", prefill.sell_currency ?? "USD", "You sell"),
      h(
        "label",
        {},
        "Amount",
        h("input", {
          name: "sell_amount",
          type: "number",
          min: "1",
          step: "0.01",
          required: true,
          value: prefill.sell_amount ?? 1000,
        }),
      ),
      currencySelect("buy_currency", prefill.buy_currency ?? "EUR", "You get"),
    ),
    h("button", { type: "submit" }, "Get quote"),
  );
  const status = h("div", {});

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector("button")!;
    submit.setAttribute("disabled", "");
    status.replaceChildren(h("p", { class: "muted" }, "Getting a quote…"));
    try {
      const { quote } = await callTool<{ quote: QuoteDto }>("create_fx_quote", {
        sell_currency: field(form, "sell_currency"),
        buy_currency: field(form, "buy_currency"),
        sell_amount: Number(field(form, "sell_amount")),
      });
      renderQuote(status, quote);
    } catch (error: unknown) {
      status.replaceChildren(errorBox(errorMessage(error)));
    } finally {
      submit.removeAttribute("disabled");
    }
  });

  mount(root, header("Convert currency", "Live rate, guaranteed for 15 minutes"), form, status);
}

function renderQuote(container: HTMLElement, quote: QuoteDto): void {
  // One request_id per quote: a double click replays instead of converting twice.
  const requestId = crypto.randomUUID();
  const countdown = h("span", { class: "muted small" });
  const convert = h("button", { type: "button" }, "Convert");
  const result = h("div", {});

  const expiresAt = Date.parse(quote.valid_to_at);
  const timer = setInterval(() => {
    const left = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
    countdown.textContent = `Rate held for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    if (left === 0) {
      clearInterval(timer);
      convert.setAttribute("disabled", "");
      countdown.textContent = "Quote expired. Get a new one.";
    }
  }, 1000);

  convert.addEventListener("click", async () => {
    convert.setAttribute("disabled", "");
    convert.textContent = "Converting…";
    try {
      const { conversion } = await callTool<{ conversion: ConversionDto }>("create_conversion", {
        quote_id: quote.quote_id,
        sell_currency: quote.sell_currency,
        buy_currency: quote.buy_currency,
        sell_amount: quote.sell_amount,
        request_id: requestId,
      });
      clearInterval(timer);
      countdown.textContent = "";
      convert.remove();
      result.replaceChildren(
        h(
          "div",
          { class: "success" },
          h("p", {}, `Converted. Status: ${conversion.status}`),
          h("p", { class: "muted small" }, `Reference ${conversion.short_reference_id}`),
        ),
      );
    } catch (error: unknown) {
      convert.removeAttribute("disabled");
      convert.textContent = "Convert";
      result.replaceChildren(errorBox(errorMessage(error)));
    }
  });

  container.replaceChildren(
    h(
      "article",
      { class: "card" },
      h(
        "p",
        { class: "amount" },
        `${money(quote.sell_amount, quote.sell_currency)} → ${money(quote.buy_amount, quote.buy_currency)}`,
      ),
      h("p", { class: "muted small" }, `1 ${quote.sell_currency} = ${quote.client_rate} ${quote.buy_currency}`),
      h("div", { class: "row" }, countdown, convert),
      result,
    ),
  );
}
