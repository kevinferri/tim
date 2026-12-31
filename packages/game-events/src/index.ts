import { TableGame, isTableGame } from "@tim/casino";

/** Someone sat down at a circle's casino table. */
export type TableSatEvent = { type: "sat"; game: TableGame; circleId: string };

/** hit = right letter, right spot; near = in the word elsewhere; miss = not in the word. */
export type LetterScore = "hit" | "near" | "miss";

/** Someone finished a day's Wordsmith. Scores only, never letters: people still playing see it too. */
export type WordsmithFinishedEvent = {
  type: "finished";
  game: "wordsmith";
  circleId: string;
  /** Eastern YYYY-MM-DD, the day whose word it was. */
  gameDate: string;
  solved: boolean;
  /** One row per guess. */
  scores: LetterScore[][];
};

/** What happened in a game, stored in Message.gameEvent; the chat app draws the message from it. */
export type GameEvent = TableSatEvent | WordsmithFinishedEvent;

const isScore = (value: unknown): value is LetterScore =>
  value === "hit" || value === "near" || value === "miss";

const isScoreGrid = (value: unknown): value is LetterScore[][] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((row) => Array.isArray(row) && row.every(isScore));

/** Checks a Message.gameEvent column (untyped JSON); null if it's empty or a kind this build doesn't know. */
export function parseGameEvent(value: unknown): GameEvent | null {
  if (typeof value !== "object" || value === null) return null;
  const { type, game, circleId, gameDate, solved, scores } = value as Record<
    string,
    unknown
  >;
  if (typeof game !== "string" || typeof circleId !== "string") return null;
  if (type === "sat" && isTableGame(game)) return { type, game, circleId };
  if (
    type === "finished" &&
    game === "wordsmith" &&
    typeof gameDate === "string" &&
    typeof solved === "boolean" &&
    isScoreGrid(scores)
  ) {
    return { type, game, circleId, gameDate, solved, scores };
  }
  return null;
}

const TABLE_NAMES: Record<TableGame, string> = {
  blackjack: "blackjack",
  "texas-holdem": "hold ’em",
};

/** Follows the player's name wherever the card isn't drawn, like reply previews: "sat at the blackjack table". */
export function describeGameEvent(event: GameEvent): string {
  if (event.type === "finished") {
    const guesses = event.scores.length;
    return event.solved
      ? `solved Wordsmith in ${guesses} ${guesses === 1 ? "guess" : "guesses"}`
      : "didn’t solve Wordsmith";
  }
  return `sat at the ${TABLE_NAMES[event.game]} table`;
}
