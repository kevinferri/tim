import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Card,
  HOLDEM_CHECKED_STREET_MS,
  HOLDEM_DEAL_MS,
  HOLDEM_RESULTS_MS,
  HOLDEM_RUN_OUT_MS,
  HOLDEM_STREET_MS,
  HOLDEM_TURN_MS,
  HoldemTableView,
  Suit,
  nextStreet,
} from "@tim/casino";
import { SocketEvent } from "@tim/socket-types";
import { createMockSocket } from "../test/socket-mocks";
import { registerCasinoHandlers } from "./casino";
import { CasinoRegistry } from "../casino/registry";
import { HoldemTable } from "../casino/holdem-table";
import { InMemoryNetStore } from "../casino/net-store";
import { InMemoryChatStore } from "../casino/chat-store";
import { isUserInCircle } from "../db/circles";
import { isGameEnabled } from "../db/circle-games";
import { shutdown } from "../shutdown";

vi.mock("../db/circles", () => ({ isUserInCircle: vi.fn() }));
vi.mock("../db/circle-games", () => ({ isGameEnabled: vi.fn() }));
// Pass-through spy so a test can make the engine throw once.
vi.mock("@tim/casino", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tim/casino")>();
  return { ...actual, nextStreet: vi.fn(actual.nextStreet) };
});

const REF = { circleId: "c1", game: "texas-holdem" } as const;

type MockSocket = ReturnType<typeof createMockSocket>;

const SUITS: Record<string, Suit> = {
  s: "spades",
  h: "hearts",
  d: "diamonds",
  c: "clubs",
};
const cards = (text: string): Card[] =>
  text.split(" ").map((s) => ({
    rank: (s[0] === "T" ? "10" : s[0]) as Card["rank"],
    suit: SUITS[s[1]],
  }));

/** A deck for players' hole cards in deal order (from left of the button), then burn-flop, burn-turn, burn-river. */
function deck(holes: string[], board = "2d 7h 9c Js 4s"): Card[] {
  const hole = holes.map(cards);
  const [f1, f2, f3, t, r] = cards(board);
  const [burn] = cards("2c");
  return [
    ...hole.map((h) => h[0]),
    ...hole.map((h) => h[1]),
    burn,
    f1,
    f2,
    f3,
    burn,
    t,
    burn,
    r,
  ];
}

