"use client";

import { useEffect, useState } from "react";
import type { BlackjackTableView } from "@tim/casino";

type Shown = { view: BlackjackTableView | null; deadline: number | null };

/** The hand whose new card also ended the turn (a bust, 21, or a double), if this update did that. */
function turnEndedByCard(prev: BlackjackTableView, next: BlackjackTableView) {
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
 * The table as it should read while a turn-ending card is still in flight: the turn, its timer, its moves and
 * the dealer stay as they were until the card lands, so a bust or 21 looks like any other hit until then.
 */
export function useHeldTurn(
  view: BlackjackTableView | null,
  deadline: number | null,
  holdMs: number,
): Shown {
  const [last, setLast] = useState<Shown>({ view, deadline });
  const [held, setHeld] = useState<Shown | null>(null);

  // During render, not in an effect, so not one frame shows the turn moving on.
  if (view !== last.view) {
    setLast({ view, deadline });
    const ended = last.view && view && turnEndedByCard(last.view, view);
    setHeld(
      ended && last.view && view
        ? {
            view: {
              ...view,
              phase: "players",
              turn: last.view.turn,
              dealer: last.view.dealer,
              // What a hit that didn't end the turn would leave lit; a double never leaves any.
              turnActions: ended.doubled
                ? []
                : last.view.turnActions.filter(
                    (a) => a === "hit" || a === "stand",
                  ),
            },
            deadline: last.deadline,
          }
        : null,
    );
  }

  useEffect(() => {
    if (!held) return;
    const t = setTimeout(() => setHeld(null), holdMs);
    return () => clearTimeout(t);
  }, [held, holdMs]);

  return held ?? { view, deadline };
}
