// Client calls and cache keys for the casino games' API routes, one per game at /api/circles/[circleId]/<game>.
import { tableGameName, type TableRef } from "@tim/casino";
import type { UpDownRow } from "./server/standings";

const url = ({ circleId, game }: TableRef, view?: "standings") =>
  `/api/circles/${circleId}/${game}${view ? `?view=${view}` : ""}`;

/** Prefix match: invalidating [game, circleId] also refreshes its standings. */
export const casinoGameQueryKey = ({ circleId, game }: TableRef) => [
  game,
  circleId,
];

export const casinoStandingsQueryKey = (ref: TableRef) => [
  ...casinoGameQueryKey(ref),
  "standings",
];

export type CasinoGameState = { enabled: boolean; isAdmin: boolean };

async function get<T>(ref: TableRef, view?: "standings") {
  const res = await fetch(url(ref, view));
  if (!res.ok) throw new Error(`Couldn’t load ${tableGameName(ref.game)}`);
  return (await res.json()) as T;
}

export const fetchCasinoGame = (ref: TableRef) => get<CasinoGameState>(ref);

export const fetchStandings = (ref: TableRef) =>
  get<{ standings: UpDownRow[] }>(ref, "standings").then((d) => d.standings);

export async function setCasinoGameEnabled(ref: TableRef, enabled: boolean) {
  const res = await fetch(url(ref), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: enabled ? "enable" : "disable" }),
  });
  if (!res.ok) throw new Error(`Couldn’t update ${tableGameName(ref.game)}`);
}
