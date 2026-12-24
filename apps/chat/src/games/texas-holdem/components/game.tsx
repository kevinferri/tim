"use client";

import { CommandName } from "@tim/commands";
import {
  CasinoGamePanel,
  CasinoTitleSuffix,
  TableInvite,
  runCasinoCommand,
} from "@/games/casino";
import type { GameDefinition } from "@/games/game-room";
import { TEXAS_HOLDEM_GAME_ID } from "../lib/game-id";
import { TexasHoldemIcon } from "./icon";

export const texasHoldemGame: GameDefinition = {
  id: TEXAS_HOLDEM_GAME_ID,
  name: "Texas Hold ’em",
  tagline: "Poker night with your circle",
  Icon: TexasHoldemIcon,
  category: "casino",
  Panel: ({ circleId }) => (
    <CasinoGamePanel
      circleId={circleId}
      game={TEXAS_HOLDEM_GAME_ID}
      icon={<TexasHoldemIcon />}
      pitch="Pull up a seat and play a few hands with your circle."
    />
  ),
  TitleSuffix: () => <CasinoTitleSuffix game={TEXAS_HOLDEM_GAME_ID} />,
  command: {
    name: CommandName.Holdem,
    run: (prompt) => runCasinoCommand(TEXAS_HOLDEM_GAME_ID, prompt),
  },
};

export function TexasHoldemInvite({ circleId }: { circleId: string }) {
  return (
    <TableInvite
      table={{ circleId, game: TEXAS_HOLDEM_GAME_ID }}
      copy="Sat at the hold ’em table"
      Icon={TexasHoldemIcon}
    />
  );
}
