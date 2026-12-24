// Server entry point for Texas Hold 'em. Outside this folder, import only from here or ../index.ts.
import { isGameEnabled } from "@/games/game-room/server";
import { TEXAS_HOLDEM_GAME_ID } from "../lib/game-id";

export const isTexasHoldemEnabled = (circleId: string) =>
  isGameEnabled(circleId, TEXAS_HOLDEM_GAME_ID);