function setup(netStore = new InMemoryNetStore()) {
  const registry = new CasinoRegistry({
    netStore,
    chatStore: new InMemoryChatStore(),
    rng: () => 0.5,
  });
  const connect = (userId: string) => {
    const socket = createMockSocket(
      {
        id: userId,
        name: userId,
        displayName: userId,
        imageUrl: null,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      `${userId}-${Math.random()}`,
    );
    registerCasinoHandlers({ socket, server: {} } as any, registry);
    return socket;
  };
  const table = () => registry.get(REF.circleId, REF.game) as HoldemTable;
  const stack = (holes: string[], board?: string) => {
    table().nextDeck = deck(holes, board);
  };
  return { registry, connect, table, stack, netStore };
}

const watch = (s: MockSocket) => s.trigger(SocketEvent.TableWatch, REF);
const sit = (s: MockSocket, seat: number) =>
  s.trigger(SocketEvent.TableSit, { ...REF, seat });
const act = (s: MockSocket, action: unknown) =>
  s.trigger(SocketEvent.TableAction, { ...REF, action });
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function emitted(s: MockSocket, event: SocketEvent) {
  return s.emit.mock.calls.filter(([e]) => e === event).map(([, p]) => p);
}

function state(s: MockSocket): HoldemTableView {
  return emitted(s, SocketEvent.TableState).at(-1) as HoldemTableView;
}

function lastError(s: MockSocket): string | undefined {
  return (emitted(s, SocketEvent.TableError).at(-1) as any)?.message;
}

/** Seats players at the given seats, each watching first. */
async function seat(connect: (id: string) => MockSocket, seats: number[]) {
  const sockets = seats.map((_, i) => connect(String.fromCharCode(97 + i)));
  for (const [i, s] of sockets.entries()) {
    await watch(s);
    await sit(s, seats[i]);
  }
  return sockets;
}

/** Checks (or calls the small blind in) every street to the showdown. */
async function checkDown(sockets: MockSocket[], bySeat: number[]) {
  for (let guard = 0; guard < 20; guard++) {
    const view = state(sockets[0]);
    if (view.phase !== "playing") return;
    if (view.turn === null) {
      await tick(HOLDEM_STREET_MS);
      continue;
    }
    const s = sockets[bySeat.indexOf(view.turn)];
    const legal = view.hand!.legal!;
    await act(s, legal.check ? { type: "check" } : { type: "call" });
  }
  throw new Error("Hand didn't finish");
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(isUserInCircle).mockResolvedValue(true);
  vi.mocked(isGameEnabled).mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("streets", () => {
  it("deals the next street sooner when everyone checked, with no chips to gather", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    // Preflop always has the blinds to gather.
    await act(a, { type: "call" });
    await act(b, { type: "check" });
    await tick(HOLDEM_CHECKED_STREET_MS);
    expect(state(a).hand!.board).toHaveLength(0);
    await tick(HOLDEM_STREET_MS - HOLDEM_CHECKED_STREET_MS);
    expect(state(a).hand!.board).toHaveLength(3);

    // Checked through: the turn comes after the short pause.
    await act(b, { type: "check" });
    await act(a, { type: "check" });
    await tick(HOLDEM_CHECKED_STREET_MS);
    expect(state(a).hand!.board).toHaveLength(4);

    // A bet and a call: the full pause again.
    await act(b, { type: "bet", amount: 3 });
    await act(a, { type: "call" });
    await tick(HOLDEM_CHECKED_STREET_MS);
    expect(state(a).hand!.board).toHaveLength(4);
    await tick(HOLDEM_STREET_MS - HOLDEM_CHECKED_STREET_MS);
    expect(state(a).hand!.board).toHaveLength(5);
  });
});

describe("dealing", () => {
  it("waits for a second player, then deals after a short pause", async () => {
    const { connect } = setup();
    const [a] = await seat(connect, [0]);
    await tick(HOLDEM_DEAL_MS * 4);
    expect(state(a)).toMatchObject({ phase: "waiting", hand: null });

    const b = connect("b");
    await watch(b);
    await sit(b, 1);
    expect(state(a).phase).toBe("waiting");
    await tick(HOLDEM_DEAL_MS);
    expect(state(a)).toMatchObject({
      phase: "playing",
      turn: 0,
      blinds: { small: 1, big: 3 },
    });
    expect(state(a).seats[0]).toMatchObject({ inHand: true });
  });

  it("cancels the first deal if a player leaves before it", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await b.trigger(SocketEvent.TableStand, REF);
    await tick(HOLDEM_DEAL_MS * 2);
    expect(state(a)).toMatchObject({ phase: "waiting", hand: null });
  });

  it("plays a heads-up hand to showdown and records it for both players", async () => {
    const netStore = new InMemoryNetStore();
    const record = vi.spyOn(netStore, "record");
    const { connect, stack } = setup(netStore);
    const [a, b] = await seat(connect, [0, 1]);
    // Seat 1 is dealt first (left of the button); seat 0 has aces.
    stack(["Kh Kc", "Ad Ah"]);
    await tick(HOLDEM_DEAL_MS);

    // Heads-up, the button (seat 0) is the small blind and acts first.
    expect(state(a).hand).toMatchObject({ button: 0, smallBlind: 0 });
    await act(a, { type: "raise", amount: 9 });
    await act(b, { type: "call" });
    expect(state(a).turn).toBe(null);
    await tick(HOLDEM_STREET_MS);
    expect(state(a).hand!.board).toHaveLength(3);
    expect(state(a).turn).toBe(1);
    await checkDown([a, b], [0, 1]);

    expect(state(a).phase).toBe("results");
    expect(state(a).hand!.result).toMatchObject({
      winners: [0],
      showdown: true,
    });
    expect(record.mock.calls.map(([r]) => r)).toEqual([
      { circleId: "c1", userId: "a", game: "texas-holdem", net: 9, wagered: 9 },
      {
        circleId: "c1",
        userId: "b",
        game: "texas-holdem",
        net: -9,
        wagered: 9,
      },
    ]);
    expect(state(b).seats[0]).toMatchObject({ net: 9 });
    expect(state(b).seats[1]).toMatchObject({ net: -9 });
  });

  it("deals a player who sat down mid-hand into the next one, and moves the button", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    const c = connect("c");
    await watch(c);
    await sit(c, 2);
    expect(state(c).seats[2]).toMatchObject({ inHand: false });
    expect(state(c).hand!.players.map((p) => p.seat)).toEqual([0, 1]);

    await act(a, { type: "fold" }); // small blind folds; b wins
    expect(state(a).phase).toBe("results");
    await tick(HOLDEM_RESULTS_MS);
    expect(state(c).phase).toBe("playing");
    expect(state(c).hand!.players.map((p) => p.seat)).toEqual([0, 1, 2]);
    expect(state(c).hand!.button).toBe(1);
    expect(state(c).seats[2]).toMatchObject({ inHand: true });
    void b;
  });

  it("numbers each hand, never repeating, even at a recreated table", async () => {
    const { connect, table } = setup();
    let [a, b] = await seat(connect, [0, 1]);
    expect(state(a).handNumber).toBeNull();
    await tick(HOLDEM_DEAL_MS);

    // Heads-up, so the first and third hands have the same button.
    const hands: { button: number; number: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const { hand, handNumber } = state(a);
      hands.push({ button: hand!.button, number: handNumber! });
      await act(hand!.turn === 0 ? a : b, { type: "fold" });
      // The same hand through its results.
      expect(state(a)).toMatchObject({ phase: "results", handNumber });
      await tick(HOLDEM_RESULTS_MS);
    }
    expect(hands[2].button).toBe(hands[0].button);
    expect(hands[1].number).toBe(hands[0].number + 1);
    expect(hands[2].number).toBe(hands[0].number + 2);
    const last = state(a).handNumber!;

    const first = table();
    for (const s of [a, b]) {
      await s.trigger(SocketEvent.TableStand, REF);
      await s.trigger(SocketEvent.TableUnwatch, REF);
    }
    await tick(HOLDEM_RESULTS_MS);
    [a, b] = await seat(connect, [0, 1]);
    expect(table()).not.toBe(first);
    await tick(HOLDEM_DEAL_MS);
    expect(state(a).handNumber).toBeGreaterThan(last);
  });

  it("everyone folding to a bet ends the hand without a showdown", async () => {
    const { connect } = setup();
    const [a, b, c] = await seat(connect, [0, 1, 2]);
    await tick(HOLDEM_DEAL_MS);
    // Button 0, blinds 1 and 2: seat 0 acts first.
    await act(a, { type: "call" });
    await act(b, { type: "call" });
    await act(c, { type: "check" });
    await tick(HOLDEM_STREET_MS);
    await act(b, { type: "bet", amount: 20 });
    await act(c, { type: "fold" });
    await act(a, { type: "fold" });
    expect(state(a).phase).toBe("results");
    expect(state(a).hand!.result).toEqual({
      winners: [1],
      showdown: false,
      showOrder: [],
    });
    expect(
      state(a)
        .seats.slice(0, 3)
        .map((s) => s!.net),
    ).toEqual([-3, 6, -3]);
  });

  it("runs out the board after an all-in, with every hand face up", async () => {
    const { connect, stack } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    stack(["Kh Kc", "Ad Ah"]);
    await tick(HOLDEM_DEAL_MS);
    await act(a, { type: "raise", amount: 300 });
    await act(b, { type: "call" });
    expect(state(b).hand).toMatchObject({ runOut: true, board: [] });
    // b sees a's aces before the board comes out.
    expect(state(b).hand!.players[0].cards).toEqual(cards("Ad Ah"));
    for (const length of [3, 4, 5]) {
      await tick(HOLDEM_RUN_OUT_MS);
      expect(state(b).hand!.board).toHaveLength(length);
    }
    await tick(HOLDEM_RUN_OUT_MS);
    expect(state(b).phase).toBe("results");
    expect(state(b).seats[0]).toMatchObject({ net: 300 });
  });
});

