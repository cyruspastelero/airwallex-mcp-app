import { describe, expect, it } from "vitest";
import { rateLabel, statusLabel } from "../src/shared/format";

describe("statusLabel", () => {
  it("turns_api_status_codes_into_sentence_case", () => {
    expect(statusLabel("SETTLED")).toBe("Settled");
    expect(statusLabel("IN_REVIEW")).toBe("In review");
    expect(statusLabel("")).toBe("");
  });
});

describe("rateLabel", () => {
  it("shows_the_rate_in_sell_to_buy_direction_from_the_two_amounts", () => {
    // Airwallex's client_rate for this quote was 1.086718 (EUR/USD pair). The
    // person sold USD, so the label must read in USD → EUR terms.
    expect(rateLabel(100, "USD", 92.02, "EUR")).toBe("1 USD = 0.9202 EUR");
  });

  it("keeps_four_significant_decimals_for_large_rates", () => {
    expect(rateLabel(100, "USD", 15_432.1, "JPY")).toBe("1 USD = 154.3210 JPY");
  });

  it("returns_an_empty_label_when_the_sell_amount_is_zero", () => {
    expect(rateLabel(0, "USD", 10, "EUR")).toBe("");
  });
});
