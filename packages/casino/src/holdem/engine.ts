import { Card } from "../cards";
import {
  BIG_BLIND,
  HOLDEM_MIN_PLAYERS,
  SMALL_BLIND,
  STARTING_STACK,
} from "./constants";
import { PokerHand, bestHand, compareHands } from "./evaluate";

export type HoldemStreet = "preflop" | "flop" | "turn" | "river";

/** `street-over`: a betting round ended and the table deals the next street (or the showdown) with `nextStreet`. */
export type HoldemPhase = "betting" | "street-over" | "settled";

export type HoldemPlayer = {
  seat: number;
  userId: string;
  /** Server-only unless shown; views hide them (`holdemHandView`). */
  cards: Card[];
  /** Chips behind. */
  stack: number;
  /** Put in on this street; collected into the pot when the street ends. */
  streetBet: number;
  /** Put in this hand, this street included; the uncalled part of a bet comes back at the end. */
  putIn: number;
  folded: boolean;
  allIn: boolean;
  /** Acted since the last bet or raise; posting a blind doesn't count. */
  acted: boolean;
  /** Turned face up: at showdown, or when everyone left is all-in. */
  shown: boolean;
  /** Chips won from the pot; 0 until the hand settles. */
  won: number;
};

export type HoldemResult = {
  /** Seats that won the pot; more than one is a split pot. */
  winners: number[];
  /** False when everyone else folded. */
  showdown: boolean;
  /** Seats still in at showdown, in the order they show or muck. */
  showOrder: number[];
};

export type HoldemHand = {
  /** Server-only; never send to clients. */
  deck: Card[];
  button: number;
  smallBlind: number;
  bigBlind: number;
  /** Ascending seat; play goes to the left, i.e. up the seats and around. */
  players: HoldemPlayer[];
  board: Card[];
  street: HoldemStreet;
  phase: HoldemPhase;
  /** Seat to act, while betting. */
  turn: number | null;
  /** The highest street bet so far. */
  currentBet: number;
  /** The smallest raise increment allowed: the big blind, or the last full bet or raise. */
  minRaise: number;
  /** The last seat to bet or raise on this street. */
  lastAggressor: number | null;
  /** Everyone left is all-in: hands are face up and the board deals out without betting. */
  runOut: boolean;
  result: HoldemResult | null;
};

export type HoldemAction =
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  /** `amount` is the street total the bet or raise goes to, not the chips added. */
  | { type: "bet" | "raise"; amount: number };

export type HoldemAmountRange = { min: number; max: number };

export type HoldemLegalActions = {
  fold: boolean;
  check: boolean;
  /** Chips a call adds; null when there's nothing to call. */
  call: number | null;
  /** "To" totals; max is all-in. */
  bet: HoldemAmountRange | null;
  raise: HoldemAmountRange | null;
};

export type HoldemEntry = { seat: number; userId: string };

export type HoldemSeatResult = {
  seat: number;
  userId: string;
  putIn: number;
  won: number;
  net: number;
};

/** The seat after `previous` among `seats` (the button moves one to the left); the lowest seat for a first hand. */
export function nextButton(previous: number | null, seats: number[]): number {
  if (seats.length === 0) throw new Error("No seats");
  const sorted = [...seats].sort((a, b) => a - b);
  if (previous === null) return sorted[0];
  return sorted.find((s) => s > previous) ?? sorted[0];
}

