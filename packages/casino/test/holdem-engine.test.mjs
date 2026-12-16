import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BIG_BLIND,
  STARTING_STACK,
  applyHoldemAction,
  dealHoldemHand,
  foldSeat,
  holdemHandView,
  holdemLegalActions,
  holdemResults,
  nextButton,
  nextStreet,
  timeoutAction,
} from "../dist/index.js";

const SUITS = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
const card = (s) => ({ rank: s[0] === "T" ? "10" : s[0], suit: SUITS[s[1]] });
const cards = (text) => text.split(" ").map(card);
const BURN = card("2c");

/**
 * Deals seats their hole cards ("As Kd" each) with a fixed board.
 * Cards go out one at a time starting left of the button, then burn-flop, burn-turn, burn-river.
 */
function deal(holes, { button, board = "2d 7h 9c Js 4s" } = {}) {
  const seats = Object.keys(holes)
    .map(Number)
    .sort((a, b) => a - b);
  const b = button ?? seats[0];
  const start = seats.find((s) => s > b) ?? seats[0];
  const i = seats.indexOf(start);
  const order = [...seats.slice(i), ...seats.slice(0, i)];
  const hole = Object.fromEntries(seats.map((s) => [s, cards(holes[s])]));
  const [f1, f2, f3, t, r] = cards(board);
  const deck = [
    ...order.map((s) => hole[s][0]),
    ...order.map((s) => hole[s][1]),
    BURN,
    f1,
    f2,
    f3,
    BURN,
    t,
    BURN,
    r,
  ];
  return dealHoldemHand(
    deck,
    seats.map((seat) => ({ seat, userId: `u${seat}` })),
    b,
  );
}

const act = (hand, type, amount) =>
  applyHoldemAction(
    hand,
    hand.turn,
    amount === undefined ? { type } : { type, amount },
  );
const seatOf = (hand, seat) => hand.players.find((p) => p.seat === seat);
const pot = (hand) => holdemHandView(hand, null).pot;

/** Plays the remaining streets with everyone checking, to the showdown. */
function checkDown(hand) {
  let h = hand;
  while (h.phase !== "settled") {
    if (h.phase === "street-over") h = nextStreet(h);
    else h = act(h, "check");
  }
  return h;
}

function assertNetsZero(hand) {
  const nets = holdemResults(hand).map((r) => r.net);
  assert.equal(
    nets.reduce((a, b) => a + b, 0),
    0,
    `nets ${nets.join(", ")} should sum to 0`,
  );
}

const nine = Object.fromEntries(
  [0, 1, 2, 3, 4, 5, 6, 7, 8].map((s) => [s, "3c 8d"]),
);

// Button and blinds

test("9-handed: blinds left of the button, first to act left of the big blind", () => {
  const h = deal(nine, { button: 0 });
  assert.equal(h.smallBlind, 1);
  assert.equal(h.bigBlind, 2);
  assert.equal(h.turn, 3);
  assert.equal(seatOf(h, 1).stack, STARTING_STACK - 1);
  assert.equal(seatOf(h, 2).stack, STARTING_STACK - 3);
  assert.equal(seatOf(h, 0).stack, STARTING_STACK);
  assert.equal(h.currentBet, BIG_BLIND);
});

test("3-handed: the button acts first before the flop, the small blind after", () => {
  let h = deal({ 1: "3c 8d", 4: "3h 8s", 7: "3d 8c" }, { button: 7 });
  assert.equal(h.smallBlind, 1);
  assert.equal(h.bigBlind, 4);
  assert.equal(h.turn, 7);
  h = act(h, "call");
  h = act(h, "call");
  h = act(h, "check");
  assert.equal(h.phase, "street-over");
  h = nextStreet(h);
  assert.equal(h.street, "flop");
  assert.equal(h.board.length, 3);
  assert.equal(h.turn, 1);
});

