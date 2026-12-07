import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HAND_CATEGORIES,
  bestHand,
  compareHands,
  handName,
} from "../dist/index.js";

const SUITS = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
const RANKS = { T: "10" };

/** "As Kd Th 9c 2s" → cards. */
const cards = (text) =>
  text.split(" ").map((s) => ({
    rank: RANKS[s[0]] ?? s[0],
    suit: SUITS[s[1]],
  }));
const hand = (text) => bestHand(cards(text));
const beats = (a, b) => compareHands(hand(a), hand(b)) > 0;
const ties = (a, b) => compareHands(hand(a), hand(b)) === 0;
const name = (text) => handName(hand(text));
const shown = (h) => h.cards.map((c) => c.rank).join(" ");

// One of each category, weakest first.
const LADDER = [
  ["high-card", "As Kd 9h 7c 3s"],
  ["pair", "2s 2d 5h 7c 9s"],
  ["two-pair", "3s 3d 2h 2c 4s"],
  ["three-of-a-kind", "2s 2d 2h 5c 9s"],
  ["straight", "As 2d 3h 4c 5s"],
  ["flush", "2h 4h 6h 8h Th"],
  ["full-house", "2s 2d 2h 3c 3s"],
  ["four-of-a-kind", "2s 2d 2h 2c 3s"],
  ["straight-flush", "As 2s 3s 4s 5s"],
];

test("each category is recognized and beats every category below it", () => {
  assert.deepEqual(
    LADDER.map(([category]) => category),
    [...HAND_CATEGORIES],
  );
  for (const [i, [category, text]] of LADDER.entries()) {
    assert.equal(hand(text).category, category, text);
    for (const [, lower] of LADDER.slice(0, i)) {
      assert.ok(beats(text, lower), `${text} should beat ${lower}`);
      assert.ok(!beats(lower, text), `${lower} should lose to ${text}`);
    }
  }
});

test("the wheel is a five-high straight with the ace last", () => {
  const wheel = hand("As 2d 3h 4c 5s");
  assert.equal(wheel.category, "straight");
  assert.equal(shown(wheel), "5 4 3 2 A");
  assert.equal(handName(wheel), "Straight, five high");
  assert.ok(beats("2s 3d 4h 5c 6s", "As 2d 3h 4c 5s"));
  assert.ok(beats("Ts Jd Qh Kc As", "9s Td Jh Qc Ks"));
});

test("the steel wheel is the lowest straight flush", () => {
  const steel = "As 2s 3s 4s 5s";
  assert.equal(name(steel), "Straight flush, five high");
  assert.ok(beats("2h 3h 4h 5h 6h", steel));
  assert.ok(beats(steel, "As Ad Ah Ac Ks"));
});

test("straights don't wrap around the ace", () => {
  assert.equal(hand("Qs Kd Ah 2c 3s").category, "high-card");
});

test("a royal flush is the top hand and named as one", () => {
  assert.equal(name("Ts Js Qs Ks As"), "Royal flush");
  assert.ok(beats("Ts Js Qs Ks As", "9h Th Jh Qh Kh"));
});

test("kickers decide between hands of the same category", () => {
  // Pair vs. pair: the first kicker, then the last.
  assert.ok(beats("Ks Kd Ah 7c 3s", "Kh Kc Qh 7d 3d"));
  assert.ok(beats("Ks Kd Ah 7c 4s", "Kh Kc Ad 7d 3d"));
  // A higher pair beats a lower pair with better kickers.
  assert.ok(beats("3s 3d 2h 4c 5s", "2s 2d Ah Kc Qs"));
  // Two pair: top pair, then bottom pair, then the fifth card.
  assert.ok(beats("As Ad 2h 2c 3s", "Ks Kd Qh Qc Js"));
  assert.ok(beats("As Ad 3h 3c 2s", "Ah Ac 2d 2c Ks"));
  assert.ok(beats("As Ad 8h 8c Ks", "Ah Ac 8d 8s Qs"));
  // Trips, quads and full houses: the set first, then the rest.
  assert.ok(beats("7s 7d 7h Ac 2s", "7s 7d 7h Kc Qs"));
  assert.ok(beats("9s 9d 9h 9c 3s", "9s 9d 9h 9c 2s"));
  assert.ok(beats("3s 3d 3h 2c 2s", "2s 2d 2h Ac As"));
  // High card and flush: every card in order, down to the last.
  assert.ok(beats("As Kd 9h 7c 4s", "Ah Kc 9d 7s 3s"));
  assert.ok(beats("Ah Kh 9h 7h 4h", "Ad Kd 9d 7d 3d"));
});

