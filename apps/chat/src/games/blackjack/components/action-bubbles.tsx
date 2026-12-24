"use client";

import { useEffect, useRef } from "react";
import type { BlackjackTableView } from "@tim/casino";
import {
  BUBBLE_MS,
  JOINED,
  joinsBetween,
  playDoubleSound,
  playJoinSound,
  playStandSound,
  useSeatBubbles,
} from "@/games/casino";

// A hit is quick: its card says the rest.
const HIT_BUBBLE_MS = 1100;
// A move that busts: gone as its card lands and the Bust badge takes over (the card waits a beat, then flies).
const SHORT_BUBBLE_MS = 820;

/** A player's hit, double or stand (a timeout reads as one too), inferred from two updates; a split shows itself. */
function actionBetween(prev: BlackjackTableView, next: BlackjackTableView) {
  if (prev.phase !== "players" || !prev.turn) return null;
  const { seat, hand } = prev.turn;
  const before = prev.seats[seat]?.hands[hand];
  const after = next.seats[seat]?.hands[hand];
  if (!before || !after) return null;
  // A move that busts still says so, briefly: hit, the card, then the Bust badge in its place.
  const busted = after.outcome === "bust";
  if (after.doubled && !before.doubled)
    return { seat, text: "Double", ms: busted ? SHORT_BUBBLE_MS : BUBBLE_MS };
  const sameHands =
    next.seats[seat]?.hands.length === prev.seats[seat]?.hands.length;
  if (sameHands && after.cards.length > before.cards.length)
    return { seat, text: "Hit", ms: busted ? SHORT_BUBBLE_MS : HIT_BUBBLE_MS };
  const stillPlaying =
    next.phase === "players" &&
    next.turn?.seat === seat &&
    next.turn.hand === hand;
  const sameCards = sameHands && after.cards.length === before.cards.length;
  // Only into the next player or the dealer, not a round cut short.
  const onward = next.phase === "players" || next.phase === "dealer";
  if (!stillPlaying && sameCards && onward)
    return { seat, text: "Stand", ms: BUBBLE_MS };
  return null;
}

/** Each seat's latest action bubble, shown briefly and live only (not on a page load); "Joined" for a new player. */
export function useActionBubbles(
  view: BlackjackTableView | null,
  live: boolean,
  mySeat: number | null,
) {
  const prev = useRef(view);
  const { bubbles, show } = useSeatBubbles();

  useEffect(() => {
    const before = prev.current;
    // Forgotten while disconnected, so a reconnect's first snapshot isn't compared with a stale one (and
    // everyone who sat down meanwhile doesn't get a Joined bubble).
    prev.current = live ? view : null;
    if (!live || !before || !view) return;
    for (const seat of joinsBetween(before.seats, view.seats)) {
      playJoinSound(seat === mySeat);
      show(seat, JOINED);
    }
    const action = actionBetween(before, view);
    if (!action) return;
    // A stand gets a sound, as a hit already has its card's; louder for your own.
    if (action.text === "Stand") playStandSound(action.seat === mySeat);
    if (action.text === "Double") playDoubleSound(action.seat === mySeat);
    show(action.seat, action.text, action.ms);
    // Once per update; your seat only matters when an action comes in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, live]);

  return bubbles;
}
