import type { TableGame } from "@tim/casino";
import { prismaClient } from "@/lib/prisma/client";

export type UpDownRow = {
  user: {
    id: string;
    displayName: string;
    name: string | null;
    imageUrl: string | null;
  };
  net: number;
  wagered: number;
  handsPlayed: number;
};

/** Each player's all-time up/down at one game in a circle; players with no hands at it are left out. */
export function getUpDownStandings(
  circleId: string,
  game: TableGame,
): Promise<UpDownRow[]> {
  return prismaClient.casinoPlayerStats.findMany({
    where: { circleId, game, handsPlayed: { gt: 0 } },
    select: {
      net: true,
      wagered: true,
      handsPlayed: true,
      user: {
        select: { id: true, displayName: true, name: true, imageUrl: true },
      },
    },
    orderBy: [{ net: "desc" }, { handsPlayed: "desc" }],
  });
}
