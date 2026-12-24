"use client";

import { create } from "zustand";
import type { TableGame } from "@tim/casino";
import { useGameRoomStore } from "@/games/game-room";

export type CasinoView = "play" | "standings" | "settings";

type ViewState = {
  /** The tab picked; shared across circles, so the panel may show another. */
  view: CasinoView;
  /** The tab actually on screen; null while loading or off. */
  shown: CasinoView | null;
};

const INITIAL: ViewState = { view: "play", shown: null };

const useStore = create<Partial<Record<TableGame, ViewState>>>(() => ({}));

const patch = (game: TableGame, change: Partial<ViewState>) =>
  useStore.setState((s) => ({
    [game]: { ...(s[game] ?? INITIAL), ...change },
  }));

/** Each game's panel keeps its own tab. */
export const useCasinoView = (game: TableGame) =>
  useStore((s) => s[game] ?? INITIAL);

export const setCasinoView = (game: TableGame, view: CasinoView) =>
  patch(game, { view });

export const setShownCasinoView = (game: TableGame, shown: CasinoView | null) =>
  patch(game, { shown });

function openCasinoGame(game: TableGame, view: CasinoView) {
  setCasinoView(game, view);
  useGameRoomStore.getState().openGame(game);
}

/** A casino game's slash command: `standings` opens that tab, anything else opens Play. */
export function runCasinoCommand(game: TableGame, prompt: string) {
  const token = prompt.trim().split(/\s+/)[0]?.toLowerCase();
  openCasinoGame(game, token === "standings" ? "standings" : "play");
  return true;
}