/** Deals a hand: posts the blinds and two cards each. `deck` is shuffled by the caller. */
export function dealHoldemHand(
  deck: readonly Card[],
  entries: readonly HoldemEntry[],
  button: number,
): HoldemHand {
  if (entries.length < HOLDEM_MIN_PLAYERS) {
    throw new Error(`Need ${HOLDEM_MIN_PLAYERS} players to deal`);
  }
  const seats = new Set(entries.map((e) => e.seat));
  if (seats.size !== entries.length) throw new Error("Duplicate seat");
  if (!seats.has(button)) throw new Error(`Button ${button} isn't dealt in`);

  const sorted = [...entries].sort((a, b) => a.seat - b.seat);
  const order = sorted.map((e) => e.seat);
  // Heads-up, the button posts the small blind.
  const smallBlind = order.length === 2 ? button : seatAfter(order, button);
  const bigBlind = seatAfter(order, smallBlind);

  let rest = deck.slice();
  const take = () => {
    const card = rest.shift();
    if (!card) throw new Error("Deck is empty");
    return card;
  };
  // One card at a time, starting left of the button.
  const dealOrder = rotateFrom(order, seatAfter(order, button));
  const cards = new Map<number, Card[]>(order.map((s) => [s, []]));
  for (let round = 0; round < 2; round++) {
    for (const seat of dealOrder) cards.get(seat)!.push(take());
  }

  const players = sorted.map((e): HoldemPlayer => {
    const blind =
      e.seat === smallBlind ? SMALL_BLIND : e.seat === bigBlind ? BIG_BLIND : 0;
    return {
      seat: e.seat,
      userId: e.userId,
      cards: cards.get(e.seat)!,
      stack: STARTING_STACK - blind,
      streetBet: blind,
      putIn: blind,
      folded: false,
      allIn: false,
      acted: false,
      shown: false,
      won: 0,
    };
  });

  const hand: HoldemHand = {
    deck: rest,
    button,
    smallBlind,
    bigBlind,
    players,
    board: [],
    street: "preflop",
    phase: "betting",
    turn: null,
    currentBet: BIG_BLIND,
    minRaise: BIG_BLIND,
    lastAggressor: null,
    runOut: false,
    result: null,
  };
  // Before the flop, the first to act is left of the big blind (heads-up, that's the button).
  return { ...hand, turn: nextToAct(hand, bigBlind) };
}

export function holdemLegalActions(
  hand: HoldemHand,
  seat: number,
): HoldemLegalActions | null {
  if (hand.phase !== "betting" || hand.turn !== seat) return null;
  const p = player(hand, seat);
  const toCall = hand.currentBet - p.streetBet;
  const allInTo = p.streetBet + p.stack;
  const range = (min: number) => ({
    min: Math.min(min, allInTo),
    max: allInTo,
  });
  return {
    fold: true,
    check: toCall === 0,
    call: toCall > 0 ? Math.min(toCall, p.stack) : null,
    bet: hand.currentBet === 0 && p.stack > 0 ? range(BIG_BLIND) : null,
    raise:
      hand.currentBet > 0 && p.stack > toCall
        ? range(hand.currentBet + hand.minRaise)
        : null,
  };
}

/** What a turn that ran out does: check if it can, otherwise fold. */
export function timeoutAction(hand: HoldemHand, seat: number): HoldemAction {
  return holdemLegalActions(hand, seat)?.check
    ? { type: "check" }
    : { type: "fold" };
}

/** Throws on an illegal action. */
export function applyHoldemAction(
  hand: HoldemHand,
  seat: number,
  action: HoldemAction,
): HoldemHand {
  const legal = holdemLegalActions(hand, seat);
  if (!legal) throw new Error(`Not seat ${seat}'s turn`);
  const p = player(hand, seat);
  let next: HoldemHand;
  switch (action.type) {
    case "fold":
      next = update(hand, seat, { folded: true, acted: true });
      break;
    case "check":
      if (!legal.check) throw new Error("Can't check facing a bet");
      next = update(hand, seat, { acted: true });
      break;
    case "call":
      if (legal.call === null) throw new Error("Nothing to call");
      next = putChips(hand, seat, p.streetBet + legal.call);
      break;
    case "bet":
    case "raise": {
      const range = legal[action.type];
      const { amount } = action;
      if (!range) throw new Error(`Can't ${action.type} now`);
      if (
        !Number.isInteger(amount) ||
        amount < range.min ||
        amount > range.max
      ) {
        throw new Error(
          `${action.type} must be from ${range.min} to ${range.max}, got ${amount}`,
        );
      }
      const increment = amount - hand.currentBet;
      next = putChips(hand, seat, amount);
      next = {
        ...next,
        currentBet: amount,
        // An all-in short of a full raise doesn't change the minimum raise.
        minRaise: Math.max(hand.minRaise, increment),
        lastAggressor: seat,
        // Everyone else has to answer the new bet.
        players: next.players.map((q) =>
          q.seat === seat ? q : { ...q, acted: false },
        ),
      };
      break;
    }
    default:
      throw new Error(`Unknown action ${(action as { type?: unknown }).type}`);
  }
  return advance(next, seat);
}

