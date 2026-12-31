import {
  BIG_BLIND,
  Card,
  HOLDEM_CHECKED_STREET_MS,
  HOLDEM_DEAL_MS,
  HOLDEM_FLOP_MS,
  HOLDEM_MIN_PLAYERS,
  HOLDEM_RESULTS_MS,
  HOLDEM_RUN_OUT_MS,
  HOLDEM_STREET_MS,
  HOLDEM_TIMEOUTS_BEFORE_STAND,
  HOLDEM_TURN_MS,
  HoldemHand,
  HoldemSeatView,
  HoldemTableAction,
  HoldemTablePhase,
  HoldemTableView,
  SEAT_COUNT,
  SMALL_BLIND,
  SeatOccupant,
  applyHoldemAction,
  createShoe,
  dealHoldemHand,
  foldSeat,
  holdemHandView,
  holdemLegalActions,
  holdemResults,
  nextButton,
  nextStreet,
  timeoutAction,
} from "@tim/casino";
import { BaseSeat, Table, TableDeps } from "./table";

type HoldemSeat = BaseSeat & {
  /** Dealt into the hand in progress. */
  inHand: boolean;
  /** Turns in a row that ran out; acting resets it. */
  timeouts: number;
};

const HAND_FAILED = "Something went wrong. This hand was cancelled.";
const STOOD_UP = "You missed two turns in a row, so you were stood up.";

const SIMPLE_ACTIONS: readonly string[] = ["fold", "check", "call"];

/** Checks a client's action payload; null if it isn't a hold 'em action. */
export function parseHoldemAction(action: any): HoldemTableAction | null {
  if (!action) return null;
  if (SIMPLE_ACTIONS.includes(action.type)) return { type: action.type };
  if (action.type === "bet" || action.type === "raise") {
    return Number.isInteger(action.amount)
      ? { type: action.type, amount: action.amount }
      : null;
  }
  return null;
}

const person = ({ userId, name, displayName, imageUrl }: SeatOccupant) => ({
  userId,
  name,
  displayName,
  imageUrl,
});

export class HoldemTable extends Table<
  HoldemSeat,
  HoldemTableView,
  HoldemTableAction
