"use client";

import { useMemo, useState } from "react";
import { SEAT_COUNT } from "@tim/casino";
import {
  isReleased,
  isWide,
  type CardSize,
  type Dock,
  type Hold,
  type Size,
} from "@/games/casino";
import { PHONE_SIZE, tableCardSize } from "../lib/card-size";

/** The table's card size, fitted to how many are seated and this felt; it only changes between hands. */
export function useCardSize({
  felt,
  opponents,
  hold,
  dock,
}: {
  felt: Size | null;
  /** null before the first snapshot. */
  opponents: number | null;
  hold: Hold;
  /** The open bet menu. */
  dock: Dock;
}): CardSize {
  // Before the first snapshot, sized for a full table, so the real one only grows the cards.
  const count = opponents ?? SEAT_COUNT - 1;
  const wide = isWide();
  const target = useMemo(
    () => (felt && wide ? tableCardSize(felt, count, dock) : PHONE_SIZE),
    [felt, wide, count, dock],
  );
  // Refitted mid-hand only for a resized felt (the window, or the chat opening).
  const ready = opponents !== null && felt !== null;
  const [held, setHeld] = useState({ size: target, hold, ready, felt });
  const keep =
    held.ready && ready && held.felt === felt && !isReleased(held.hold, hold);
  const size = keep ? held.size : target;
  if (
    held.size !== size ||
    held.hold !== hold ||
    held.ready !== ready ||
    held.felt !== felt
  )
    setHeld({ size, hold, ready, felt });
  return size;
}
