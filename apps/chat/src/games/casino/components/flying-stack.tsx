"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { playTableSound } from "../sounds";
import { ChipStack, breakdown } from "./chips";

const EASING = "cubic-bezier(0.2, 0.7, 0.3, 1)";
const CHIP_PX = 36;

export type Flight = {
  id: string;
  amount: number;
  /** Selectors, looked up when it starts. */
  from: string;
  to: string;
  ms: number;
  /** Fades out as it lands (e.g. into the rack or a player); otherwise it stays where it lands. */
  vanish: boolean;
  /** Solid to the end, then done: the stack it lands on takes its place without a blink. */
  settle?: boolean;
  /** Your chips, which sound louder than other players'. */
  mine: boolean;
  /** Lands beside (or leaves from beside) the bet rather than on it: where the dealer sets a payout down. */
  toBeside?: boolean;
  fromBeside?: boolean;
  /** Leaves from, or lands on, this many px above the stack's base: the top of the chips under it. */
  fromRise?: number;
  toRise?: number;
  /** No sound, for a stack moving alongside another that already makes it. */
  silent?: boolean;
  /** The actual chips, bottom to top, to look as they did where they left; otherwise the fewest. */
  chips?: number[];
  /** Most chips drawn, as where they left. */
  max?: number;
};

// Gap between a bet and the payout set beside it.
const BESIDE_GAP_PX = 4;

/** The center of `sel`, or with `beside`, of a stack set next to it on the outer side (clearing a split's other bet). */
function centerOf(sel: string, beside = false) {
  const el = document.querySelector(sel);
  const r = el?.getBoundingClientRect();
  if (!r) return null;
  const y = r.top + r.height / 2;
  const x = r.left + r.width / 2;
  if (!beside) return { x, y };
  const spot = el!.closest("[data-bet-seat]")?.getBoundingClientRect();
  const left = !!spot && x < spot.left + spot.width / 2 - 1;
  const reach = r.width / 2 + BESIDE_GAP_PX + CHIP_PX / 2;
  return { x: left ? x - reach : x + reach, y };
}

/** A copy of a chip stack flying between two elements on the table, found by selector when it starts. */
function FlyingStack({
  flight,
  onDone,
}: {
  flight: Flight;
  onDone: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const lift = (p: { x: number; y: number } | null, rise = 0) =>
      p && { x: p.x, y: p.y - rise };
    const from = lift(
      centerOf(flight.from, flight.fromBeside),
      flight.fromRise,
    );
    const to = lift(centerOf(flight.to, flight.toBeside), flight.toRise);
    const done = flight.vanish || flight.settle;
    if (!from || !to) {
      if (done) onDone(flight.id);
      return;
    }
    setAt(to);
    const el = ref.current;
    if (!el) return;
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    const anim = el.animate(
      flight.vanish && !flight.settle
        ? // Solid the whole way, like real chips; they only fade as they drop into the rack or the seat.
          [
            { transform: `translate(${dx}px, ${dy}px)`, opacity: 1 },
            { transform: "none", opacity: 1, offset: 0.9 },
            { transform: "scale(0.92)", opacity: 0 },
          ]
        : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
      { duration: flight.ms, easing: EASING, fill: "forwards" },
    );
    if (done) anim.onfinish = () => onDone(flight.id);
    // The dealer's grab as they lift off, then the clatter as they land; timeouts, so dev's double
    // mount cancels the extra ones.
    const volume = flight.mine ? 0.55 : 0.22;
    const sound = (play: () => void, ms = 0) =>
      flight.silent ? undefined : setTimeout(play, ms);
    const grab = sound(() => playTableSound("chipsHandle", { volume }));
    const land = sound(
      () =>
        playTableSound(flight.vanish ? "chipsCollide" : "chipsStack", {
          volume,
        }),
      flight.ms * 0.85,
    );
    return () => {
      clearTimeout(grab);
      clearTimeout(land);
      anim.cancel();
    };
    // Once per flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight]);

  return (
    <div
      ref={ref}
      className="pointer-events-none fixed z-50"
      style={{
        left: (at?.x ?? 0) - CHIP_PX / 2,
        top: (at?.y ?? 0) - CHIP_PX / 2,
        visibility: at ? undefined : "hidden",
      }}
    >
      <ChipStack
        amount={flight.amount}
        chips={flight.chips ?? breakdown(flight.amount)}
        max={flight.max}
        still
      />
    </div>
  );
}

export const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Every stack in the air, drawn over the page. */
export function FlyingStacks({
  flights,
  onDone,
}: {
  flights: Flight[];
  onDone: (id: string) => void;
}) {
  if (flights.length === 0 || typeof document === "undefined") return null;
  return createPortal(
    flights.map((f) => <FlyingStack key={f.id} flight={f} onDone={onDone} />),
    document.body,
  );
}
