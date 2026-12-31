import { TableGame, isTableGame } from "@tim/casino";

/** Someone sat down at a circle's casino table. */
export type TableSatEvent = { type: "sat"; game: TableGame; circleId: string };

/** What happened in a game, stored in Message.gameEvent; the chat app draws the message from it. */
export type GameEvent = TableSatEvent;

/** Checks a Message.gameEvent column (untyped JSON); null if it's empty or a kind this build doesn't know. */
export function parseGameEvent(value: unknown): GameEvent | null {
  if (typeof value !== "object" || value === null) return null;
  const { type, game, circleId } = value as Record<string, unknown>;
  if (typeof game !== "string" || typeof circleId !== "string") return null;
  if (type === "sat" && isTableGame(game)) return { type, game, circleId };
  return null;
}

const TABLE_NAMES: Record<TableGame, string> = {
  blackjack: "blackjack",
  "texas-holdem": "hold ’em",
};

/** Follows the player's name wherever the card isn't drawn, like reply previews: "sat at the blackjack table". */
export function describeGameEvent(event: GameEvent): string {
  return `sat at the ${TABLE_NAMES[event.game]} table`;
}
