import { describe, expect, it } from "vitest";
import type { HoldemTableView } from "@tim/casino";
import { chipMoves } from "./pot-chips";

type P = { stack: number; streetBet?: number; won?: number };
const view = (handNumber: number, players: P[]) =>
  ({
    handNumber,
    hand: {
      players: players.map((p, seat) => ({
        seat,
        streetBet: 0,
        won: null,
        ...p,
      })),
    },
  }) as unknown as HoldemTableView;

describe("chipMoves", () => {
  it("posts the blinds as a hand starts", () => {
    const blinds = view(1, [
      { stack: 299, streetBet: 1 },
      { stack: 297, streetBet: 3 },
      { stack: 300 },
    ]);
    const expected = [
      { seat: 0, kind: "bet", amount: 1, onto: 0 },
      { seat: 1, kind: "bet", amount: 3, onto: 0 },
    ];
    expect(chipMoves(view(0, [{ stack: 100 }]), blinds)).toEqual(expected);
    expect(
      chipMoves({ hand: null } as unknown as HoldemTableView, blinds),
    ).toEqual(expected);
  });

  it("adds to a bet already out", () => {
    expect(
      chipMoves(
        view(1, [{ stack: 295, streetBet: 5 }]),
        view(1, [{ stack: 280, streetBet: 20 }]),
      ),
    ).toEqual([{ seat: 0, kind: "bet", amount: 15, onto: 5 }]);
  });

  it("collects everyone's bets with the call that ends the street", () => {
    expect(
      chipMoves(
        view(1, [
          { stack: 290, streetBet: 10 },
          { stack: 297, streetBet: 3 },
        ]),
        view(1, [{ stack: 290 }, { stack: 290 }]),
      ),
    ).toEqual([
      { seat: 0, kind: "collect", amount: 10 },
      { seat: 1, kind: "bet", amount: 7, onto: 3 },
      { seat: 1, kind: "collect", amount: 10 },
    ]);
  });

  it("returns the uncalled part of a bet and collects the rest, without the winnings", () => {
    expect(
      chipMoves(
        view(1, [
          { stack: 240, streetBet: 60 },
          { stack: 290, streetBet: 10 },
        ]),
        view(1, [{ stack: 310, won: 20 }, { stack: 290 }]),
      ),
    ).toEqual([
      { seat: 0, kind: "return", amount: 50 },
      { seat: 0, kind: "collect", amount: 10 },
      { seat: 1, kind: "collect", amount: 10 },
    ]);
  });

  it("is nothing for a check", () => {
    expect(
      chipMoves(view(1, [{ stack: 290 }]), view(1, [{ stack: 290 }])),
    ).toEqual([]);
  });
});
