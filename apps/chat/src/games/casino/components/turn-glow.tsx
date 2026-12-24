"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { DEAL_EASING, DEAL_MS } from "../deal";
import { CARD_PX, type CardSize } from "./playing-card";

// The chat's glow in the table's gold (amber-300, like "Your turn" and the YOU tag).
const TURN_GLOW =
  "shadow-[0_0_1px_white,inset_0_0_1px_white,0_0_2px_#fcd34d,0_0_5px_#fcd34d,0_0_10px_#fcd34d]";

// Room between the cards and the glow around them.
const GLOW_PAD_PX = 4;
// How long the glow takes to widen for a new card, at the very end of its flight.
const GROW_MS = 180;

/** Whose turn it is, around their cards. Place inside the cards' box. */
export function TurnGlow({
  count,
  size,
  growDelayMs = 0,
}: {
  count: number;
  size: CardSize;
  /** When the newest card starts its flight (a hit waits a beat first). */
  growDelayMs?: number;
}) {
  const px = CARD_PX[size];
  const cardsW = px.w + (count - 1) * (px.w - px.overlap);
  const ref = useRef<HTMLDivElement>(null);

  // Fades in once the cards' flights land; passive, so it runs after their layout effects start them.
  useEffect(() => {
    const el = ref.current;
    if (!el?.parentElement) return;
    const landing = el.parentElement
      .getAnimations({ subtree: true })
      // Only the cards' Web Animations flights, not CSS animations (badges) or transitions (this glow's width).
      .filter((a) => !(a instanceof CSSAnimation || a instanceof CSSTransition))
      .map((a) => {
        const end = Number(a.effect?.getComputedTiming().endTime ?? 0);
        return end - Number(a.currentTime ?? 0);
      });
    const fade = el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 200,
      delay: Math.max(0, ...landing.filter(Number.isFinite)),
      fill: "forwards",
    });
    return () => fade.cancel();
  }, []);

  return (
    // Its own width transition, not the layout's, so it grows as a dealt card arrives instead of ahead of it.
    <div
      ref={ref}
      aria-hidden
      className={cn(
        "pointer-events-none absolute -left-1 -top-1 rounded-lg opacity-0 transition-[width]",
        TURN_GLOW,
      )}
      style={{
        width: cardsW + 2 * GLOW_PAD_PX,
        height: px.h + 2 * GLOW_PAD_PX,
        // Holds its size until the card has nearly landed, then widens to take it in.
        transitionDuration: `${GROW_MS}ms`,
        transitionDelay: `${growDelayMs + DEAL_MS - GROW_MS}ms`,
        transitionTimingFunction: DEAL_EASING,
      }}
    />
  );
}