> {
  phase: HoldemTablePhase = "waiting";
  /** Dealt from next instead of a fresh shuffle, once; for tests. */
  nextDeck: Card[] | null = null;
  private hand: HoldemHand | null = null;
  // From the clock, so numbers don't repeat when an idle table is recreated or the server restarts.
  private handNumber = Date.now();
  private button: number | null = null;
  private turnKey: string | null = null;
  // Chips in when this street began; null preflop, where the blinds are always in.
  private streetPutIn: number | null = null;

  constructor(
    circleId: string,
    private deps: TableDeps,
  ) {
    super(circleId, "texas-holdem", deps.onIdle, deps.chatLog);
  }

  sit(occupant: SeatOccupant, seat: number, net: number): string | null {
    return this.guard(null, () => this.trySit(occupant, seat, net));
  }

  stand(userId: string): string | null {
    const error = this.guard(null, () => this.tryStand(userId));
    if (!error) this.deps.onStand?.(userId);
    return error;
  }

  act(userId: string, action: HoldemTableAction): string | null {
    return this.guard(null, () => this.tryAct(userId, action));
  }

  private trySit(
    occupant: SeatOccupant,
    seat: number,
    net: number,
  ): string | null {
    if (this.closed) return "Table is closing";
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEAT_COUNT) {
      return "Invalid seat";
    }
    if (this.seatIndexOf(occupant.userId) !== null) {
      return "You already have a seat";
    }
    if (!this.isSeatFree(seat)) return "Seat is taken";

    this.seats[seat] = {
      occupant,
      net,
      leaving: false,
      inHand: false,
      timeouts: 0,
    };
    this.announce({ kind: "joined", ...person(occupant) });
    if (this.phase === "waiting") this.scheduleFirstDeal();
    this.broadcast();
    return null;
  }

  private tryStand(userId: string): string | null {
    if (this.closed) return "Table is closing";
    const index = this.seatIndexOf(userId);
    if (index === null) return "You don't have a seat";
    const seat = this.seats[index]!;
    if (!seat.leaving) {
      this.announce({ kind: "left", ...person(seat.occupant) });
    }

    if (!seat.inHand) {
      // Nothing is recorded until a hand ends, so leaving outside one costs nothing.
      this.seats[index] = null;
      if (this.phase === "waiting") this.scheduleFirstDeal();
      this.broadcast();
      this.checkIdle();
      return null;
    }

    if (seat.leaving) return null;
    // Held until the hand ends so its result is recorded; folded if it's still live.
    seat.leaving = true;
    if (this.hand && this.phase === "playing") {
      this.updateHand(foldSeat(this.hand, index));
    } else {
      this.broadcast();
    }
    return null;
  }

  private tryAct(userId: string, action: HoldemTableAction): string | null {
    if (this.closed) return "Table is closing";
    const index = this.seatIndexOf(userId);
    if (index === null) return "You don't have a seat";
    const hand = this.hand;
    const legal = hand && holdemLegalActions(hand, index);
    if (!hand || this.phase !== "playing" || !legal) {
      return "It's not your turn";
    }
    // Checked here so a bad request gets an answer instead of failing the engine and cancelling the hand.
    switch (action.type) {
      case "check":
        if (!legal.check) return "You can't check facing a bet";
        break;
      case "call":
        if (legal.call === null) return "There's nothing to call";
        break;
      case "bet":
      case "raise": {
        const range = legal[action.type];
        if (!range) return `You can't ${action.type} now`;
        if (action.amount < range.min || action.amount > range.max) {
          return `${action.type === "bet" ? "Bet" : "Raise"} from ${range.min} to ${range.max}`;
        }
        break;
      }
    }
    this.seats[index]!.timeouts = 0;
    // Every decision gets a fresh turn clock.
    this.turnKey = null;
    this.updateHand(applyHoldemAction(hand, index, action));
    return null;
  }

  /** Cancels the hand like a deploy would: nothing is recorded, so it never counted. */
  protected recover() {
    this.clearTimer();
    this.hand = null;
    this.turnKey = null;
    for (const [i, seat] of this.occupiedSeats()) {
      if (seat.leaving) this.seats[i] = null;
      else seat.inHand = false;
    }
    this.emitErrorToAll(HAND_FAILED);
    this.enterWaiting();
  }

  protected viewFor(userId: string): HoldemTableView {
    const hand = this.hand;
    const mine = this.seatIndexOf(userId);
    const viewerSeat = mine !== null && this.seats[mine]!.inHand ? mine : null;
    const betting = hand?.phase === "betting";
    return {
      circleId: this.circleId,
      game: "texas-holdem",
      serverId: this.serverId,
      phase: this.phase,
      msLeft: betting ? this.timerMsLeft() : null,
      seats: this.seats.map((seat, i): HoldemSeatView | null =>
        seat
          ? {
              seat: i,
              occupant: seat.occupant,
              net: seat.net,
              leaving: seat.leaving,
              inHand: seat.inHand,
            }
          : null,
      ),
      hand: hand ? holdemHandView(hand, viewerSeat) : null,
      handNumber: hand ? this.handNumber : null,
      turn: betting ? hand!.turn : null,
      blinds: { small: SMALL_BLIND, big: BIG_BLIND },
    };
  }

  private players() {
    return this.occupiedSeats().filter(([, s]) => !s.leaving);
  }

  /** Deals shortly once enough players are seated; stops the countdown if someone left and there aren't. */
  private scheduleFirstDeal() {
    if (this.players().length < HOLDEM_MIN_PLAYERS) return this.clearTimer();
    if (!this.hasTimer()) this.setTimer(HOLDEM_DEAL_MS, () => this.deal());
  }

  private enterWaiting() {
    this.clearTimer();
    this.hand = null;
    this.turnKey = null;
    this.phase = "waiting";
    this.scheduleFirstDeal();
    this.broadcast();
    this.checkIdle();
  }

  private deal() {
    if (this.closed) return;
    this.clearTimer();
    const players = this.players();
    if (players.length < HOLDEM_MIN_PLAYERS) return this.enterWaiting();

    const seats = players.map(([i]) => i);
    this.handNumber += 1;
    this.button = nextButton(this.button, seats);
    const deck = this.nextDeck ?? createShoe(1, this.deps.rng);
    this.nextDeck = null;
    for (const [, seat] of players) seat.inHand = true;
    this.phase = "playing";
    this.streetPutIn = null;
    this.updateHand(
      dealHoldemHand(
        deck,
        players.map(([i, s]) => ({ seat: i, userId: s.occupant.userId })),
        this.button,
      ),
    );
  }

  /** Adopts a new engine state and drives what follows from it. */
  private updateHand(hand: HoldemHand) {
    this.hand = hand;
    if (hand.phase === "settled") return this.settleHand();

    // Same key, same clock: a leaver folding out of turn doesn't restart it.
    const over = hand.phase === "street-over";
    const key = `${hand.street}:${over ? "over" : hand.turn}`;
    if (key !== this.turnKey) {
      this.turnKey = key;
      if (over) {
        const checked =
          this.streetPutIn !== null && putIn(hand) === this.streetPutIn;
        const wait = hand.runOut
          ? HOLDEM_RUN_OUT_MS
          : hand.street === "preflop"
            ? HOLDEM_FLOP_MS
            : checked
              ? HOLDEM_CHECKED_STREET_MS
              : HOLDEM_STREET_MS;
        this.setTimer(wait, () => {
          const next = nextStreet(this.hand!);
          this.streetPutIn = putIn(next);
          this.updateHand(next);
        });
      } else {
        this.setTimer(HOLDEM_TURN_MS, () => this.onTurnTimeout());
      }
    }
    this.broadcast();
  }

  private onTurnTimeout() {
    const hand = this.hand;
    if (hand?.phase !== "betting" || hand.turn === null) return;
    const index = hand.turn;
    const seat = this.seats[index]!;
    seat.timeouts += 1;
    this.turnKey = null;
    this.updateHand(applyHoldemAction(hand, index, timeoutAction(hand, index)));
    if (seat.timeouts >= HOLDEM_TIMEOUTS_BEFORE_STAND && !seat.leaving) {
      const { userId } = seat.occupant;
      this.stand(userId);
      this.emitErrorToUser(userId, STOOD_UP);
    }
  }

  private settleHand() {
    if (this.closed) return;
    this.clearTimer();
    this.turnKey = null;
    for (const result of holdemResults(this.hand!)) {
      const seat = this.seats[result.seat];
      if (seat) seat.net += result.net;
      this.deps.trackSettle(
        result.userId,
        this.record(result.userId, result.net, result.putIn).catch((err) =>
          console.error("casino: hand record failed", err),
        ),
      );
    }
    this.phase = "results";
    this.broadcast();
    this.setTimer(HOLDEM_RESULTS_MS, () => this.endResults());
  }

  // A synchronous throw becomes a rejection so it can't stop the results loop halfway.
  private async record(userId: string, net: number, wagered: number) {
    await this.deps.netStore.record({
      circleId: this.circleId,
      userId,
      game: "texas-holdem",
      net,
      wagered,
    });
  }

  private endResults() {
    for (const [i, seat] of this.occupiedSeats()) {
      if (seat.leaving) this.seats[i] = null;
      else seat.inHand = false;
    }
    this.hand = null;
    if (this.players().length >= HOLDEM_MIN_PLAYERS) return this.deal();
    this.enterWaiting();
  }
}

const putIn = (hand: HoldemHand) =>
  hand.players.reduce((sum, p) => sum + p.putIn, 0);
