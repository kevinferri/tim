"use client";

import { CommandName } from "@tim/commands";
import {
  CasinoGamePanel,
  CasinoTitleSuffix,
  TableInvite,
  runCasinoCommand,
} from "@/games/casino";
import type { GameDefinition } from "@/games/game-room";
import { BLACKJACK_GAME_ID } from "../lib/game-id";
import { BlackjackIcon } from "./icon";

export const blackjackGame: GameDefinition = {
  id: BLACKJACK_GAME_ID,
  name: "Blackjack",
  tagline: "Beat the dealer to 21",
  Icon: BlackjackIcon,
  category: "casino",
  Panel: ({ circleId }) => (
    <CasinoGamePanel
      circleId={circleId}
      game={BLACKJACK_GAME_ID}
      icon={<BlackjackIcon />}
      pitch="Pull up a seat and play against the dealer with your circle."
    />
  ),
  TitleSuffix: () => <CasinoTitleSuffix game={BLACKJACK_GAME_ID} />,
  command: {
    name: CommandName.Blackjack,
    run: (prompt) => runCasinoCommand(BLACKJACK_GAME_ID, prompt),
  },
};

export function BlackjackInvite({ circleId }: { circleId: string }) {
  return (
    <TableInvite
      table={{ circleId, game: BLACKJACK_GAME_ID }}
      copy="Sat at the blackjack table"
      Icon={BlackjackIcon}
    />
  );
}
