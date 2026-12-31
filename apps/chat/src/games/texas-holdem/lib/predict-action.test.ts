import { describe, expect, it } from "vitest";
import {
  applyHoldemAction,
  createShoe,
  dealHoldemHand,
  holdemHandView,
  nextStreet,
  type HoldemAction,
  type HoldemHand,
  type HoldemTableView,
} from "@tim/casino";
import { chipMoves } from "./pot-chips";
import { lastAction } from "./last-action";
import { predictAction } from "./predict-action";

// Seat 0 has the button, 1 and 2 the blinds; seat 0 is first to act.
const deal = (seats = [0, 1, 2]) =>
  dealHoldemHand(
    createShoe(1, () => 0.5),
    seats.map((seat) => ({ seat, userId: `u${seat}` })),
    0,
  );
const view = (hand: HoldemHand, seat: number) =>
  ({
    hand: holdemHandView(hand, seat),
    turn: hand.turn,
  }) as HoldemTableView;

/** Plays the actions, checking each prediction against the engine; returns the hand. */
const play = (start: HoldemHand, ...actions: HoldemAction[]) =>
  actions.reduce((hand, action) => {
    const seat = hand.turn!;
    const before = view(hand, seat);
    const predicted = predictAction(before, seat, action)!;
    const next = applyHoldemAction(hand, seat, action);
    const after = view(next, seat);

    expect(predicted.turn).toBe(after.turn);
    expect(lastAction(before, predicted)).toEqual(lastAction(before, after));
    // The server's answer replays nothing: no second bubble, no second bet.
    expect(lastAction(predicted, after)).toBeNull();
    expect(chipMoves(predicted, after).filter((m) => m.kind === "bet")).toEqual(
      [],
    );
    if (next.phase === "betting") {
      expect({ ...predicted.hand, legal: null }).toEqual({
        ...after.hand,
        legal: null,
      });
    }
    return next.phase === "street-over" && !next.runOut
      ? nextStreet(next)
      : next;
  }, start);

describe("predictAction", () => {
  it("matches the engine through calls, checks, bets, raises and folds", () => {
    const end = play(
      deal(),
      { type: "call" },
      { type: "call" },
      { type: "check" },
      { type: "check" },
      { type: "bet", amount: 6 },
      { type: "raise", amount: 20 },
      { type: "fold" },
      { type: "call" },
      { type: "check" },
      { type: "bet", amount: 30 },
      { type: "fold" },
    );
    expect(end.phase).toBe("settled");
  });

  it("matches the engine when players are all-in", () => {
    const end = play(
      deal(),
      { type: "raise", amount: 300 },
      { type: "call" },
      { type: "call" },
    );
    expect(end.runOut).toBe(true);
  });

  it("matches the engine heads-up", () => {
    play(
      deal([0, 1]),
      { type: "call" },
      { type: "raise", amount: 9 },
      { type: "call" },
      { type: "check" },
      { type: "check" },
    );
  });

  it("predicts nothing out of turn or for an illegal move", () => {
    const before = view(deal(), 0);
    expect(predictAction(before, 1, { type: "call" })).toBeNull();
    expect(predictAction(before, 0, { type: "check" })).toBeNull();
    expect(predictAction(before, 0, { type: "raise", amount: 4 })).toBeNull();
  });
});