describe("turns", () => {
  it("a turn that runs out folds when facing a bet", async () => {
    const { connect } = setup();
    const [a] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    expect(state(a).msLeft).toBe(HOLDEM_TURN_MS);
    await tick(HOLDEM_TURN_MS); // the small blind, facing the big blind, folds
    expect(state(a).phase).toBe("results");
    expect(state(a).hand!.players[0].folded).toBe(true);
    expect(state(a).seats[0]).toMatchObject({ leaving: false });
  });

  it("a turn that runs out checks when it can", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    await act(a, { type: "call" });
    await tick(HOLDEM_TURN_MS); // the big blind has the option and checks
    expect(state(b).hand!.players[1].folded).toBe(false);
    expect(state(b).turn).toBe(null);
  });

  it("stands up a player whose turn runs out twice in a row", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    await tick(HOLDEM_TURN_MS); // a folds the small blind: one miss
    await tick(HOLDEM_RESULTS_MS); // button to seat 1; a is the big blind
    await act(b, { type: "call" });
    await tick(HOLDEM_TURN_MS); // a checks by timeout: two misses
    expect(lastError(a)).toBe(
      "You missed two turns in a row, so you were stood up.",
    );
    expect(lastError(b)).toBe(undefined);
    expect(state(b).seats[0]).toMatchObject({ leaving: true });
    expect(state(b).phase).toBe("results");
    expect(state(b).hand!.result!.winners).toEqual([1]);
    await tick(HOLDEM_RESULTS_MS);
    expect(state(b).seats[0]).toBe(null);
    expect(state(b).phase).toBe("waiting");
  });

  it("acting resets the missed-turn count", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    await tick(HOLDEM_TURN_MS); // a misses once
    await tick(HOLDEM_RESULTS_MS);
    await act(b, { type: "call" });
    await act(a, { type: "check" }); // a acts
    await tick(HOLDEM_STREET_MS);
    await act(a, { type: "check" });
    await tick(HOLDEM_TURN_MS); // b misses once
    await tick(HOLDEM_STREET_MS);
    expect(state(a).hand!.street).toBe("turn");
    expect(state(a).turn).toBe(0);
    await tick(HOLDEM_TURN_MS); // a misses again, but acted in between
    expect(state(a).turn).toBe(1);
    expect(lastError(a)).toBe(undefined);
    expect(state(b).seats[0]).toMatchObject({ leaving: false });
    expect(state(a).seats[1]).toMatchObject({ leaving: false });
  });

  it("every action gets a fresh turn clock", async () => {
    const { connect } = setup();
    const [a, b, c] = await seat(connect, [0, 1, 2]);
    await tick(HOLDEM_DEAL_MS);
    await tick(HOLDEM_TURN_MS - 1_000);
    await act(a, { type: "call" });
    await tick(HOLDEM_TURN_MS - 1_000);
    expect(state(b).turn).toBe(1);
    await act(b, { type: "call" });
    expect(state(c).msLeft).toBe(HOLDEM_TURN_MS);
  });

  it("rejects actions out of turn, bad amounts and bad payloads", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    await act(b, { type: "call" });
    expect(lastError(b)).toBe("It's not your turn");
    await act(a, { type: "check" });
    expect(lastError(a)).toBe("You can't check facing a bet");
    await act(a, { type: "raise", amount: 5 });
    expect(lastError(a)).toBe("Raise from 6 to 300");
    await act(a, { type: "bet", amount: 10 });
    expect(lastError(a)).toBe("You can't bet now");
    for (const action of [
      { type: "raise", amount: 7.5 },
      { type: "raise" },
      { type: "hit" },
      { type: "bet", amount: "10" },
      null,
    ]) {
      await act(a, action);
      expect(lastError(a)).toBe("Invalid action");
    }
    expect(state(a).turn).toBe(0);
    expect(state(a).hand!.pot).toBe(0);
  });
});

