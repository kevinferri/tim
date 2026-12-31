import { describe, expect, it } from "vitest";
import {
  applyHoldemAction,
  createShoe,
  dealHoldemHand,
  foldSeat,
  holdemHandView,
  type HoldemAction,
  type HoldemHand,
  type HoldemTableView,
} from "@tim/casino";
import { lastAction } from "./last-action";

// Seat 0 has the button, 1 and 2 the blinds; seat 0 is first to act.
const deal = () =>
  dealHoldemHand(
    createShoe(1, () => 0.5),
    [0, 1, 2].map((seat) => ({ seat, userId: `u${seat}` })),
    0,
  );
const view = (hand: HoldemHand, handNumber = 1) =>
  ({
    hand: holdemHandView(hand, null),
    handNumber,
    turn: hand.turn,
  }) as HoldemTableView;

/** Plays the actions in turn and returns what each one reads as. */
const read = (...actions: HoldemAction[]) => {
  let hand = deal();
  return actions.map((action) => {
    const before = hand;
    hand = applyHoldemAction(hand, hand.turn!, action);
    return lastAction(view(before), view(hand))?.text;
  });
};

describe("lastAction", () => {
  it("names calls, raises and folds", () => {
    expect(
      read({ type: "raise", amount: 12 }, { type: "call" }, { type: "fold" }),
    ).toEqual(["Raise to 12", "Call", "Fold"]);
  });

  it("reads a check and a call that end the street", () => {
    expect(read({ type: "call" }, { type: "call" }, { type: "check" })).toEqual(
      ["Call", "Call", "Check"],
    );
  });

  it("names an all-in raise and an all-in call", () => {
    expect(
      read({ type: "raise", amount: 300 }, { type: "fold" }, { type: "call" }),
    ).toEqual(["All-in", "Fold", "All-in"]);
  });

  it("says nothing when the turn hasn't moved", () => {
    const hand = deal();
    expect(lastAction(view(hand), view(hand))).toBeNull();
    // The big blind leaving out of turn isn't the player to act acting.
    expect(lastAction(view(hand), view(foldSeat(hand, 2)))).toBeNull();
  });

  it("says nothing across two different hands, even with the same button", () => {
    const hand = deal();
    const next = applyHoldemAction(hand, 0, { type: "fold" });
    expect(lastAction(view(hand, 1), view(next, 1))?.text).toBe("Fold");
    expect(lastAction(view(hand, 1), view(next, 3))).toBeNull();
  });
});