test("heads-up: the button posts the small blind, acts first before the flop and last after", () => {
  let h = deal({ 2: "3c 8d", 5: "3h 8s" }, { button: 5 });
  assert.equal(h.smallBlind, 5);
  assert.equal(h.bigBlind, 2);
  assert.equal(h.turn, 5);
  h = act(h, "call");
  assert.equal(h.turn, 2);
  h = act(h, "check");
  h = nextStreet(h);
  assert.equal(h.turn, 2);
  h = act(h, "check");
  assert.equal(h.turn, 5);
});

test("the button moves one seat left between hands, skipping empty seats and wrapping", () => {
  assert.equal(nextButton(null, [6, 2, 4]), 2);
  assert.equal(nextButton(2, [2, 4, 6]), 4);
  assert.equal(nextButton(4, [2, 6]), 6);
  assert.equal(nextButton(6, [2, 4, 6]), 2);
});

// Betting

test("minimum raise is the big blind, then the size of the last full raise", () => {
  let h = deal(nine, { button: 0 });
  assert.deepEqual(holdemLegalActions(h, 3).raise, { min: 6, max: 300 });
  assert.equal(holdemLegalActions(h, 3).call, 3);
  assert.equal(holdemLegalActions(h, 3).check, false);
  assert.throws(() => act(h, "raise", 5), /from 6 to 300/);
  h = act(h, "raise", 10); // raises by 7
  assert.deepEqual(holdemLegalActions(h, 4).raise, { min: 17, max: 300 });
  h = act(h, "raise", 30); // raises by 20
  assert.deepEqual(holdemLegalActions(h, 5).raise, { min: 50, max: 300 });
});

test("after the flop the minimum bet is the big blind, and a bet sets the next raise", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  h = act(h, "call");
  h = act(h, "call");
  h = act(h, "check");
  h = nextStreet(h);
  const legal = holdemLegalActions(h, h.turn);
  assert.deepEqual(legal.bet, { min: 3, max: 297 });
  assert.equal(legal.raise, null);
  assert.equal(legal.check, true);
  h = act(h, "bet", 20);
  assert.deepEqual(holdemLegalActions(h, h.turn).raise, { min: 40, max: 297 });
  assert.equal(holdemLegalActions(h, h.turn).bet, null);
});

test("an all-in short of a full raise is allowed, and the raiser can then only call", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s" }, { button: 0 });
  h = act(h, "raise", 200); // button raises by 197
  h = act(h, "raise", 300); // big blind all-in: a raise of only 100
  assert.equal(seatOf(h, 1).allIn, true);
  const legal = holdemLegalActions(h, 0);
  assert.equal(legal.call, 100);
  assert.equal(legal.raise, null);
  h = act(h, "call");
  assert.equal(h.phase, "street-over");
  assert.equal(h.runOut, true);
});

test("the big blind gets the option when nobody raised, and a raise reopens the action", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  h = act(h, "call"); // button
  h = act(h, "call"); // small blind completes
  assert.equal(h.turn, 2);
  assert.equal(holdemLegalActions(h, 2).check, true);
  assert.deepEqual(holdemLegalActions(h, 2).raise, { min: 6, max: 300 });
  h = act(h, "raise", 9);
  assert.equal(h.phase, "betting");
  assert.equal(h.turn, 0);
  h = act(h, "call");
  h = act(h, "call");
  assert.equal(h.phase, "street-over");
  assert.equal(pot(h), 27);
});

test("checking around on every street reaches a showdown", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  h = act(h, "call");
  h = act(h, "call");
  h = act(h, "check");
  for (const street of ["flop", "turn", "river"]) {
    h = nextStreet(h);
    assert.equal(h.street, street);
    assert.equal(h.phase, "betting");
    h = act(h, "check");
    h = act(h, "check");
    h = act(h, "check");
    assert.equal(h.phase, "street-over");
  }
  h = nextStreet(h);
  assert.equal(h.phase, "settled");
  assert.equal(h.result.showdown, true);
  assert.equal(h.board.length, 5);
  assertNetsZero(h);
});

