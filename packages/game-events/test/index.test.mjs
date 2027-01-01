import { test } from "node:test";
import assert from "node:assert/strict";
import { describeGameEvent, parseGameEvent } from "../dist/index.js";

const sat = { type: "sat", game: "blackjack", circleId: "c1" };
const finished = {
  type: "finished",
  game: "wordsmith",
  circleId: "c1",
  gameDate: "2026-12-30",
  solved: true,
  scores: [
    ["miss", "near", "miss", "miss", "hit"],
    ["hit", "hit", "hit", "hit", "hit"],
  ],
};

test("parseGameEvent keeps known events, without extra fields", () => {
  assert.deepEqual(parseGameEvent(sat), sat);
  assert.deepEqual(parseGameEvent({ ...sat, extra: 1 }), sat);
  assert.deepEqual(parseGameEvent(finished), finished);
});

test("parseGameEvent rejects anything else", () => {
  for (const value of [
    null,
    undefined,
    "sat",
    [],
    {},
    { ...sat, type: "won" },
    { ...sat, game: "roulette" },
    { ...sat, game: "toString" },
    { ...sat, circleId: 1 },
    { ...finished, game: "blackjack" },
    { ...finished, gameDate: undefined },
    { ...finished, scores: [] },
    { ...finished, scores: [["hit", "crane"]] },
  ]) {
    assert.equal(parseGameEvent(value), null);
  }
});

test("describeGameEvent reads on from the player's name", () => {
  assert.equal(describeGameEvent(sat), "sat at the blackjack table");
  assert.equal(
    describeGameEvent({ ...sat, game: "texas-holdem" }),
    "sat at the hold ’em table",
  );
  assert.equal(describeGameEvent(finished), "solved Wordsmith in 2 guesses");
  assert.equal(
    describeGameEvent({ ...finished, scores: finished.scores.slice(1) }),
    "solved Wordsmith in 1 guess",
  );
  assert.equal(
    describeGameEvent({ ...finished, solved: false }),
    "didn’t solve Wordsmith",
  );
});
