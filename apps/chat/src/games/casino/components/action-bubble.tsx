"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/** How long a bubble shows by default (its animation stretches to match). */
export const BUBBLE_MS = 1500;
/** A new player's bubble; their avatar snaps into the seat while it shows. */
export const JOINED = "Joined";

type Bubble = { text: string; id: number; ms: number };
type Seats = ({ occupant: { userId: string } } | null)[];

/** Seats a new player sat down in between two updates. */
export function joinsBetween(prev: Seats, next: Seats) {
  return next.flatMap((seat, i) =>
    seat && prev[i]?.occupant.userId !== seat.occupant.userId ? [i] : [],
  );
}

/** Each seat's latest bubble, shown briefly. */
export function useSeatBubbles() {
  const next = useRef(0);
  const [bubbles, setBubbles] = useState<Map<number, Bubble>>(new Map());
  // Cleared only on unmount: the very next update mustn't cancel a removal.
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const show = useCallback((seat: number, text: string, ms = BUBBLE_MS) => {
    const bubble = { text, id: ++next.current, ms };
    setBubbles((b) => new Map(b).set(seat, bubble));
    const timer = setTimeout(
      () =>
        setBubbles((b) => {
          if (b.get(seat)?.id !== bubble.id) return b;
          const rest = new Map(b);
          rest.delete(seat);
          return rest;
        }),
      ms,
    );
    timers.current.push(timer);
  }, []);
  return { bubbles, show };
}

/** Where a seat's bubble sits: above its avatar, or below it on wide screens (top seats; phones keep it above). */
export const BubbleSideContext = createContext<"above" | "below-wide">("above");

/** A bubble's body with its tail pointing at the avatar, whichever side of it the bubble is on. */
export function BubbleFrame({
  tail,
  className,
  style,
  children,
}: {
  /** The tail's color, as a border color for each direction. */
  tail: { down: string; up: string };
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const below = useContext(BubbleSideContext) === "below-wide";
  return (
    <div
      className={cn(
        "flex flex-col items-center motion-reduce:animate-none",
        below && "md:[--rise:-1]",
        className,
      )}
      style={style}
    >
      {below && (
        <span
          aria-hidden
          className={cn(
            "-mb-px size-0 border-x-[6px] border-b-[7px] border-x-transparent max-md:hidden",
            tail.up,
          )}
        />
      )}
      {children}
      <span
        aria-hidden
        className={cn(
          "-mt-px size-0 border-x-[6px] border-t-[7px] border-x-transparent",
          below && "md:hidden",
          tail.down,
        )}
      />
    </div>
  );
}

/** A small speech bubble in the table's printed lettering, its tail pointing at the avatar. */
export function ActionBubble({ text, ms }: { text: string; ms: number }) {
  return (
    <BubbleFrame
      tail={{ down: "border-t-black/85", up: "border-b-black/85" }}
      className="animate-action-bubble"
      style={{ animationDuration: `${ms}ms` }}
    >
      <span className="flex whitespace-nowrap rounded-full bg-black/85 px-3.5 py-2 text-[13px] font-semibold uppercase tracking-[0.18em] text-white/90 shadow-lg ring-1 ring-white/15 [text-shadow:0_0_6px_rgba(255,255,255,0.2)]">
        {/* Trimmed to the capitals' height and without the spacing after the last letter, so the padding
            is the same on all four sides and the word sits dead center. */}
        <span className="-mr-[0.18em] leading-none [text-box:trim-both_cap_alphabetic]">
          {text}
        </span>
      </span>
    </BubbleFrame>
  );
}
