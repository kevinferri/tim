export const SEAT_COUNT = 9;

export type TableGame = "blackjack" | "texas-holdem";

export type SeatOccupant = {
  userId: string;
  name: string | null;
  displayName: string;
  imageUrl: string | null;
  // ISO string: occupants come from the socket JWT and travel as JSON.
  createdAt: string;
};

export type TableRef = { circleId: string; game: TableGame };

/** `spectate`: see who's seated without playing; a spectator can't sit and doesn't keep a player seated. */
export type TableWatchPayload = TableRef & { spectate?: boolean };
export type TableUnwatchPayload = TableRef;
/** Omit `seat` to take the free seat closest to the middle of the table. */
export type TableSitPayload = TableRef & { seat?: number };
export type TableStandPayload = TableRef;
/** Errors the page handles itself instead of showing the message. */
export type TableErrorCode = "game_off";
/** Sent to one socket when its request was rejected. */
export type TableErrorPayload = TableRef & {
  message: string;
  code?: TableErrorCode;
  /** The answer to a TableAction; chat and seat errors come on this event too. */
  action?: true;
};
/** Sent to every watcher when the server shuts down mid-game. */
/** The table is closing for a restart; the client says so on the felt, and works out any refund from its last snapshot. */
export type TableClosingPayload = TableRef;

const TABLE_GAME_NAMES: Record<TableGame, string> = {
  blackjack: "Blackjack",
  "texas-holdem": "Texas Hold ’em",
};
export const isTableGame = (game: string): game is TableGame =>
  Object.prototype.hasOwnProperty.call(TABLE_GAME_NAMES, game);
export const tableGameName = (game: TableGame) => TABLE_GAME_NAMES[game];

/** The status a seated player shows. The text spade, not the emoji: it takes the status text's color. */
export const casinoStatus = (game: TableGame) =>
  `♠ At the casino playing ${tableGameName(game)}`;

const CASINO_STATUSES = new Set(
  (Object.keys(TABLE_GAME_NAMES) as TableGame[]).map(casinoStatus),
);
/** Whether a status is one a seat at any casino table set. */
export const isCasinoStatus = (status: string | null) =>
  status !== null && CASINO_STATUSES.has(status);

/** Table chat: quick remarks while playing. What people say is saved for 24 hours. */
export const TABLE_CHAT_MAX_LENGTH = 200;
/** How many of the last 24 hours' lines a newcomer gets on watch. */
export const TABLE_CHAT_KEPT = 50;
/** Something a player said. */
export type TableChatSay = {
  id: string;
  kind: "say";
  userId: string;
  name: string | null;
  displayName: string;
  imageUrl: string | null;
  text: string;
};
/** Who a table event is about, with what their avatar needs. */
export type TableChatPerson = Pick<
  SeatOccupant,
  "userId" | "name" | "displayName" | "imageUrl"
>;
/** Posted by the table itself when someone sits down or stands up. Live only: never saved. */
export type TableChatEvent = {
  id: string;
  kind: "joined" | "left";
} & TableChatPerson;
export type TableChatLine = TableChatSay | TableChatEvent;
export type TableChatSendPayload = TableRef & { text: string };
/** `recent`: what was said in the last 24 hours, sent on watch, replacing any lines the client has; otherwise one new line. */
export type TableChatPayload = TableRef &
  ({ recent: TableChatSay[] } | { line: TableChatLine });
