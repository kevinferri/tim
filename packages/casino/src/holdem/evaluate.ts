import { Card, Rank } from "../cards";

/** Low to high; a category's index is its strength. */
export const HAND_CATEGORIES = [
  "high-card",
  "pair",
  "two-pair",
  "three-of-a-kind",
  "straight",
  "flush",
  "full-house",
  "four-of-a-kind",
  "straight-flush",
] as const;
export type HandCategory = (typeof HAND_CATEGORIES)[number];

export type PokerHand = {
  category: HandCategory;
  /** The five cards that make the hand, most important first (e.g. the pair, then kickers; 5-4-3-2-A for the wheel). */
  cards: Card[];
  /** `[category index, ...tiebreak values]`, compared left to right; ace is 14. */
  rank: number[];
};

const VALUES: Record<Rank, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const value = (card: Card) => VALUES[card.rank];

/** The best five-card hand from 5–7 cards (hole cards plus the board). */
export function bestHand(cards: readonly Card[]): PokerHand {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`bestHand needs 5 to 7 cards, got ${cards.length}`);
  }
  let best: PokerHand | null = null;
  for (const five of combinations(cards, 5)) {
    const hand = scoreFive(five);
    if (!best || compareHands(hand, best) > 0) best = hand;
  }
  return best!;
}

/** Positive if `a` beats `b`, negative if it loses, 0 for a tie (a split pot). */
export function compareHands(a: PokerHand, b: PokerHand): number {
  for (let i = 0; i < Math.max(a.rank.length, b.rank.length); i++) {
    const diff = (a.rank[i] ?? 0) - (b.rank[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function scoreFive(five: Card[]): PokerHand {
  // Groups of equal rank: biggest group first, then higher rank first.
  const byValue = new Map<number, Card[]>();
  for (const card of five) {
    byValue.set(value(card), [...(byValue.get(value(card)) ?? []), card]);
  }
  const groups = [...byValue.entries()].sort(
    ([va, a], [vb, b]) => b.length - a.length || vb - va,
  );
  const counts = groups.map(([, g]) => g.length);
  const ordered = ([] as Card[]).concat(...groups.map(([, g]) => g));
  const tiebreak = groups.map(([v]) => v);

  const flush = five.every((c) => c.suit === five[0].suit);
  const straightHigh = straightHighCard(tiebreak, counts);

  if (straightHigh !== null) {
    // The wheel's ace plays low, so it goes last.
    const cards =
      straightHigh === 5
        ? [
            ...ordered.filter((c) => c.rank !== "A"),
            ...ordered.filter((c) => c.rank === "A"),
          ]
        : ordered;
    return make(flush ? "straight-flush" : "straight", cards, [straightHigh]);
  }
  if (counts[0] === 4) return make("four-of-a-kind", ordered, tiebreak);
  if (counts[0] === 3 && counts[1] === 2) {
    return make("full-house", ordered, tiebreak);
  }
  if (flush) return make("flush", ordered, tiebreak);
  if (counts[0] === 3) return make("three-of-a-kind", ordered, tiebreak);
  if (counts[0] === 2 && counts[1] === 2) {
    return make("two-pair", ordered, tiebreak);
  }
  if (counts[0] === 2) return make("pair", ordered, tiebreak);
  return make("high-card", ordered, tiebreak);
}

/** The straight's top card (5 for the wheel), or null if the five values aren't a straight. */
function straightHighCard(values: number[], counts: number[]): number | null {
  if (counts.length !== 5) return null;
  if (values[0] - values[4] === 4) return values[0];
  if (values.join() === "14,5,4,3,2") return 5;
  return null;
}

function make(
  category: HandCategory,
  cards: Card[],
  tiebreak: number[],
): PokerHand {
  return {
    category,
    cards,
    rank: [HAND_CATEGORIES.indexOf(category), ...tiebreak],
  };
}

function* combinations<T>(items: readonly T[], k: number): Generator<T[]> {
  if (k === 0) {
    yield [];
    return;
  }
  for (let i = 0; i <= items.length - k; i++) {
    for (const rest of combinations(items.slice(i + 1), k - 1)) {
      yield [items[i], ...rest];
    }
  }
}

const NAMES: Record<number, [one: string, many: string]> = {
  2: ["two", "twos"],
  3: ["three", "threes"],
  4: ["four", "fours"],
  5: ["five", "fives"],
  6: ["six", "sixes"],
  7: ["seven", "sevens"],
  8: ["eight", "eights"],
  9: ["nine", "nines"],
  10: ["ten", "tens"],
  11: ["jack", "jacks"],
  12: ["queen", "queens"],
  13: ["king", "kings"],
  14: ["ace", "aces"],
};
const one = (v: number) => NAMES[v][0];
const many = (v: number) => NAMES[v][1];
const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

/** A short name for the showdown, e.g. "Full house, kings full of sevens". */
export function handName({ category, rank }: PokerHand): string {
  const [, a, b] = rank;
  switch (category) {
    case "straight-flush":
      return a === 14 ? "Royal flush" : `Straight flush, ${one(a)} high`;
    case "four-of-a-kind":
      return `Four of a kind, ${many(a)}`;
    case "full-house":
      return `Full house, ${many(a)} full of ${many(b)}`;
    case "flush":
      return `Flush, ${one(a)} high`;
    case "straight":
      return `Straight, ${one(a)} high`;
    case "three-of-a-kind":
      return `Three of a kind, ${many(a)}`;
    case "two-pair":
      return `Two pair, ${many(a)} and ${many(b)}`;
    case "pair":
      return `Pair of ${many(a)}`;
    case "high-card":
      return `${capitalize(one(a))} high`;
  }
}
