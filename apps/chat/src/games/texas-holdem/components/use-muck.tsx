"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { HoldemTableView } from "@tim/casino";
import {
  CARD_PX,
  PlayingCard,
  reducedMotion,
  type CardSize,
} from "@/games/casino";

// Slides in, then fades where it lands.
const SLIDE_MS = 560;
const FADE_MS = 400;
const TOSS_MS = SLIDE_MS + FADE_MS;
const LANDS = SLIDE_MS / TOSS_MS;
// A flick: fastest as it leaves the hand, then a short skid to a stop.
const FLING = "cubic-bezier(0.2, 0.65, 0.25, 1)";
// The second card follows the first by somewhere in this range.
const LAG_MS = [0, 40];
// How far a fold's cards turn, one way or the other.
const SPIN_DEG = [12, 45];
// How much the second card's turn differs from the first's.
const SPIN_SPREAD_DEG = 12;
// A seat's padding around its cards (HoleCards' p-1).
const HAND_PAD_PX = 4;

// The middle of the community cards.
const MUCK = '[aria-label="Board"]';
const holeCardsSelector = (seat: number) => `[data-hole-cards="${seat}"]`;

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** Where a fold's cards land and how far they turn: both the same way, as one flick of the wrist, a random way each fold. */
function landings(cards: number) {
  const spin =
    (Math.random() < 0.5 ? -1 : 1) * between(SPIN_DEG[0], SPIN_DEG[1]);
  return Array.from({ length: cards }, () => ({
    x: between(-6, 6),
    y: between(-5, 5),
    rotate: spin + between(-SPIN_SPREAD_DEG, SPIN_SPREAD_DEG),
  }));
}

type Toss = {
  id: string;
  seat: number;
  cards: number;
  landings: ReturnType<typeof landings>;
  lagMs: number;
  size: CardSize;
};

/** Folds: the cards tossed face down into the middle of the board, gone as they land. Yours also stay in front of you, dimmed, to remember. Live only. */
export function useMuck(
  view: HoldemTableView | null,
  live: boolean,
  size: CardSize,
) {
  const [prev, setPrev] = useState({ view, id: 0 });
  const [tossing, setTossing] = useState<Toss[]>([]);
  if (view !== prev.view) {
    setPrev({ view, id: prev.id + 1 });
    const sameHand =
      live && !!prev.view?.hand && prev.view.hand.button === view?.hand?.button;
    const folds =
      sameHand && !reducedMotion()
        ? (view?.hand?.players ?? []).flatMap((p) => {
            const before = prev.view!.hand!.players.find(
              (b) => b.seat === p.seat,
            );
            return p.folded && before && !before.folded
              ? [{ seat: p.seat, cards: before.cards.length }]
              : [];
          })
        : [];
    if (folds.length || !sameHand)
      setTossing([
        ...(sameHand ? tossing : []),
        ...folds.map((f) => ({
          id: `${prev.id}:${f.seat}`,
          ...f,
          landings: landings(f.cards),
          lagMs: between(LAG_MS[0], LAG_MS[1]),
          size,
        })),
      ]);
  }

  return tossing.length > 0 && typeof document !== "undefined"
    ? createPortal(
        tossing.map((t) => (
          <TossedCards
            key={t.id}
            toss={t}
            onDone={() => setTossing((ts) => ts.filter((x) => x.id !== t.id))}
          />
        )),
        document.body,
      )
    : null;
}

/** A folded hand sliding face down from its seat into the muck, turning as it goes, then gone. */
function TossedCards({ toss, onDone }: { toss: Toss; onDone: () => void }) {
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [muck, setMuck] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const seat = document
      .querySelector(holeCardsSelector(toss.seat))
      ?.getBoundingClientRect();
    const pile = document.querySelector(MUCK)?.getBoundingClientRect();
    if (!seat || !pile) {
      onDone();
      return;
    }
    const to = { x: pile.left + pile.width / 2, y: pile.top + pile.height / 2 };
    setMuck(to);
    const from = CARD_PX[toss.size];
    const anims = refs.current.flatMap((el, i) => {
      if (!el) return [];
      const slot = toss.landings[i];
      // This card's center in the hand.
      const x =
        seat.left + HAND_PAD_PX + from.w / 2 + i * (from.w - from.overlap);
      const y = seat.top + HAND_PAD_PX + from.h / 2;
      const dx = x - (to.x + slot.x);
      const dy = y - (to.y + slot.y);
      return [
        el.animate(
          [
            {
              transform: `translate(${dx}px, ${dy}px) rotate(0deg)`,
              easing: FLING,
            },
            {
              transform: `translate(0, 0) rotate(${slot.rotate}deg)`,
              opacity: 1,
              offset: LANDS,
              easing: "ease-in",
            },
            {
              transform: `translate(0, 0) rotate(${slot.rotate}deg)`,
              opacity: 0,
            },
          ],
          {
            duration: TOSS_MS,
            delay: i * toss.lagMs,
            fill: "both",
          },
        ),
      ];
    });
    const last = anims.at(-1);
    if (last) last.onfinish = onDone;
    // Its sound plays with the fold itself (useHandEvents).
    return () => {
      for (const a of anims) a.cancel();
    };
    // Once per toss.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toss]);

  const card = CARD_PX[toss.size];
  return Array.from({ length: toss.cards }, (_, i) => {
    const slot = toss.landings[i];
    return (
      <div
        key={i}
        ref={(el) => {
          refs.current[i] = el;
        }}
        className="pointer-events-none fixed z-40"
        style={{
          left: (muck?.x ?? 0) + slot.x - card.w / 2,
          top: (muck?.y ?? 0) + slot.y - card.h / 2,
          visibility: muck ? undefined : "hidden",
        }}
      >
        <PlayingCard card={null} size={toss.size} dealDelayMs={null} />
      </div>
    );
  });
}
