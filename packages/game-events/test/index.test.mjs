import { test } from "node:test";
import assert from "node:assert/strict";
import { describeGameEvent, parseGameEvent } from "../dist/index.js";

const sat = { type: "sat", game: "blackjack", circleId: "c1" };

test("parseGameEvent keeps known events, without extra fields", () => {
  assert.deepEqual(parseGameEvent(sat), sat);
  assert.deepEqual(parseGameEvent({ ...sat, extra: 1 }), sat);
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
});