/** Folds a player who left, even out of turn; an all-in player stays in, as nothing is left to decide. */
export function foldSeat(hand: HoldemHand, seat: number): HoldemHand {
  if (hand.phase === "settled") return hand;
  const p = player(hand, seat);
  if (p.folded || p.allIn) return hand;
  if (hand.phase === "betting" && hand.turn === seat) {
    return applyHoldemAction(hand, seat, { type: "fold" });
  }
  const folded = update(hand, seat, { folded: true, acted: true });
  if (live(folded).length === 1) return settleFold(folded);
  // Between streets, the fold can leave one player who could bet against an all-in: that's a run-out now.
  if (folded.phase === "street-over") return endStreet(folded);
  // Whoever's turn it is still has to act, unless the fold closed the round.
  return bettingDone(folded) ? endStreet(folded) : folded;
}

/** Deals the next street once a betting round is over, or settles at showdown after the river. */
export function nextStreet(hand: HoldemHand): HoldemHand {
  if (hand.phase !== "street-over") throw new Error("Betting isn't over");
  if (hand.street === "river") return settleShowdown(hand);

  const deck = hand.deck.slice();
  const take = () => {
    const card = deck.shift();
    if (!card) throw new Error("Deck is empty");
    return card;
  };
  take(); // burn
  const street: HoldemStreet =
    hand.street === "preflop"
      ? "flop"
      : hand.street === "flop"
        ? "turn"
        : "river";
  const dealt = street === "flop" ? [take(), take(), take()] : [take()];
  const next: HoldemHand = {
    ...hand,
    deck,
    street,
    board: [...hand.board, ...dealt],
    currentBet: 0,
    minRaise: BIG_BLIND,
    lastAggressor: null,
    players: hand.players.map((p) => ({ ...p, acted: false })),
  };
  if (next.runOut) return next;
  // After the flop, the first to act is left of the button.
  return { ...next, phase: "betting", turn: nextToAct(next, next.button) };
}

/** Each player's result once the hand is settled; the nets sum to 0. */
export function holdemResults(hand: HoldemHand): HoldemSeatResult[] {
  if (hand.phase !== "settled") throw new Error("Hand isn't settled");
  return hand.players.map((p) => ({
    seat: p.seat,
    userId: p.userId,
    putIn: p.putIn,
    won: p.won,
    net: p.won - p.putIn,
  }));
}

/** The best five-card hand a player has made, once there's a flop. */
export function madeHand(hand: HoldemHand, seat: number): PokerHand | null {
  if (hand.board.length < 3) return null;
  return bestHand([...player(hand, seat).cards, ...hand.board]);
}

/** Moves the turn on after `from` acted, or ends the street or the hand. */
function advance(hand: HoldemHand, from: number): HoldemHand {
  if (live(hand).length === 1) return settleFold(hand);
  if (bettingDone(hand)) return endStreet(hand);
  return { ...hand, turn: nextToAct(hand, from) };
}

function canAct(p: HoldemPlayer) {
  return !p.folded && !p.allIn;
}

function needsToAct(hand: HoldemHand, p: HoldemPlayer) {
  return canAct(p) && (!p.acted || p.streetBet < hand.currentBet);
}

function bettingDone(hand: HoldemHand) {
  return !hand.players.some((p) => needsToAct(hand, p));
}

/** The first player after `seat`, going left, who still has to act. */
function nextToAct(hand: HoldemHand, seat: number): number | null {
  const order = hand.players.map((p) => p.seat);
  for (const s of rotateFrom(order, seatAfter(order, seat))) {
    if (needsToAct(hand, player(hand, s))) return s;
  }
  return null;
}

function endStreet(hand: HoldemHand): HoldemHand {
  // Betting is over for the hand once at most one player could still bet.
  const runOut = live(hand).filter(canAct).length <= 1;
  return {
    ...hand,
    phase: "street-over",
    turn: null,
    runOut,
    players: hand.players.map((p) => ({
      ...p,
      streetBet: 0,
      shown: runOut && !p.folded ? true : p.shown,
    })),
  };
}

function settleFold(hand: HoldemHand): HoldemHand {
  const refunded = refundUncalled(hand);
  const winner = live(refunded)[0].seat;
  const pot = potOf(refunded);
  return settled(
    refunded,
    { winners: [winner], showdown: false, showOrder: [] },
    (p) => (p.seat === winner ? pot : 0),
  );
}