test("suits never break ties", () => {
  assert.ok(ties("As Kd 9h 7c 3s", "Ah Kc 9d 7s 3h"));
  assert.ok(ties("Ah Kh 9h 7h 3h", "As Ks 9s 7s 3s"));
  assert.ok(ties("2s 3d 4h 5c 6s", "2h 3h 4d 5d 6c"));
});

test("the board plays: two players using all five board cards tie", () => {
  const board = "Ts Jd Qh Kc As";
  assert.ok(ties(`${board} 2c 3d`, `${board} 4h 7s`));
  // Both play the board's two pair with the same kicker.
  const pairs = "Ks Kd 8h 8c As";
  assert.ok(ties(`${pairs} 2c 3d`, `${pairs} 4h 7s`));
});

test("picks a flush over a straight when 7 cards make both", () => {
  const h = hand("5h 6h 7d 8h 9s Kh 2h");
  assert.equal(h.category, "flush");
  assert.equal(handName(h), "Flush, king high");
});

test("picks the best full house when 7 cards make more than one", () => {
  assert.equal(
    name("Ks Kd Kh 7c 7s Qd Qc"),
    "Full house, kings full of queens",
  );
  // Two sets of trips: the higher set, full of the lower.
  assert.equal(name("4s 4d 4h 9c 9s 9d 2c"), "Full house, nines full of fours");
});

test("picks the best kickers and the highest straight from 7 cards", () => {
  assert.equal(shown(hand("Ks Kd 2h 3c 9s Jd 4c")), "K K J 9 4");
  assert.equal(name("4s 5d 6h 7c 8s 9d 2c"), "Straight, nine high");
  // Three pairs: the best two, and the third pair's card can't beat the high kicker.
  assert.equal(shown(hand("As Ad Ks Kd 3h 3c Qs")), "A A K K Q");
});

test("names every category", () => {
  const names = {
    "As Kd 9h 7c 3s": "Ace high",
    "Qs Qd 5h 7c 9s": "Pair of queens",
    "As Ad 8h 8c Ks": "Two pair, aces and eights",
    "7s 7d 7h 5c 9s": "Three of a kind, sevens",
    "6s 7d 8h 9c Ts": "Straight, ten high",
    "2h 4h 6h 8h Jh": "Flush, jack high",
    "Ks Kd Kh 7c 7s": "Full house, kings full of sevens",
    "6s 6d 6h 6c 3s": "Four of a kind, sixes",
    "5s 6s 7s 8s 9s": "Straight flush, nine high",
    "Ts Js Qs Ks As": "Royal flush",
    "2s 2d 3h 5c 9s": "Pair of twos",
  };
  for (const [text, expected] of Object.entries(names)) {
    assert.equal(name(text), expected, text);
  }
});

test("returns the five cards that make the hand, most important first", () => {
  const h = hand("9c Ks 2d Kh 4s 9h Qd");
  assert.equal(h.cards.length, 5);
  assert.equal(shown(h), "K K 9 9 Q");
});

test("refuses fewer than 5 or more than 7 cards", () => {
  assert.throws(() => hand("As Kd 9h 7c"));
  assert.throws(() => hand("As Kd 9h 7c 3s 2d 4h 5c"));
});
