import { describe, expect, it } from "vitest";
import type { Card, Rank } from "@tim/casino";
import { capitalizeRanks, decidingKicker, withHand } from "./hand-name";

describe("capitalizeRanks", () => {
  it.each([
    ["Two pair, queens and fives", "Two pair, Queens and Fives"],
    ["Three of a kind, nines", "Three of a kind, Nines"],
    ["Four of a kind, sixes", "Four of a kind, Sixes"],
    ["Full house, kings full of sevens", "Full house, Kings full of Sevens"],
    ["Pair of aces", "Pair of Aces"],
    ["Straight, ten high", "Straight, Ten high"],
    ["Flush, jack high", "Flush, Jack high"],
    ["Ace high", "Ace high"],
    ["Royal flush", "Royal flush"],
  ])("%s", (name, shown) => {
    expect(capitalizeRanks(name)).toBe(shown);
  });
});

describe("withHand", () => {
  it.each([
    ["Two pair, queens and fives", "two pair, Queens and Fives"],
    ["Pair of nines", "a pair of Nines"],
    ["Full house, kings full of sevens", "a full house, Kings full of Sevens"],
    ["Straight, ten high", "a straight, Ten high"],
    ["Three of a kind, nines", "three of a kind, Nines"],
    ["Ace high", "Ace high"],
    ["Royal flush", "a royal flush"],
  ])("%s", (name, shown) => {
    expect(withHand(name)).toBe(shown);
  });
});

// "As Kd 9c" style: rank then suit letter.
const SUITS = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" } as const;
const hand = (cards: string): Card[] =>
  cards.split(" ").map((c) => ({
    rank: c.slice(0, -1) as Rank,
    suit: SUITS[c.slice(-1) as keyof typeof SUITS],
  }));

describe("decidingKicker", () => {
  it.each([
    [
      "the kicker settles a pair",
      "As Ad Kc 9h 4s",
      ["Ah Ac Qd 9h 4s"],
      "King kicker",
    ],
    ["a later kicker", "As Ad Kc 9h 4s", ["Ah Ac Kd 8h 4s"], "Nine kicker"],
    [
      "two pair's fifth card",
      "Ks Kd 7c 7h Qs",
      ["Kh Kc 7d 7s Js"],
      "Queen kicker",
    ],
    [
      "flushes past the high card",
      "Ah Qh 9h 5h 2h",
      ["Ah Jh 9h 5h 2h"],
      "Queen kicker",
    ],
    [
      "high card past the first",
      "As Qd 9c 5h 2s",
      ["Ah Jc 9d 5s 3h"],
      "Queen kicker",
    ],
  ])("%s", (_, winner, others, kicker) => {
    expect(decidingKicker(hand(winner), others.map(hand))).toBe(kicker);
  });

  it.each([
    ["a higher pair", "As Ad 7c 5h 4s", ["Kh Kc Qd 9h 4s"]],
    ["a better kind of hand", "9s 9d 9c 5h 4s", ["Ah Ac Kd Qh Js"]],
    ["a higher top pair", "Ks Kd 3c 3h 2s", ["Qh Qc Jd Jh As"]],
    ["a higher flush card", "Ah Qh 9h 5h 2h", ["Kh Qh 9h 5h 2h"]],
    ["a straight", "9s 8d 7c 6h 5s", ["8h 7c 6d 5s 4h"]],
    ["a tie", "As Ad Kc 9h 4s", ["Ah Ac Kd 9s 4h"]],
    ["nobody else shown", "As Ad Kc 9h 4s", []],
  ])("none for %s", (_, winner, others) => {
    expect(decidingKicker(hand(winner), others.map(hand))).toBeNull();
  });

  it("against the best of the others", () => {
    const others = ["Kh Kc Qd 9h 4s", "Ah Ac Qd 9s 4h"].map(hand);
    expect(decidingKicker(hand("As Ad Kc 9h 4s"), others)).toBe("King kicker");
  });
});
