"use client";

// Registers games with the Game room. The only place that knows every game.
import type { ParsedCommand } from "@tim/commands";
import type { GameEvent } from "@tim/game-events";
import {
  GameRoomButton as GameRoomButtonBase,
  GameRoomSheet,
  type GameDefinition,
} from "@/games/game-room";
import { blackjackGame } from "@/games/blackjack";
import { samePageGame, samePageNotificationCopy } from "@/games/same-page";
import { texasHoldemGame } from "@/games/texas-holdem";
import { wordsmithGame, wordsmithNotificationCopy } from "@/games/wordsmith";

const GAMES: GameDefinition[] = [
  samePageGame,
  wordsmithGame,
  blackjackGame,
  texasHoldemGame,
];

/** Runs a game's slash command in the browser; false means send it as a normal message. */
export function runGameCommand(
  parsed: ParsedCommand,
  circleId: string,
): boolean {
  const game = GAMES.find((g) => g.command?.name === parsed.name);
  return game?.command?.run(parsed.prompt, circleId) ?? false;
}

/** The body of a message a game posted. */
export function GameEventCard({ event }: { event: GameEvent }) {
  const Card = GAMES.find((g) => g.id === event.game)?.EventCard;
  return Card ? <Card event={event} /> : null;
}

/** Copy for every game's circle-level notifications, keyed by NotificationType. */
export const gameNotificationCopy = {
  ...samePageNotificationCopy,
  ...wordsmithNotificationCopy,
};

export function GameRoomSheetHost({ circleId }: { circleId: string }) {
  return <GameRoomSheet circleId={circleId} games={GAMES} />;
}

export function GameRoomButton(props: {
  circleId: string;
  placement: "header" | "rail";
  className?: string;
}) {
  return <GameRoomButtonBase {...props} games={GAMES} />;
}