// Winning without a showdown

test("everyone folding to a bet wins the pot, with no cards shown and the bet returned", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  h = act(h, "call");
  h = act(h, "call");
  h = act(h, "check");
  h = nextStreet(h);
  h = act(h, "bet", 20); // seat 1
  h = act(h, "fold");
  h = act(h, "fold");
  assert.equal(h.phase, "settled");
  assert.deepEqual(h.result, { winners: [1], showdown: false, showOrder: [] });
  assert.ok(h.players.every((p) => !p.shown));
  const results = holdemResults(h);
  assert.deepEqual(
    results.map(({ seat, putIn, won, net }) => ({ seat, putIn, won, net })),
    [
      { seat: 0, putIn: 3, won: 0, net: -3 },
      { seat: 1, putIn: 3, won: 9, net: 6 },
      { seat: 2, putIn: 3, won: 0, net: -3 },
    ],
  );
  assertNetsZero(h);
});

test("everyone folding to the big blind wins the small blind", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  h = act(h, "fold");
  h = act(h, "fold");
  assert.equal(h.phase, "settled");
  const nets = holdemResults(h).map((r) => r.net);
  assert.deepEqual(nets, [0, -1, 1]);
});

// Showdown

test("the river bettor shows first; a called hand that's beaten is mucked", () => {
  // Board 2d 7h 9c Js 4s: seat 1 has a pair of jacks, seat 2 a pair of nines.
  let h = deal({ 0: "3c 5d", 1: "Jh Kc", 2: "9h Ac" }, { button: 0 });
  h = act(h, "call");
  h = act(h, "call");
  h = act(h, "check");
  h = nextStreet(h);
  h = act(h, "check");
  h = act(h, "check");
  h = act(h, "fold"); // seat 0
  h = nextStreet(h);
  h = act(h, "check");
  h = act(h, "check");
  h = nextStreet(h);
  h = act(h, "check"); // seat 1
  h = act(h, "bet", 10); // seat 2 bets the river
  h = act(h, "call");
  h = nextStreet(h);
  assert.deepEqual(h.result.showOrder, [2, 1]);
  assert.deepEqual(h.result.winners, [1]);
  // The bettor shows first; the caller wins, so shows too.
  assert.equal(seatOf(h, 2).shown, true);
  assert.equal(seatOf(h, 1).shown, true);
  assertNetsZero(h);
});

test("with no river bet, the first player left of the button shows first; losers muck", () => {
  // Seat 1 shows a pair of jacks first, seat 2's nines are beaten and mucked, seat 0's aces win.
  let h = deal({ 0: "Ad Ah", 1: "Jh Kc", 2: "9h Ac" }, { button: 0 });
  h = act(h, "call");
  h = act(h, "call");
  h = act(h, "check");
  h = checkDown(h);
  assert.deepEqual(h.result.showOrder, [1, 2, 0]);
  assert.deepEqual(h.result.winners, [0]);
  assert.equal(seatOf(h, 1).shown, true);
  assert.equal(seatOf(h, 2).shown, false);
  assert.equal(seatOf(h, 0).shown, true);
  assert.equal(seatOf(h, 0).won, 9);
  assertNetsZero(h);
});

