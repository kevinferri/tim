import { Card } from "../cards";
import { SeatOccupant } from "../table";
import {
  HoldemHand,
  HoldemLegalActions,
  HoldemPhase,
  HoldemResult,
  HoldemStreet,
  holdemLegalActions,
  madeHand,
} from "./engine";
import { handName } from "./evaluate";

export type HoldemPlayerView = {
  seat: number;
  stack: number;
  streetBet: number;
  folded: boolean;
  allIn: boolean;
  /** Acted since the last bet or raise, so a client can tell who's next. */
  acted: boolean;
  /** null is a face-down card; a folded hand shows no cards, except to its own player. */
  cards: (Card | null)[];
  shown: boolean;
  /** The made hand's name, e.g. "Pair of queens": for your own hand and shown ones, once there's a flop. */
  handName: string | null;
  /** The five cards that make a shown hand once the board is out, to pick out the winner's. */
  bestCards: Card[] | null;
  /** Chips won, once the hand settles. */
  won: number | null;
};

export type HoldemHandView = {
  street: HoldemStreet;
  phase: HoldemPhase;
  button: number;
  smallBlind: number;
  bigBlind: number;
  board: Card[];
  /** Collected from earlier streets; this street's bets are still in front of the seats. */
  pot: number;
  currentBet: number;
  turn: number | null;
  /** What the player to act can do. */
  legal: HoldemLegalActions | null;
  runOut: boolean;
  result: HoldemResult | null;
  players: HoldemPlayerView[];
};

/** The hand as `viewerSeat` should see it: their own cards and shown ones face up, the rest face down. Pass null for someone not in the hand. */
export function holdemHandView(
  hand: HoldemHand,
  viewerSeat: number | null,
): HoldemHandView {
  const settled = hand.phase === "settled";
  return {
    street: hand.street,
    phase: hand.phase,
    button: hand.button,
    smallBlind: hand.smallBlind,
    bigBlind: hand.bigBlind,
    board: hand.board,
    pot: hand.players.reduce((sum, p) => sum + p.putIn - p.streetBet, 0),
    currentBet: hand.currentBet,
    turn: hand.turn,
    legal: hand.turn === null ? null : holdemLegalActions(hand, hand.turn),
    runOut: hand.runOut,
    result: hand.result,
    players: hand.players.map((p) => {
      const mine = p.seat === viewerSeat;
      const visible = p.shown || mine;
      const made =
        visible && (!p.folded || p.shown) ? madeHand(hand, p.seat) : null;
      return {
        seat: p.seat,
        stack: p.stack,
        streetBet: p.streetBet,
        folded: p.folded,
        allIn: p.allIn,
        acted: p.acted,
        cards: visible ? p.cards : p.folded ? [] : p.cards.map(() => null),
        shown: p.shown,
        handName: made ? handName(made) : null,
        bestCards:
          made && p.shown && hand.board.length === 5 ? made.cards : null,
        won: settled ? p.won : null,
      };
    }),
  };
}

export type HoldemTablePhase = "waiting" | "playing" | "results";

export type HoldemSeatView = {
  seat: number;
  occupant: SeatOccupant;
  /** All-time up/down in this game, in this circle. */
  net: number;
  leaving: boolean;
  /** Dealt into the hand in progress. */
  inHand: boolean;
};

export type HoldemTableView = {
  circleId: string;
  game: "texas-holdem";
  /** The server process: changes only when the server restarts, so a client can tell a restart from its own disconnect. */
  serverId: string;
  phase: HoldemTablePhase;
  /** Relative countdown for the current turn or pause, to avoid clock skew. */
  msLeft: number | null;
  /** Length SEAT_COUNT. */
  seats: (HoldemSeatView | null)[];
  hand: HoldemHandView | null;
  /** Tells hands apart: goes up with each deal and never repeats. null between hands. */
  handNumber: number | null;
  /** Seat to act, mirrored from the hand. */
  turn: number | null;
  blinds: { small: number; big: number };
};
