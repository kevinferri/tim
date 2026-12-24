// Server entry point for Texas Hold 'em. Outside this folder, import only from here or ../index.ts.
import { casinoGameRoute, getCasinoGameState } from "@/games/casino/server";
import { TEXAS_HOLDEM_GAME_ID } from "../lib/game-id";

export const { GET, POST } = casinoGameRoute(TEXAS_HOLDEM_GAME_ID);

export const getTexasHoldemState = (circleId: string, userId: string) =>
  getCasinoGameState(circleId, userId, TEXAS_HOLDEM_GAME_ID);
