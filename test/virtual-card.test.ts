import { describe, expect, it } from "vitest";
import { pickCard } from "../src/features/virtual-card/pick";
import type { CardDto } from "../src/features/virtual-card/types";

const card = (nickname: string): CardDto =>
  ({ id: nickname, nickname, last4: "0000", status: "ACTIVE" }) as unknown as CardDto;
const cards = [card("Demo ads card"), card("Team software")];

describe("pickCard", () => {
  it("picks_the_exact_nickname_ignoring_case", () => {
    expect(pickCard(cards, "team SOFTWARE")?.nickname).toBe("Team software");
  });

  it("picks_a_card_whose_nickname_contains_a_word_the_user_said", () => {
    expect(pickCard(cards, "my ads card")?.nickname).toBe("Demo ads card");
  });

  it("falls_back_to_the_most_recent_card_when_nothing_matches", () => {
    expect(pickCard(cards, "team card")?.nickname).toBe("Team software");
    expect(pickCard(cards, "marketing")?.nickname).toBe("Demo ads card");
  });

  it("returns_null_only_when_there_are_no_cards", () => {
    expect(pickCard([], "anything")).toBeNull();
    expect(pickCard(cards, undefined)?.nickname).toBe("Demo ads card");
  });
});
