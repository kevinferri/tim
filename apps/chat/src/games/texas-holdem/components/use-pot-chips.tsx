"use client";

import { useEffect, useState } from "react";
import type { HoldemTableView } from "@tim/casino";
import {
  CHIP_MS,
  FlyingStacks,
  MAX_SHOWN,
  STACK_STEP,
  breakdown,
  reducedMotion,
  type Flight,
} from "@/games/casino";
import { chipMoves, type ChipMove } from "../lib/pot-chips";
import { POT_SHOWN, potChips, potStacks } from "../lib/pot-stacks";

/** When a bet lands in front of its player, for its sound. */
export const BET_LANDED_MS = CHIP_MS.place * 0.85;
// The last call sits a moment before the bets are collected.
const COLLECT_DELAY_MS = 60;
// Quicker than blackjack's sweep: the next street waits on it (HOLDEM_STREET_MS).
const SWEEP_MS = 600;
/** When a street's bets, collected once the last one lands, are all in the pot. */
export const POT_GATHERED_MS = COLLECT_DELAY_MS + SWEEP_MS;

export const POT_CHIPS = "[data-pot-chips]";
// The player's avatar, as at blackjack: bets leave from it and winnings fly into it.
export const stackSelector = (seat: number) => `[data-rail-seat="${seat}"]`;
const betSelector = (seat: number) => `[data-street-bet="${seat}"]`;

// Each flight is built once: a new object would restart its animation. A collected bet flies in parts, one
// per pot stack its chips go to; `gid` names the bet they came from.
type Move = ChipMove & { flight: Flight; gid?: string };

const toFlight = (
  { seat, amount, kind }: ChipMove,
  id: string,
  mine: boolean,
  silent: boolean,
): Flight => ({
  id,
  amount,
  from: kind === "bet" ? stackSelector(seat) : betSelector(seat),
  to: kind === "bet" ? betSelector(seat) : stackSelector(seat),
  ms: kind === "bet" ? CHIP_MS.place : SWEEP_MS,
  // A bet and bets into the pot land on a stack; a return drops into its player.
  vanish: true,
  settle: kind !== "return",
  mine,
  silent,
});

const total = (chips: number[]) => chips.reduce((n, c) => n + c, 0);

/** How far up a stack of `length` chips, `max` drawn, the chip at `index` sits. */
const riseAt = (index: number, length: number, max: number) =>
  Math.max(0, index - Math.max(0, length - max)) * STACK_STEP;

/** Takes each of `chips` out of `stacks`, from the top. */
const without = (stacks: number[][], chips: number[]) => {
  const left = stacks.map((s) => [...s]);
  for (const chip of chips) {
    const s = left.find((x) => x.includes(chip));
    s?.splice(s.lastIndexOf(chip), 1);
  }
  return left;
};

