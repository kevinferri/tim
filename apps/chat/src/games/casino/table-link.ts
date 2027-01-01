import type { TableRef } from "@tim/casino";

export const casinoTablePath = ({ circleId, game }: TableRef) =>
  `/circles/${encodeURIComponent(circleId)}/casino/${game}`;
