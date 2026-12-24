import { describe, expect, it } from "vitest";
import {
  applyHoldemAction,
  createShoe,
  dealHoldemHand,
  holdemHandView,
  nextStreet,
  type HoldemHand,
} from "@tim/casino";
import { betPresets, clampAmount, potTotal } from "./bet-amounts";

const deal = () =>
  dealHoldemHand(
    createShoe(1, () => 0.5),
    [0, 1, 2].map((seat) => ({ seat, userId: `u${seat}` })),
    0,
  );
const presets = (hand: HoldemHand) => {
  const view = holdemHandView(hand, hand.turn);
  const { call, bet, raise } = view.legal!;
  return betPresets(view, call ?? 0, (bet ?? raise)!).map((p) => [
    p.label,
    p.amount,
    p.legal,
  ]);
};

describe("betPresets", () => {
  it("sizes a raise as a call plus a share of the pot after it", () => {
    // Blinds 1 and 3, 3 to call: a pot raise is to 3 + (4 + 3) = 10.
    const hand = deal();
    expect(potTotal(holdemHandView(hand, 0))).toBe(4);
    expect(presets(hand)).toEqual([
      ["Min", 6, true],
      ["½ pot", 7, true],
      ["Pot", 10, true],
      ["All-in", 300, true],
    ]);
  });

  it("sizes an opening bet from the pot", () => {
    let hand = deal();
    hand = applyHoldemAction(hand, 0, { type: "fold" });
    hand = applyHoldemAction(hand, 1, { type: "call" });
    hand = nextStreet(applyHoldemAction(hand, 2, { type: "check" }));
    expect(presets(hand)).toEqual([
      ["Min", 3, true],
      ["½ pot", 3, true],
      ["Pot", 6, true],
      ["All-in", 297, true],
    ]);
  });

  it("marks a pot-sized raise past all-in as not legal", () => {
    const hand = applyHoldemAction(deal(), 0, { type: "raise", amount: 200 });
    const all = Object.fromEntries(presets(hand).map(([l, , ok]) => [l, ok]));
    expect(all).toEqual({
      Min: true,
      "½ pot": false,
      Pot: false,
      "All-in": true,
    });
  });
});

it("clamps an amount to the legal range", () => {
  const range = { min: 6, max: 300 };
  expect([0, 24, 999].map((n) => clampAmount(n, range))).toEqual([6, 24, 300]);
});