test("an all-in before the flop turns every hand up and runs out the board", () => {
  let h = deal({ 0: "Ad Ah", 1: "Kh Kc", 2: "3d 8c" }, { button: 0 });
  h = act(h, "raise", 300); // button all-in
  h = act(h, "call"); // small blind calls all-in
  h = act(h, "fold"); // big blind folds
  assert.equal(h.phase, "street-over");
  assert.equal(h.runOut, true);
  assert.equal(seatOf(h, 0).shown, true);
  assert.equal(seatOf(h, 1).shown, true);
  assert.equal(seatOf(h, 2).shown, false);

  // A watcher sees both all-in hands before the board comes out.
  const view = holdemHandView(h, null);
  assert.deepEqual(view.players[0].cards, cards("Ad Ah"));
  assert.deepEqual(view.players[1].cards, cards("Kh Kc"));
  assert.deepEqual(view.players[2].cards, []);

  for (const street of ["flop", "turn", "river"]) {
    h = nextStreet(h);
    assert.equal(h.street, street);
    assert.equal(h.phase, "street-over");
    assert.equal(h.turn, null);
  }
  h = nextStreet(h);
  assert.equal(h.phase, "settled");
  assert.deepEqual(h.result.winners, [0]);
  assert.deepEqual(
    holdemResults(h).map((r) => r.net),
    [303, -300, -3],
  );
});

test("a three-way split pot gives the odd chip to the first winner left of the button", () => {
  // The board is a straight everyone plays.
  const board = "Ts Jd Qh Kc As";
  let h = deal(
    { 0: "2h 3h", 1: "2s 3s", 2: "2d 4d", 3: "4h 5h" },
    { button: 0, board },
  );
  h = act(h, "call"); // seat 3
  h = act(h, "call"); // seat 0
  h = act(h, "fold"); // small blind folds, leaving 1 in the pot
  h = act(h, "check"); // big blind
  h = checkDown(h);
  assert.equal(pot(h), 10);
  assert.deepEqual(h.result.winners, [2, 3, 0]);
  assert.deepEqual(
    holdemResults(h).map(({ seat, won }) => ({ seat, won })),
    [
      { seat: 0, won: 3 },
      { seat: 1, won: 0 },
      { seat: 2, won: 4 },
      { seat: 3, won: 3 },
    ],
  );
  assertNetsZero(h);
});

// Illegal actions

test("illegal actions throw and leave the hand unchanged", () => {
  const h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  const before = JSON.stringify(h);
  assert.throws(() => applyHoldemAction(h, 1, { type: "call" }), /turn/);
  assert.throws(() => act(h, "check"), /facing a bet/);
  assert.throws(() => act(h, "bet", 10), /Can't bet/);
  assert.throws(() => act(h, "raise", 5), /from 6 to 300/);
  assert.throws(() => act(h, "raise", 301), /from 6 to 300/);
  assert.throws(() => act(h, "raise", 7.5), /from 6 to 300/);
  assert.throws(() => act(h, "allin"), /Unknown action allin/);
  assert.equal(JSON.stringify(h), before);

  let flop = act(act(act(h, "call"), "call"), "check");
  flop = nextStreet(flop);
  assert.throws(() => act(flop, "call"), /Nothing to call/);
  assert.throws(() => act(flop, "raise", 10), /Can't raise/);
});

test("needs two players, unique seats, and a dealt-in button", () => {
  const deck = cards("2c 3c 4c 5c 6c 7c 8c 9c Tc Jc Qc Kc Ac");
  assert.throws(() => dealHoldemHand(deck, [{ seat: 0, userId: "a" }], 0));
  assert.throws(() =>
    dealHoldemHand(
      deck,
      [
        { seat: 0, userId: "a" },
        { seat: 0, userId: "b" },
      ],
      0,
    ),
  );
  assert.throws(() =>
    dealHoldemHand(
      deck,
      [
        { seat: 0, userId: "a" },
        { seat: 1, userId: "b" },
      ],
      5,
    ),
  );
});

// Leaving and timeouts

test("a player who leaves folds out of turn; the turn stays where it was", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  assert.equal(h.turn, 0);
  h = foldSeat(h, 2);
  assert.equal(seatOf(h, 2).folded, true);
  assert.equal(h.turn, 0);
  h = act(h, "call");
  h = act(h, "call");
  // The big blind left, so the street ends without waiting on them.
  assert.equal(h.phase, "street-over");
});

test("a leaver that leaves one player wins them the pot; an all-in player can't be folded", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s" }, { button: 0 });
  h = foldSeat(h, 1);
  assert.equal(h.phase, "settled");
  assert.deepEqual(h.result.winners, [0]);
  assertNetsZero(h);

  let allIn = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  allIn = act(allIn, "raise", 300);
  assert.equal(foldSeat(allIn, 0), allIn);
});

