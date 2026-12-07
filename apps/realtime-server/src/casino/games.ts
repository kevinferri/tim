import { TableGame } from "@tim/casino";
import { BaseSeat, Table, TableDeps } from "./table";
import { BlackjackTable, parseBlackjackAction } from "./blackjack-table";
import { HoldemTable, parseHoldemAction } from "./holdem-table";

export type AnyTable = Table<BaseSeat, unknown, any>;

type TableKind = {
  create(circleId: string, deps: TableDeps): AnyTable;
  /** Checks a client's action payload; null if it isn't one of this game's actions. */
  parseAction(action: unknown): unknown;
};

// Games with a live table; a TableGame missing here is refused like an unknown one.
const TABLE_KINDS: Partial<Record<TableGame, TableKind>> = {
  blackjack: {
    create: (circleId, deps) => new BlackjackTable(circleId, deps),
    parseAction: parseBlackjackAction,
  },
  "texas-holdem": {
    create: (circleId, deps) => new HoldemTable(circleId, deps),
    parseAction: parseHoldemAction,
  },
};

export const isPlayableGame = (game: unknown): game is TableGame =>
  typeof game === "string" &&
  Object.prototype.hasOwnProperty.call(TABLE_KINDS, game);

export function tableKind(game: TableGame): TableKind {
  const kind = TABLE_KINDS[game];
  if (!kind) throw new Error(`casino: no table for ${game}`);
  return kind;
}
