// Server entry point for Blackjack. Outside this folder, import only from here or ../index.ts.
import { casinoGameRoute, getCasinoGameState } from "@/games/casino/server";
import { BLACKJACK_GAME_ID } from "../lib/game-id";

export const { GET, POST } = casinoGameRoute(BLACKJACK_GAME_ID);

export const getBlackjackState = (circleId: string, userId: string) =>
  getCasinoGameState(circleId, userId, BLACKJACK_GAME_ID);
