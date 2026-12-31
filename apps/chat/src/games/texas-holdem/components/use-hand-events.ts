"use client";

import { useEffect, useRef } from "react";
import type { HoldemTableView } from "@tim/casino";
import {
  JOINED,
  joinsBetween,
  playAllIn,
  playBustSound,
  playFoldSound,
  playStandSound,
  playJoinSound,
  playTableSound,
  reducedMotion,
  useSeatBubbles,
} from "@/games/casino";
import { lastAction } from "../lib/last-action";
import { BET_LANDED_MS } from "./use-pot-chips";
import { ALL_IN_LANDS_MS, winnerBeatMs } from "./felt";

const AMOUNT_BUBBLE_MS = 3_000;

/** Each seat's latest action as a bubble, with its sound; live only, so a load or reconnect replays nothing. */
export function useHandEvents(
  view: HoldemTableView | null,
  live: boolean,
  mySeat: number | null,
  /** When the view undoes a move shown early, the server's table before it. */
  correctedFrom: HoldemTableView | null,
) {
  const prev = useRef(view);
  const { bubbles, show } = useSeatBubbles();

  useEffect(() => {
    const before = prev.current;
    prev.current = live ? view : null;
    if (!live || !before || !view) return;
    for (const seat of joinsBetween(before.seats, view.seats)) {
      playJoinSound(seat === mySeat);
      show(seat, JOINED);
    }
    // As blackjack's bets lock: fuller for your own.
    const chipsDown = (mine: boolean) =>
      setTimeout(
        () => playTableSound("chipsStack", { volume: mine ? 0.65 : 0.3 }),
        reducedMotion() ? 0 : BET_LANDED_MS,
      );
    const hand = view.hand;
    if (hand && view.handNumber !== before.handNumber) {
      const inBlinds = hand.players.some(
        (p) => p.seat === mySeat && p.streetBet > 0,
      );
      chipsDown(inBlinds);
    }
    const me = hand?.players.find((p) => p.seat === mySeat);
    if (
      before.phase !== "results" &&
      view.phase === "results" &&
      me &&
      !me.folded &&
      me.won === 0
    )
      // With the winner, after the hands turn over.
      setTimeout(() => playBustSound(true), winnerBeatMs(hand));
    const action = lastAction(correctedFrom ?? before, view);
    if (!action) return;
    if (action.chips) chipsDown(action.seat === mySeat);
    if (action.text === "Check") playStandSound(action.seat === mySeat);
    // Anyone's, here rather than with the toss, so it still sounds without the motion.
    if (action.text === "Fold") playFoldSound(action.seat === mySeat);
    if (action.text === "All-in")
      setTimeout(
        () => playAllIn(action.seat === mySeat),
        reducedMotion() ? 0 : ALL_IN_LANDS_MS,
      );
    // An amount stays up long enough to read.
    show(
      action.seat,
      action.text,
      action.chips && action.text !== "Call" ? AMOUNT_BUBBLE_MS : undefined,
    );
    // Once per update; your seat only matters when an action comes in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, live]);

  return bubbles;
}
