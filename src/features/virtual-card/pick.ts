import type { CardDto } from "./types";

/** Words people add when naming a card that say nothing about which card they mean. */
const FILLER = new Set(["my", "the", "our", "a", "card", "cards", "virtual", "company"]);

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !FILLER.has(w));

/**
 * Which card the user means. `cards` is newest first. The model passes whatever the user
 * called it ("my team card"), so match the exact nickname, then the most shared words,
 * then fall back to the newest card rather than claiming there is none.
 */
export function pickCard(cards: readonly CardDto[], nickname: string | undefined): CardDto | null {
  if (cards.length === 0) return null;
  if (!nickname) return cards[0] ?? null;
  const exact = cards.find((c) => c.nickname.toLowerCase() === nickname.toLowerCase());
  if (exact) return exact;
  const wanted = words(nickname);
  let best: CardDto | null = null;
  let bestScore = 0;
  for (const card of cards) {
    const have = new Set(words(card.nickname));
    const score = wanted.filter((w) => have.has(w)).length;
    if (score > bestScore) [best, bestScore] = [card, score];
  }
  return best ?? cards[0] ?? null;
}
