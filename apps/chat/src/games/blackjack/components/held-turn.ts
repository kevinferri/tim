"use client";

import { useEffect, useMemo, useState } from "react";
import type { BlackjackTableView } from "@tim/casino";
import { nextHold, withHold, type Hold } from "../lib/held-turn";

type Shown = { view: BlackjackTableView | null; deadline: number | null };

// Matches DealProvider: cards only fly once a snapshot has shown while connected, and never under reduced motion.
const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The table as it should read while a turn-ending card is still in flight: the turn, its timer, its moves and
 * the dealer stay as they were until the card lands, so a bust or 21 looks like any other hit until then.
 */
export function useHeldTurn(
  view: BlackjackTableView | null,
  deadline: number | null,
  holdMs: number,
  live: boolean,
): Shown {
  const [last, setLast] = useState({ view, deadline, live });
  const [hold, setHold] = useState<Hold | null>(null);

  // During render, not in an effect, so not one frame shows the turn moving on.
  if (view !== last.view || live !== last.live) {
    setLast({ view, deadline, live });
    // As DealProvider decides: the last render was live with a snapshot on the table.
    const dealt = last.live && last.view !== null && !reducedMotion();
    if (view !== last.view) setHold(nextHold(hold, last, view, dealt));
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
