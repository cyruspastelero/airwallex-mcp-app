import { actionTool, type Feature, result, widgetOnlyResult, widgetTool } from "../../server/kit";
import { items, num, obj, str } from "../../server/read";
import { EmptyInput } from "../../server/validation";
import { toRecentConversion } from "./recent";
import { ConversionInput, QuoteInput, ShowFxInput } from "./schema";
import { type ConversionDto, FX_VIEW, type FxPayload, type QuoteDto } from "./types";

export function toQuote(raw: unknown): QuoteDto {
  const q = obj(raw);
  return {
    quote_id: str(q.quote_id),
    sell_currency: str(q.sell_currency),
    buy_currency: str(q.buy_currency),
    sell_amount: num(q.sell_amount),
    buy_amount: num(q.buy_amount),
    client_rate: num(q.client_rate),
    valid_to_at: str(q.valid_to_at),
  };
}

export function toConversion(raw: unknown): ConversionDto {
  const c = obj(raw);
  return {
    conversion_id: str(c.conversion_id) || str(c.id),
    short_reference_id: str(c.short_reference_id),
    status: str(c.status),
    sell_amount: num(c.sell_amount),
    sell_currency: str(c.sell_currency),
    buy_amount: num(c.buy_amount),
    buy_currency: str(c.buy_currency),
    client_rate: num(c.client_rate),
  };
}

export const fx: Feature = {
  name: "fx",
  register(server, { airwallex }) {
    widgetTool(server, {
      name: "show_fx_quote",
      title: "Open FX quote and convert",
      operation: "Opening the FX widget",
      description:
        "Open a widget where the user gets a live Airwallex sandbox FX quote and can convert. Pre-fill any currencies or amount the user mentioned. This does not convert anything by itself; the user confirms in the widget.",
      input: ShowFxInput,
      run: async (prefill) =>
        widgetOnlyResult(
          "The FX widget is open with the amounts filled in. It shows the live rate and the Convert button: reply in one short sentence and do not draw a quote, card or table yourself. The user confirms in the widget.",
          {
            view: FX_VIEW,
            prefill,
          } satisfies FxPayload,
        ),
    });

    actionTool(server, {
      name: "create_fx_quote",
      operation: "Getting a quote",
      description: "Get a 15-minute guaranteed FX quote.",
      input: QuoteInput,
      async run(args) {
        const quote = toQuote(
          await airwallex.post("/api/v1/fx/quotes/create", { ...args, validity: "MIN_15" }),
        );
        return result(`Quote ${quote.quote_id}`, { quote });
      },
    });

    actionTool(server, {
      name: "list_recent_conversions",
      operation: "Loading recent conversions",
      description: "The latest FX conversions, newest first.",
      input: EmptyInput,
      async run() {
        // The API takes page_size 10 or more.
        const raw = await airwallex.get("/api/v1/fx/conversions?page_size=10");
        const conversions = items(raw).map(toRecentConversion);
        return result(`${conversions.length} recent conversions`, { conversions });
      },
    });

    actionTool(server, {
      name: "create_conversion",
      operation: "Converting",
      description: "Convert at a quoted rate.",
      input: ConversionInput,
      async run(args) {
        const conversion = toConversion(await airwallex.post("/api/v1/fx/conversions/create", args));
        return result(`Conversion ${conversion.short_reference_id} ${conversion.status}`, { conversion });
      },
    });
  },
};
