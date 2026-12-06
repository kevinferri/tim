import type { BlackjackTableView } from "@tim/casino";

/** The turn as it read before a turn-ending card, kept on show until that card lands. */
export type Hold = {
  turn: BlackjackTableView["turn"];
  dealer: BlackjackTableView["dealer"];
  turnActions: BlackjackTableView["turnActions"];
  deadline: number | null;
};

/** Whether this update's new card also ended the turn (a bust, 21, or a double), and if it was a double. */
export function turnEndedByCard(
  prev: BlackjackTableView,
  next: BlackjackTableView,
) {
  if (prev.phase !== "players" || !prev.turn) return null;
  const { seat, hand } = prev.turn;
  const before = prev.seats[seat]?.hands;
  const after = next.seats[seat]?.hands;
  if (!before?.[hand] || !after?.[hand] || before.length !== after.length)
    return null;
  if (after[hand].cards.length <= before[hand].cards.length) return null;
  const stillPlaying =
    next.phase === "players" &&
    next.turn?.seat === seat &&
    next.turn.hand === hand;
  return stillPlaying ? null : { doubled: after[hand].doubled };
}

/**
 * The hold after an update: a turn-ending card that flies in starts one; any other update keeps the current one
 * (the same object, so its timer keeps running) until a new round.
 */
export function nextHold(
  hold: Hold | null,
  prev: { view: BlackjackTableView | null; deadline: number | null },
  next: BlackjackTableView | null,
  /** The new card flies in (not a reconnect's first snapshot or reduced motion): with none, there's nothing to wait for. */
  dealt: boolean,
): Hold | null {
  if (!next || next.phase === "betting" || next.phase === "waiting")
    return null;
  const ended = dealt && prev.view && turnEndedByCard(prev.view, next);
  if (!ended) return hold;
  return {
    turn: prev.view!.turn,
    dealer: prev.view!.dealer,
    // What a hit that didn't end the turn would leave lit; a double never leaves any.
    turnActions: ended.doubled
      ? []
      : prev.view!.turnActions.filter((a) => a === "hit" || a === "stand"),
    deadline: prev.deadline,
  };
}

/** The view with the held turn on show: everything else (the cards, seats, bets) is the latest. */
export function withHold(
  view: BlackjackTableView,
  hold: Hold,
): BlackjackTableView {
  return {
    ...view,
    phase: "players",
    turn: hold.turn,
    dealer: hold.dealer,
    turnActions: hold.turnActions,
  };
}
