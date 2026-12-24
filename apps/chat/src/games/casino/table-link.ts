import { isTableGame, type TableRef } from "@tim/casino";

const TABLE_PATH = /^\/circles\/([^/?#]+)\/casino\/([^/?#]+)$/;

export const casinoTablePath = ({ circleId, game }: TableRef) =>
  `/circles/${encodeURIComponent(circleId)}/casino/${game}`;

/** The table in a table path (what a sit-down message stores as its mediaUrl), or null. */
export function parseCasinoTablePath(path: string): TableRef | null {
  const [, circleId, game] = path.match(TABLE_PATH) ?? [];
  return circleId && isTableGame(game)
    ? { circleId: decodeURIComponent(circleId), game }
    : null;
}
