"use client";

import { useEffect, useState } from "react";
import type { HoldemTableView } from "@tim/casino";
import { reducedMotion } from "@/games/casino";
import { lastAction } from "../lib/last-action";

// After a fold, a beat before the next turn shows, as the dealer sweeps the cards into the muck.
const FOLD_BEAT_MS = 700;

/** Whose turn to show: as the server says, except nobody's for a beat after a fold. Live only. */
export function useShownTurn(view: HoldemTableView | null, live: boolean) {
  const [prev, setPrev] = useState(view);
  // The update whose turn is held back.
  const [held, setHeld] = useState<HoldemTableView | null>(null);
  if (view !== prev) {
    setPrev(view);
    const stillHeld =
      !!held &&
      view?.turn === held.turn &&
      view?.hand?.button === held.hand?.button &&
      view?.hand?.street === held.hand?.street;
    const folded =
      live &&
      !!prev &&
      !!view &&
      view.turn !== null &&
      lastAction(prev, view)?.text === "Fold" &&
      !reducedMotion();
    if (folded) setHeld(view);
    else if (!stillHeld && held) setHeld(null);
  }
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), FOLD_BEAT_MS);
    return () => clearTimeout(timer);
  }, [held]);
  return held ? null : (view?.turn ?? null);
}