test("a leaver forfeits everything they put in, including a bet nobody called", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s" }, { button: 0 });
  h = foldSeat(h, 1); // the big blind leaves
  assert.deepEqual(
    holdemResults(h).map((r) => r.net),
    [3, -3],
  );

  h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  h = act(h, "raise", 100); // seat 0
  h = foldSeat(h, 0);
  h = act(h, "fold"); // seat 1
  assert.equal(h.phase, "settled");
  assert.deepEqual(
    holdemResults(h).map((r) => r.net),
    [-100, -1, 101],
  );
  assertNetsZero(h);
});

test("a leaver between streets that leaves one player able to bet makes it a run-out", () => {
  // Unequal stacks can't happen with a fresh 300 each hand; set one up as if stacks carried over.
  let h = deal({ 0: "Ad Ah", 1: "Kh Kc", 2: "3d 8c" }, { button: 0 });
  h = {
    ...h,
    players: h.players.map((p) => (p.seat === 0 ? { ...p, stack: 17 } : p)),
  };
  h = act(h, "raise", 17); // seat 0 all-in
  h = act(h, "call");
  h = act(h, "call");
  assert.equal(h.phase, "street-over");
  assert.equal(h.runOut, false); // seats 1 and 2 could still bet

  h = foldSeat(h, 2);
  assert.equal(h.runOut, true);
  assert.equal(seatOf(h, 0).shown, true);
  assert.equal(seatOf(h, 1).shown, true);
  assert.equal(seatOf(h, 2).shown, false);
  h = nextStreet(h);
  assert.equal(h.street, "flop");
  assert.equal(h.phase, "street-over");
  assert.equal(h.turn, null);
});

test("a turn that runs out checks if it can, otherwise folds", () => {
  let h = deal({ 0: "3c 8d", 1: "3h 8s", 2: "3d 8c" }, { button: 0 });
  assert.deepEqual(timeoutAction(h, 0), { type: "fold" });
  h = act(h, "call");
  h = act(h, "call");
  assert.deepEqual(timeoutAction(h, 2), { type: "check" });
});

// Views

test("a view shows your own cards and hides everyone else's", () => {
  let h = deal({ 0: "Ad Ah", 1: "Kh Kc", 2: "3d 8c" }, { button: 0 });
  const mine = holdemHandView(h, 1);
  assert.deepEqual(mine.players[1].cards, cards("Kh Kc"));
  assert.deepEqual(mine.players[0].cards, [null, null]);
  assert.deepEqual(mine.players[2].cards, [null, null]);
  assert.ok(!("deck" in mine));
  assert.ok(!JSON.stringify(holdemHandView(h, null)).includes("hearts"));

  h = act(h, "call");
  h = act(h, "call");
  h = act(h, "fold"); // seat 2 folds
  h = nextStreet(h);
  const after = holdemHandView(h, 1);
  assert.deepEqual(after.players[2].cards, []);
  assert.equal(after.players[1].handName, "Pair of kings");
  assert.equal(after.players[0].handName, null);
  assert.equal(after.pot, 9);
  assert.deepEqual(holdemHandView(h, 2).players[2].cards, cards("3d 8c"));
});

test("the view names the shown hands and the winning five cards at showdown", () => {
  let h = deal({ 0: "Ad Ah", 1: "Kh Kc" }, { button: 0 });
  h = act(h, "call");
  h = act(h, "check");
  h = checkDown(h);
  const view = holdemHandView(h, null);
  const winner = view.players[0];
  assert.equal(winner.handName, "Pair of aces");
  assert.equal(winner.bestCards.length, 5);
  assert.equal(winner.won, 6);
  assert.equal(view.result.showdown, true);
});
