"use client";

import { useEffect, useState } from "react";
import type { HoldemHandView, HoldemTableAction } from "@tim/casino";
import {
  callNow,
  preActionMove,
  stillHolds,
  type PreAction,
} from "../lib/pre-action";

// Long enough to see the ticked box play, as a bubble from anyone else would.
const FIRE_MS = 400;

/** Your pre-action: picked while you wait, lapsing with the street or the price, played as your turn comes. */
export function usePreAction({
  hand,
  handKey,
  mySeat,
  myTurn,
  live,
  undone,
  act,
}: {
  hand: HoldemHandView | null;
  handKey: string | null;
  mySeat: number | null;
  myTurn: boolean;
  live: boolean;
  /** Your last move was shown early but didn't stand. */
  undone: boolean;
  act: (action: HoldemTableAction) => void;
}) {
  const me = hand?.players.find((p) => p.seat === mySeat) ?? null;
  const street = hand && `${handKey}-${hand.street}`;
  const [picked, setPicked] = useState<{
    pre: PreAction;
    street: string;
  } | null>(null);

  const call = me ? callNow(hand!.currentBet, me.streetBet, me.stack) : 0;
  // Not between streets: the bets are swept but currentBet lingers, and a pick would lapse with the next card.
  const open =
    live &&
    !!me &&
    !me.folded &&
    !me.allIn &&
    hand!.phase === "betting" &&
    !hand!.runOut;
  const pre =
    open && picked?.street === street && stillHolds(picked.pre, call, me!.stack)
      ? picked.pre
      : null;

  // Spent when the hand ends (handKey repeats heads-up, so it can't tell hands apart) or when your turn comes
  // and it doesn't play: you act yourself, and your own bet could bring the price back to a lapsed pick's.
  const [turnSeen, setTurnSeen] = useState(myTurn);
  if (myTurn !== turnSeen) {
    setTurnSeen(myTurn);
    if (myTurn && !pre) setPicked(null);
  }
  if (picked && (!hand || hand.result)) setPicked(null);
  // Picked while that move was showing: it mustn't play in its place now the turn is back.
  const [undoneSeen, setUndoneSeen] = useState(undone);
  if (undone !== undoneSeen) {
    setUndoneSeen(undone);
    if (undone) setPicked(null);
  }

  const legal = myTurn ? hand?.legal : null;
  useEffect(() => {
    if (!pre || !legal || !me) return;
    const timer = setTimeout(() => {
      setPicked(null);
      const move = preActionMove(pre, legal, me.stack);
      if (move) act(move);
    }, FIRE_MS);
    return () => clearTimeout(timer);
    // Once per turn it meets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!pre && !!legal]);

  return {
    /** Pre-actions can be picked now. */
    open: open && !myTurn,
    pre,
    call,
    /** Call any can't be set into a call that takes your whole stack. */
    callAnyOk: !!me && call < me.stack,
    /** Your turn came with one set: it plays in a moment, so no menu. */
    playing: !!pre && !!legal,
    toggle: (next: PreAction) =>
      street &&
      setPicked(pre?.kind === next.kind ? null : { pre: next, street: street }),
  };
}