describe("leaving", () => {
  it("losing the last socket folds the player and frees the seat after the hand", async () => {
    const { connect } = setup();
    const [a, b, c] = await seat(connect, [0, 1, 2]);
    await tick(HOLDEM_DEAL_MS);
    const tab2 = connect("c");
    await watch(tab2);
    await c.trigger(SocketEvent.Disconnecting);
    expect(state(a).seats[2]).toMatchObject({ leaving: false });

    await tab2.trigger(SocketEvent.Disconnecting);
    expect(state(a).seats[2]).toMatchObject({ leaving: true });
    expect(state(a).hand!.players[2].folded).toBe(true);
    // Still seat 0's turn; folding out of turn doesn't move it.
    expect(state(a).turn).toBe(0);

    await act(a, { type: "fold" });
    expect(state(a).phase).toBe("results");
    await tick(HOLDEM_RESULTS_MS);
    expect(state(a).seats[2]).toBe(null);
    expect(state(a).hand!.players.map((p) => p.seat)).toEqual([0, 1]);
    void b;
  });

  it("the last opponent leaving wins the remaining player the pot, then the table waits", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    await b.trigger(SocketEvent.TableStand, REF);
    expect(state(a).phase).toBe("results");
    expect(state(a).hand!.result!.winners).toEqual([0]);
    await tick(HOLDEM_RESULTS_MS);
    expect(state(a)).toMatchObject({ phase: "waiting", hand: null });
    expect(state(a).seats[1]).toBe(null);
  });

  it("an all-in player who leaves stays in the hand", async () => {
    const { connect } = setup();
    const [a, b, c] = await seat(connect, [0, 1, 2]);
    await tick(HOLDEM_DEAL_MS);
    await act(a, { type: "raise", amount: 300 });
    await a.trigger(SocketEvent.TableStand, REF);
    expect(state(b).hand!.players[0]).toMatchObject({
      folded: false,
      allIn: true,
    });
    expect(state(b).seats[0]).toMatchObject({ leaving: true });
    void c;
  });
});