/** Bets slide in front of their players, then into the pot together once the street's betting is done. Live only. */
export function usePotChips(
  view: HoldemTableView | null,
  live: boolean,
  mySeat: number | null,
  /** The most pot stacks there's room for. */
  most: number,
  /** When the view undoes a move shown early, the server's table before it: that move's chips go back without a flight. */
  correctedFrom: HoldemTableView | null,
) {
  const [prev, setPrev] = useState({ view, id: 0 });
  // In the air, and waiting for the last bet to land.
  const [moving, setMoving] = useState<Move[]>([]);
  const [queued, setQueued] = useState<Move[]>([]);
  // Each seat's chips in front of it this street, bottom to top: a call or raise piles on top, so a stack never shrinks.
  const [piles, setPiles] = useState<ReadonlyMap<number, number[]>>(new Map());
  // The chips of each bet gathered into the pot this hand, so the pot keeps them as they were.
  const [gathered, setGathered] = useState<{ id: string; chips: number[] }[]>(
    [],
  );
  const potTotal = view?.hand?.pot ?? 0;
  const stacksOf = (entries: { chips: number[] }[]) =>
    potStacks(
      potChips(
        entries.flatMap((g) => g.chips),
        potTotal,
      ),
      most,
    );
  // While rendering, so no bet shows for a frame before it lands.
  if (view !== prev.view) {
    setPrev({ view, id: prev.id + 1 });
    const keep = live && prev.view?.hand?.button === view?.hand?.button;
    const moves =
      live && prev.view && view && !reducedMotion()
        ? chipMoves(correctedFrom ?? prev.view, view)
        : [];
    const nextPiles = new Map(keep ? piles : []);
    const betRise = new Map<number, number>();
    for (const m of moves) {
      if (m.kind !== "bet") continue;
      const onto = m.onto ?? 0;
      const known = nextPiles.get(m.seat);
      const under =
        onto === 0
          ? []
          : known && total(known) === onto
            ? known
            : breakdown(onto);
      const pile = [...under, ...breakdown(m.amount)];
      nextPiles.set(m.seat, pile);
      // Lands on top of what's already in front of them.
      betRise.set(m.seat, riseAt(under.length, pile.length, MAX_SHOWN));
    }
    setPiles(nextPiles);
    const first = moves.find((m) => m.kind !== "bet");
    // A collected bet goes in as the chips it was piled up from.
    const chipsOf = (m: ChipMove) => {
      const pile = nextPiles.get(m.seat);
      return pile && total(pile) === m.amount ? pile : breakdown(m.amount);
    };
    const collected = moves
      .filter((m) => m.kind === "collect")
      .map((m) => ({ id: `${prev.id}:${m.seat}`, chips: chipsOf(m), m }));
    const nextGathered = [...(keep ? gathered : []), ...collected];
    if (collected.length || !keep) setGathered(nextGathered);
    // Where each part lands: on top of its pot stack, after the bets ahead of it.
    const final = stacksOf(nextGathered);
    const filled = without(
      final,
      collected.flatMap((c) => c.chips),
    ).map((s) => s.length);
    const launched = moves.flatMap((m): Move[] => {
      const id = `${prev.id}:${m.kind}:${m.seat}`;
      const mine = m.kind === "bet" && m.seat === mySeat;
      // Bets have their own sound (useHandEvents), and bets collected together make one.
      const silent = m !== first;
      if (m.kind === "bet")
        return [
          {
            ...m,
            flight: {
              ...toFlight(m, id, mine, silent),
              toRise: betRise.get(m.seat),
            },
          },
        ];
      if (m.kind !== "collect")
        return [{ ...m, flight: toFlight(m, id, mine, silent) }];
      const { id: gid, chips } = collected.find((c) => c.m === m)!;
      // Its chips by the stack they go to, in the order they sit in the pile.
      const parts = new Map<number, number[]>();
      for (const chip of chips) {
        const at = Math.max(
          0,
          final.findIndex((s) => s.includes(chip)),
        );
        parts.set(at, [...(parts.get(at) ?? []), chip]);
      }
      let below = 0;
      return [...parts].map(([at, part], k) => {
        const flight: Flight = {
          ...toFlight(
            { ...m, amount: total(part) },
            `${id}:${at}`,
            mine,
            silent || k > 0,
          ),
          to: `[data-pot-stack="${at}"]`,
          chips: part,
          max: POT_SHOWN,
          fromRise: riseAt(below, chips.length, MAX_SHOWN),
          toRise: riseAt(filled[at], final[at].length, POT_SHOWN),
        };
        below += part.length;
        filled[at] += part.length;
        return { ...m, amount: total(part), flight, gid };
      });
    });
    const bets = launched.filter((m) => m.kind === "bet");
    const rest = launched.filter((m) => m.kind !== "bet");
    if (correctedFrom)
      setMoving([
        ...moving.filter((m) => m.kind !== "bet" || m.seat !== mySeat),
        ...bets,
      ]);
    else if (bets.length || !keep)
      setMoving(keep ? [...moving, ...bets] : bets);
    if (rest.length || !keep) setQueued(keep ? [...queued, ...rest] : rest);
  }

  const sum = (moves: Move[], kind: ChipMove["kind"], seat?: number) =>
    moves.reduce(
      (n, m) =>
        m.kind === kind && (seat === undefined || m.seat === seat)
          ? n + m.amount
          : n,
      0,
    );
  const pot = Math.max(
    0,
    potTotal - sum(moving, "collect") - sum(queued, "collect"),
  );

  // The pot laid out as it will be, less what's still on its way: each part lands on its own stack.
  const inAir = new Set(
    [...moving, ...queued].flatMap((m) => (m.gid ? [m.gid] : [])),
  );
  const shownStacks = without(
    stacksOf(gathered),
    gathered.filter((g) => inAir.has(g.id)).flatMap((g) => g.chips),
  );
  // All of it, the bets still on their way included: what the winner takes.
  const whole = potChips(
    gathered.flatMap((g) => g.chips),
    potTotal,
  );

  const landing = moving.length > 0;
  useEffect(() => {
    if (landing || queued.length === 0) return;
    const timer = setTimeout(() => {
      setMoving(queued);
      setQueued([]);
    }, COLLECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [landing, queued]);

  const players = view?.hand?.players ?? [];
  // A stack gets its uncalled bet back only once it lands.
  const returning = (seat: number) =>
    sum(moving, "return", seat) + sum(queued, "return", seat);
  return {
    /** Collected so far. */
    pot,
    /** The whole pot, bets on their way included. */
    total: potTotal,
    /** Its stacks as they stand, some maybe still empty, waiting for chips on their way. */
    stacks: shownStacks,
    /** The whole pot's chips, bets still on their way included. */
    allChips: whole,
    /** What's in front of a seat right now, and its chips while they're the ones piled up. */
    betOf: (seat: number) => {
      const amount = Math.max(
        0,
        (players.find((p) => p.seat === seat)?.streetBet ?? 0) +
          sum(queued, "collect", seat) +
          sum(queued, "return", seat) -
          sum(moving, "bet", seat),
      );
      // Chips still in the air are the pile's top ones.
      const flying = moving.reduce(
        (n, m) =>
          m.kind === "bet" && m.seat === seat
            ? n + breakdown(m.amount).length
            : n,
        0,
      );
      const pile = piles.get(seat) ?? [];
      const chips = pile.slice(0, Math.max(0, pile.length - flying));
      return { amount, chips: total(chips) === amount ? chips : undefined };
    },
    returning,
    layer: (
      <FlyingStacks
        flights={moving.map((m) => m.flight)}
        onDone={(id) => setMoving((ms) => ms.filter((m) => m.flight.id !== id))}
      />
    ),
  };
}
