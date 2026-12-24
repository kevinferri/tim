"use client";

import type { TableGame } from "@tim/casino";
import { useCasinoView } from "../view-store";

const VIEW_LABELS = {
  play: "Play",
  standings: "Standings",
  settings: "Settings",
} as const;

/** The panel's current tab, after the game's name in the sheet header. */
export function CasinoTitleSuffix({ game }: { game: TableGame }) {
  const { shown } = useCasinoView(game);
  return shown && <> · {VIEW_LABELS[shown]}</>;
}
