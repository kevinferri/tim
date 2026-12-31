"use client";

import { useEffect, useState } from "react";
import type { HoldemPlayerView, HoldemTableView } from "@tim/casino";
import {
  CHIP_MS,
  FlyingStacks,
  reducedMotion,
  type Flight,
} from "@/games/casino";
import {
  BET_LANDED_MS,
  POT_CHIPS,
  POT_GATHERED_MS,
  stackSelector,
} from "./use-pot-chips";
import { POT_SHOWN, potChips, potStacks } from "../lib/pot-stacks";
import { winnerBeatMs } from "./felt";

// Once gathered, the pot sits a moment before it goes, as blackjack's payout does; longer at a showdown, to read the hands.
// A last call lands first. All within HOLDEM_RESULTS_MS.
const FOLD_HOLD_MS = POT_GATHERED_MS + 350;
const SHOWDOWN_HOLD_MS = BET_LANDED_MS + POT_GATHERED_MS + 700;
const PAY_MS = CHIP_MS.collect;
// When the chips reach the stack, as their landing sounds.
const LANDED_MS = PAY_MS * 0.85;

/** Slides the pot into the winners' stacks as a hand ends. Live only: a load or reconnect shows it already paid. */
export function usePayout(
  view: HoldemTableView | null,
  live: boolean,
  mySeat: number | null,
  /** The pot's chips as they went in. */
  chips: number[],
) {
  const phase = view?.phase;
  const [prevPhase, setPrevPhase] = useState(phase);
  const [stage, setStage] = useState<"held" | "paying" | "paid">("paid");
  const [animated, setAnimated] = useState(false);
  const [flights, setFlights] = useState<Flight[]>([]);
  // While rendering, so the results never show for a frame as already paid.
  if (phase !== prevPhase) {
    setPrevPhase(phase);
    setFlights([]);
    const animate =
      phase === "results" &&
      prevPhase === "playing" &&
      live &&
      !reducedMotion();
    setAnimated(animate);
    setStage(animate ? "held" : "paid");
  }

  useEffect(() => {
    if (stage === "paid" || !view?.hand) return;
    if (stage === "paying") {
      const timer = setTimeout(() => setStage("paid"), LANDED_MS);
      return () => clearTimeout(timer);
    }
    const { handNumber } = view;
    const { players, result } = view.hand;
    const timer = setTimeout(
      () => {
        const winners = players.filter((p) => p.won);
        const loudest = winners.find((p) => p.seat === mySeat) ?? winners[0];
        // One winner: the pot's stacks fly as they stand, together, as blackjack's payouts do.
        const stacks = document.querySelectorAll("[data-pot-stack]").length;
        if (winners.length === 1 && stacks > 0) {
          const [winner] = winners;
          setFlights(
            potStacks(potChips(chips, winner.won ?? 0), stacks).map(
              (chips, i) => ({
                id: `${handNumber}:${winner.seat}:${i}`,
                amount: chips.reduce((n, c) => n + c, 0),
                chips,
                max: POT_SHOWN,
                from: `[data-pot-stack="${i}"]`,
                to: stackSelector(winner.seat),
                ms: PAY_MS,
                vanish: true,
                mine: winner.seat === mySeat,
                silent: i > 0,
              }),
            ),
          );
          setStage("paying");
          return;
        }
        // A split pot leaves as one stack for each winner, together.
        setFlights(
          winners.map((p) => ({
            id: `${handNumber}:${p.seat}`,
            amount: p.won ?? 0,
            from: POT_CHIPS,
            to: stackSelector(p.seat),
            ms: PAY_MS,
            vanish: true,
            mine: p.seat === mySeat,
            silent: p !== loudest,
          })),
        );
        setStage("paying");
      },
      result?.showdown
        ? winnerBeatMs(view?.hand) + SHOWDOWN_HOLD_MS
        : FOLD_HOLD_MS,
    );
    return () => clearTimeout(timer);
    // Once per stage; later updates don't change the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const settled = phase === "results";
  const paid = settled && stage === "paid";
  return {
    /** These results are playing out live. */
    animated,
    /** The winnings have landed. */
    paid,
    /** The pot is still on the felt. */
    potShown: !settled || stage === "held",
    /** Keep up/downs as they were until the chips land. */
    holdNet: phase === "playing" || (settled && !paid),
    /** A player with their winnings only counted once they've landed. */
    asPaid: (player: HoldemPlayerView): HoldemPlayerView => {
      if (!player.won) return player;
      return paid
        ? { ...player, allIn: false }
        : { ...player, stack: player.stack - player.won };
    },
    layer: (
      <FlyingStacks
        flights={flights}
        onDone={(id) => setFlights((fs) => fs.filter((f) => f.id !== id))}
      />
    ),
  };
}
