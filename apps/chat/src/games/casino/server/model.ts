import type { TableGame } from "@tim/casino";
import { isCircleAdmin, isGameEnabled } from "@/games/game-room/server";

export async function getCasinoGameState(
  circleId: string,
  userId: string,
  game: TableGame,
) {
  const [enabled, isAdmin] = await Promise.all([
    isGameEnabled(circleId, game),
    isCircleAdmin(circleId, userId),
  ]);
  return { enabled, isAdmin };
}