describe("up/down across tables", () => {
  const blackjack = { circleId: "c1", game: "blackjack" } as const;

  it("sitting down shows only this game's up/down", async () => {
    const netStore = new InMemoryNetStore();
    const hand = { circleId: "c1", userId: "a", wagered: 300 };
    await netStore.record({ ...hand, game: "blackjack", net: 300 });
    const { connect } = setup(netStore);
    const [a] = await seat(connect, [0]);
    expect(state(a).seats[0]).toMatchObject({ net: 0 });

    const aBlackjack = connect("a");
    await aBlackjack.trigger(SocketEvent.TableWatch, blackjack);
    await aBlackjack.trigger(SocketEvent.TableSit, { ...blackjack, seat: 4 });
    expect(state(aBlackjack).seats[4]).toMatchObject({ net: 300 });
  });

  it("a hand settled at one table leaves the player's up/down at another alone", async () => {
    const { connect } = setup();
    const [a] = await seat(connect, [0, 1]);
    const aBlackjack = connect("a");
    await aBlackjack.trigger(SocketEvent.TableWatch, blackjack);
    await aBlackjack.trigger(SocketEvent.TableSit, { ...blackjack, seat: 4 });
    await tick(HOLDEM_DEAL_MS);
    await act(a, { type: "fold" }); // a loses the small blind
    expect(state(a).seats[0]).toMatchObject({ net: -1 });
    expect(state(aBlackjack).seats[4]).toMatchObject({ net: 0 });
  });
});

