import { describe, expect, it } from "vitest";
import {
  SEAT_COUNT,
  type BlackjackHandView,
  type BlackjackPlayAction,
  type BlackjackSeatView,
  type BlackjackTableView,
  type Card,
} from "@tim/casino";
import { nextHold, turnEndedByCard, withHold } from "./held-turn";

const card = (rank: Card["rank"]): Card => ({ rank, suit: "spades" });

const hand = (
  ranks: Card["rank"][],
  extra: Partial<BlackjackHandView> = {},
): BlackjackHandView =>
  ({
    cards: ranks.map(card),
    bet: 10,
    doubled: false,
    outcome: null,
    payout: null,
    ...extra,
  }) as BlackjackHandView;

function view(
  seat0: BlackjackHandView[],
  {
    phase = "players",
    turn = { seat: 0, hand: 0 },
    turnActions = ["hit", "stand"],
    dealer = [card("9"), null],
    seat1 = [hand(["8", "8"])],
  }: {
    phase?: BlackjackTableView["phase"];
    turn?: BlackjackTableView["turn"];
    turnActions?: BlackjackPlayAction[];
    dealer?: (Card | null)[];
    seat1?: BlackjackHandView[];
  } = {},
): BlackjackTableView {
  const seats: (BlackjackSeatView | null)[] = Array(SEAT_COUNT).fill(null);
  seats[0] = { seat: 0, inRound: true, hands: seat0 } as BlackjackSeatView;
  seats[1] = { seat: 1, inRound: true, hands: seat1 } as BlackjackSeatView;
  return {
    phase,
    seats,
    turn,
    turnActions,
    dealer: { cards: dealer, total: null },
  } as BlackjackTableView;
}

const playing = view([hand(["10", "6"])], {
  turnActions: ["hit", "stand", "double"],
});
const toNext = { turn: { seat: 1, hand: 0 } };
const busted = view([hand(["10", "6", "K"], { outcome: "bust" })], toNext);

describe("turnEndedByCard", () => {
  it("catches a hit that busts and hands the turn on", () => {
    expect(turnEndedByCard(playing, busted)).toEqual({ doubled: false });
  });

  it("catches a hit to 21", () => {
    expect(
      turnEndedByCard(playing, view([hand(["10", "6", "5"])], toNext)),
    ).toEqual({ doubled: false });
  });

  it("catches a double", () => {
    const doubled = view([hand(["10", "6", "3"], { doubled: true })], toNext);
    expect(turnEndedByCard(playing, doubled)).toEqual({ doubled: true });
  });

  it("catches the last player's bust, which goes to the dealer", () => {
    const toDealer = view([hand(["10", "6", "K"], { outcome: "bust" })], {
      phase: "dealer",
      turn: null,
      dealer: [card("9"), card("7")],
    });
    expect(turnEndedByCard(playing, toDealer)).toEqual({ doubled: false });
  });

  it("catches a split hand's bust that moves on to its next hand", () => {
    const split = view([hand(["8", "5"]), hand(["8", "3"])]);
    const next = view(
      [hand(["8", "5", "K"], { outcome: "bust" }), hand(["8", "3"])],
      { turn: { seat: 0, hand: 1 } },
    );
    expect(turnEndedByCard(split, next)).toEqual({ doubled: false });
  });

  it("ignores a hit that keeps the turn", () => {
    expect(turnEndedByCard(playing, view([hand(["10", "6", "2"])]))).toBe(null);
  });

  it("ignores a stand or timeout, which deals no card", () => {
    expect(turnEndedByCard(playing, view([hand(["10", "6"])], toNext))).toBe(
      null,
    );
  });

  it("ignores a split, which adds a hand", () => {
    const pair = view([hand(["8", "8"])]);
    const split = view([hand(["8", "5"]), hand(["8", "3"])]);
    expect(turnEndedByCard(pair, split)).toBe(null);
  });
});

describe("nextHold", () => {
  const before = { view: playing, deadline: 5_000 };

  it("holds the turn, timer and dealer from before the busting card", () => {
    expect(nextHold(null, before, busted, true)).toEqual({
      turn: { seat: 0, hand: 0 },
      dealer: playing.dealer,
      turnActions: ["hit", "stand"],
      deadline: 5_000,
    });
  });

  it("leaves no move lit after a double", () => {
    const doubled = view([hand(["10", "6", "3"], { doubled: true })], toNext);
    expect(nextHold(null, before, doubled, true)?.turnActions).toEqual([]);
  });

  it("keeps the same hold through an update that arrives during it", () => {
    const hold = nextHold(null, before, busted, true)!;
    // Someone sits down at seat 2 while the card is in the air.
    const sat = { ...busted, seats: [...busted.seats] };
    sat.seats[2] = { seat: 2, inRound: false, hands: [] } as never;
    expect(nextHold(hold, { view: busted, deadline: 9_000 }, sat, true)).toBe(
      hold,
    );
  });

  it("keeps it through the dealer's turn starting", () => {
    const hold = nextHold(null, before, busted, true)!;
    const dealer = view([hand(["10", "6", "K"], { outcome: "bust" })], {
      phase: "dealer",
      turn: null,
      dealer: [card("9"), card("7")],
    });
    expect(nextHold(hold, { view: busted, deadline: null }, dealer, true)).toBe(
      hold,
    );
  });

  it("lets go when a new round starts", () => {
    const hold = nextHold(null, before, busted, true)!;
    const betting = view([], { phase: "betting", turn: null });
    expect(
      nextHold(hold, { view: busted, deadline: null }, betting, true),
    ).toBe(null);
  });

  it("starts nothing when the card doesn't fly in (reconnect, reduced motion)", () => {
    expect(nextHold(null, before, busted, false)).toBe(null);
  });

  it("starts nothing for an ordinary update", () => {
    expect(nextHold(null, before, view([hand(["10", "6", "2"])]), true)).toBe(
      null,
    );
  });
});

describe("withHold", () => {
  it("shows the held turn over the latest cards", () => {
    const hold = nextHold(
      null,
      { view: playing, deadline: 5_000 },
      busted,
      true,
    )!;
    const shown = withHold(busted, hold);
    expect(shown.phase).toBe("players");
    expect(shown.turn).toEqual({ seat: 0, hand: 0 });
    expect(shown.turnActions).toEqual(["hit", "stand"]);
    expect(shown.seats).toBe(busted.seats);
  });
});
