import type { ComingSoonGame } from "@/games/game-room";
import { TEXAS_HOLDEM_GAME_ID } from "../lib/game-id";
import { TexasHoldemIcon } from "./icon";

export const texasHoldemGame: ComingSoonGame = {
  id: TEXAS_HOLDEM_GAME_ID,
  name: "Texas Hold ’em",
  tagline: "Poker night with your circle",
  category: "casino",
  Icon: TexasHoldemIcon,
};