describe("views", () => {
  it("each watcher sees only their own hole cards; spectators see none", async () => {
    const { connect, stack } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    const peek = connect("peek");
    await peek.trigger(SocketEvent.TableWatch, { ...REF, spectate: true });
    stack(["Kh Kc", "Ad Ah"]);
    await tick(HOLDEM_DEAL_MS);
    expect(state(a).hand!.players.map((p) => p.cards)).toEqual([
      cards("Ad Ah"),
      [null, null],
    ]);
    expect(state(b).hand!.players.map((p) => p.cards)).toEqual([
      [null, null],
      cards("Kh Kc"),
    ]);
    const spectated = state(peek);
    expect(spectated.hand!.players.map((p) => p.cards)).toEqual([
      [null, null],
      [null, null],
    ]);
    expect(JSON.stringify(spectated)).not.toContain("deck");
    expect(JSON.stringify(spectated)).not.toContain("hearts");
  });
});

describe("failures and shutdown", () => {
  it("an engine error cancels the hand, records nothing, and deals again", async () => {
    const netStore = new InMemoryNetStore();
    const record = vi.spyOn(netStore, "record");
    const { connect } = setup(netStore);
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    await act(a, { type: "call" });
    vi.mocked(nextStreet).mockImplementationOnce(() => {
      throw new Error("boom");
    });
    await act(b, { type: "check" });
    await tick(HOLDEM_STREET_MS);
    expect(lastError(a)).toBe("Something went wrong. This hand was cancelled.");
    expect(state(a)).toMatchObject({ phase: "waiting", hand: null });
    expect(state(a).seats[0]).toMatchObject({ inHand: false, net: 0 });
    expect(record).not.toHaveBeenCalled();
    await tick(HOLDEM_DEAL_MS);
    expect(state(a).phase).toBe("playing");
  });

  it("shutting down mid-hand records nothing and tells every watcher", async () => {
    const netStore = new InMemoryNetStore();
    const record = vi.spyOn(netStore, "record");
    const { connect, registry } = setup(netStore);
    const [a, b] = await seat(connect, [0, 1]);
    await tick(HOLDEM_DEAL_MS);
    await act(a, { type: "call" });

    await shutdown({ registry, destroyDb: async () => {}, exit: () => {} });
    for (const s of [a, b]) {
      expect(emitted(s, SocketEvent.TableClosing)).toEqual([REF]);
    }
    await tick(HOLDEM_TURN_MS * 2);
    expect(record).not.toHaveBeenCalled();
    await act(b, { type: "check" });
    expect(lastError(b)).toBe("Table is closing");
  });
});

describe("errors", () => {
  it("tags the ones that answer an action, so a failed chat line doesn't undo a move", async () => {
    const { connect } = setup();
    const [a, b] = await seat(connect, [0, 1]);
    const last = (s: MockSocket) => emitted(s, SocketEvent.TableError).at(-1);
    await tick(HOLDEM_DEAL_MS);
    const waiting = state(a).turn === 0 ? b : a;

    await act(waiting, { type: "check" });
    expect(last(waiting)).toMatchObject({ action: true });
    await act(waiting, { type: "nonsense" });
    expect(last(waiting)).toMatchObject({ action: true });
    const outsider = connect("z");
    await act(outsider, { type: "check" });
    expect(last(outsider)).toMatchObject({ action: true });

    await waiting.trigger(SocketEvent.TableChatSend, { ...REF, text: 5 });
    expect(last(waiting)).toMatchObject({ message: "Invalid message" });
    expect((last(waiting) as { action?: true }).action).toBeUndefined();
  });
});