function settleShowdown(hand: HoldemHand): HoldemHand {
  const refunded = refundUncalled(hand);
  const showOrder = showdownOrder(refunded);
  const made = new Map(showOrder.map((s) => [s, madeHand(refunded, s)!]));

  // Each player shows only a hand that wins or ties what's been shown before.
  const shown = new Set<number>();
  let best: PokerHand | null = null;
  for (const seat of showOrder) {
    const h = made.get(seat)!;
    const p = player(refunded, seat);
    if (p.shown || !best || compareHands(h, best) >= 0) {
      shown.add(seat);
      if (!best || compareHands(h, best) > 0) best = h;
    }
  }
  const winners = showOrder.filter(
    (s) => compareHands(made.get(s)!, best!) === 0,
  );

  // Split evenly; odd chips go one each to the winners nearest the button's left.
  const pot = potOf(refunded);
  const share = Math.floor(pot / winners.length);
  const order = refunded.players.map((p) => p.seat);
  const byPosition = rotateFrom(
    order,
    seatAfter(order, refunded.button),
  ).filter((s) => winners.includes(s));
  const oddChips = new Set(byPosition.slice(0, pot - share * winners.length));
  const withShown = {
    ...refunded,
    players: refunded.players.map((p) => ({
      ...p,
      shown: p.shown || shown.has(p.seat),
    })),
  };
  return settled(
    withShown,
    { winners: byPosition, showdown: true, showOrder },
    (p) =>
      winners.includes(p.seat) ? share + (oddChips.has(p.seat) ? 1 : 0) : 0,
  );
}

/** The last river bettor shows first, else the first player left of the button; then around to the left. */
function showdownOrder(hand: HoldemHand): number[] {
  const order = hand.players.map((p) => p.seat);
  const aggressor =
    hand.lastAggressor !== null && !player(hand, hand.lastAggressor).folded
      ? hand.lastAggressor
      : null;
  const start = aggressor ?? seatAfter(order, hand.button);
  return rotateFrom(order, start).filter((s) => !player(hand, s).folded);
}

function settled(
  hand: HoldemHand,
  result: HoldemResult,
  winnings: (p: HoldemPlayer) => number,
): HoldemHand {
  return {
    ...hand,
    phase: "settled",
    turn: null,
    result,
    players: hand.players.map((p) => {
      const won = winnings(p);
      return { ...p, streetBet: 0, won, stack: p.stack + won };
    }),
  };
}

/** Gives back the part of the biggest bet nobody matched. */
function refundUncalled(hand: HoldemHand): HoldemHand {
  const sorted = [...hand.players].sort((a, b) => b.putIn - a.putIn);
  // A player who left after betting forfeits it, matched or not.
  if (sorted[0].folded) return hand;
  const excess = sorted[0].putIn - (sorted[1]?.putIn ?? 0);
  if (excess <= 0) return hand;
  const seat = sorted[0].seat;
  return {
    ...hand,
    players: hand.players.map((p) =>
      p.seat === seat
        ? {
            ...p,
            putIn: p.putIn - excess,
            stack: p.stack + excess,
            streetBet: Math.max(0, p.streetBet - excess),
            allIn: false,
          }
        : p,
    ),
  };
}

function putChips(hand: HoldemHand, seat: number, to: number): HoldemHand {
  const p = player(hand, seat);
  const added = to - p.streetBet;
  const stack = p.stack - added;
  return update(hand, seat, {
    stack,
    streetBet: to,
    putIn: p.putIn + added,
    allIn: stack === 0,
    acted: true,
  });
}

function potOf(hand: HoldemHand) {
  return hand.players.reduce((sum, p) => sum + p.putIn, 0);
}

function live(hand: HoldemHand) {
  return hand.players.filter((p) => !p.folded);
}

function player(hand: HoldemHand, seat: number): HoldemPlayer {
  const p = hand.players.find((q) => q.seat === seat);
  if (!p) throw new Error(`Seat ${seat} isn't in this hand`);
  return p;
}

function update(
  hand: HoldemHand,
  seat: number,
  changes: Partial<HoldemPlayer>,
): HoldemHand {
  return {
    ...hand,
    players: hand.players.map((p) =>
      p.seat === seat ? { ...p, ...changes } : p,
    ),
  };
}

/** The seat after `seat` going left, among `order` (ascending). */
function seatAfter(order: number[], seat: number): number {
  return order.find((s) => s > seat) ?? order[0];
}

/** `order` starting at `start` and wrapping around. */
function rotateFrom(order: number[], start: number): number[] {
  const i = order.indexOf(start);
  return [...order.slice(i), ...order.slice(0, i)];
}
