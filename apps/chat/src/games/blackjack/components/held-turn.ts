"use client";

import { useEffect, useMemo, useState } from "react";
import type { BlackjackTableView } from "@tim/casino";
import { nextHold, withHold, type Hold } from "../lib/held-turn";

type Shown = { view: BlackjackTableView | null; deadline: number | null };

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
  const [hold, setHold] = useState<Hold | null>(null);

  // During render, not in an effect, so not one frame shows the turn moving on.
  if (view !== last.view) {
    setLast({ view, deadline });
    setHold(nextHold(hold, last, view));
  }

  // Keyed on the hold itself, which later updates carry over unchanged, so it ends as its card lands.
  useEffect(() => {
    if (!hold) return;
    const t = setTimeout(() => setHold(null), holdMs);
    return () => clearTimeout(t);
  }, [hold, holdMs]);

  const shown = useMemo(
    () => (hold && view ? withHold(view, hold) : view),
    [hold, view],
  );
  return { view: shown, deadline: hold ? hold.deadline : deadline };
}
