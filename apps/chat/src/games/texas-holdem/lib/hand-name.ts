import {
  bestHand,
  compareHands,
  type Card,
  type HandCategory,
} from "@tim/casino";

const RANK =
  /\b(two|three|four|five|six|seven|eight|nine|ten|jack|queen|king|ace)(e?s)?\b/gi;
const TAKES_A = /^(pair|straight|flush|full|royal)/;

/** Card names capitalized, as in "Two pair, Queens and Fives"; the leading word (the kind of hand) stays as it is. */
export function capitalizeRanks(name: string) {
  return name.replace(RANK, (word: string, ...rest: unknown[]) => {
    const at = rest[2] as number;
    return at === 0 ? word : word[0].toUpperCase() + word.slice(1);
  });
}

/** After "with": "a pair of Nines", "two pair, Queens and Fives", "Ace high". */
export function withHand(name: string) {
  const highCard = /^\w+ high$/i.test(name);
  const lower = highCard ? name : name[0].toLowerCase() + name.slice(1);
  return `${TAKES_A.test(lower) ? "a " : ""}${capitalizeRanks(lower)}`;
}

// How many of a hand's tiebreak values its name already says ("Two pair, Queens and Fives": two); the rest are kickers.
const NAMED: Partial<Record<HandCategory, number>> = {
  "four-of-a-kind": 1,
  "three-of-a-kind": 1,
  "two-pair": 2,
  pair: 1,
  flush: 1,
  "high-card": 1,
};
const RANK_NAMES = [
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Jack",
  "Queen",
  "King",
  "Ace",
];

/** The kicker that beat the best other shown hand, e.g. "King kicker"; none when the hand's name already settles it, or it's a tie. */
export function decidingKicker(
  winner: readonly Card[],
  others: readonly (readonly Card[])[],
): string | null {
  if (!others.length) return null;
  const won = bestHand(winner);
  const next = others
    .map((cards) => bestHand(cards))
    .reduce((a, b) => (compareHands(a, b) >= 0 ? a : b));
  const named = NAMED[won.category];
  if (!named || next.category !== won.category) return null;
  const at = won.rank.findIndex((v, i) => v !== next.rank[i]);
  if (at <= named || won.rank[at] < next.rank[at]) return null;
  return `${RANK_NAMES[won.rank[at] - 2]} kicker`;
}
