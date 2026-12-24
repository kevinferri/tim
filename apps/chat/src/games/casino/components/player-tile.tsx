"use client";

import { useContext, type ReactNode } from "react";
import type { SeatOccupant } from "@tim/casino";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";
import { useCountdown } from "../use-countdown";
import { LabelSideContext } from "./label-side";
import { BubbleSideContext } from "./action-bubble";
import { UpDown } from "./up-down";

type AvatarProps = {
  occupant: SeatOccupant;
  isYou?: boolean;
  /** All-time up/down, in the pill under the avatar. */
  net?: number;
  /** Keep showing the previous up/down (a round in play); released, it rolls to `net`. */
  holdNet?: boolean;
  /** Their turn: a pulsing purple glow replaces the white ring. */
  active?: boolean;
  /** Runs down as a ring around the avatar: a performance.now() deadline and its full length in ms. */
  timer?: { deadline: number; duration: number } | null;
  /** Hung below the avatar, above the up/down: the chips they're playing with. */
  stack?: ReactNode;
  /** Pinned under the avatar, e.g. the round's net. */
  result?: ReactNode;
  /** Sitting this round out or leaving; explained in a tooltip. */
  dimmedReason?: string | null;
  /** Still in the round but someone else is playing: dimmed less than sitting out. */
  waiting?: boolean;
  /** A brief speech bubble rising from the avatar, e.g. what they just did. Keyed by the caller so each one pops in. */
  bubble?: ReactNode;
  /** Just sat down: the avatar snaps into the seat. */
  joining?: boolean;
  /** Won: the avatar glows yellow. */
  won?: boolean;
};

/** A thin outline so avatars stand off the rail; whoever's turn it is gets the pulsing purple glow. */
export const avatarRing = (active?: boolean, won?: boolean) =>
  active
    ? "animate-turn-pulse ring-[1.5px] ring-purple-600 shadow-[0_0_4px_#9333ea,0_0_10px_#9333ea]"
    : won
      ? "ring-2 ring-amber-300 shadow-[0_0_6px_#fcd34d,0_0_16px_#f59e0b] transition-shadow duration-500"
      : "ring-[1.5px] ring-white/30 transition-shadow duration-500";

/** The time left to act, as a ring just outside the avatar that empties clockwise. */
function TimerRing({
  deadline,
  duration,
}: {
  deadline: number;
  duration: number;
}) {
  const msLeft = useCountdown(deadline);
  const left = msLeft === null ? 1 : Math.min(1, msLeft / duration);
  const ring = { cx: 50, cy: 50, r: 47, fill: "none", strokeWidth: 4 };
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      className="pointer-events-none absolute -inset-[7px] -rotate-90"
    >
      <circle {...ring} className="stroke-black/50" />
      <circle
        {...ring}
        pathLength={100}
        strokeDasharray="100"
        strokeDashoffset={-(1 - left) * 100}
        className="stroke-white/90 transition-[stroke-dashoffset] duration-100 ease-linear"
      />
    </svg>
  );
}

/** A seated player's avatar on the rail (name on hover). */
export function PlayerAvatar({
  occupant,
  isYou,
  net,
  holdNet,
  active,
  timer,
  stack,
  result,
  dimmedReason,
  waiting,
  bubble,
  joining,
  won,
}: AvatarProps) {
  const name = isYou ? "You" : occupant.displayName;
  const { side, top } = useContext(LabelSideContext);

  return (
    <div className="relative">
      {/* Rising from the avatar, over their own cards; outside the dimmed avatar, so it stays bright
          after they've acted and someone else is up. */}
      {bubble && (
        <div
          className={cn(
            "pointer-events-none absolute left-1/2 z-30 -translate-x-1/2",
            top
              ? "top-full mt-3 max-md:bottom-full max-md:top-auto"
              : "bottom-full mb-1.5",
          )}
        >
          <BubbleSideContext.Provider value={top ? "below-wide" : "above"}>
            {bubble}
          </BubbleSideContext.Provider>
        </div>
      )}
      <div
        className={cn(
          "transition-opacity",
          dimmedReason ? "opacity-50" : waiting && "opacity-70",
          joining && "animate-seat-snap motion-reduce:animate-none",
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              aria-label={dimmedReason ? `${name}, ${dimmedReason}` : name}
              className={cn(
                "relative flex rounded-full",
                avatarRing(active, won),
              )}
            >
              <OccupantAvatar occupant={occupant} size="2xl" />
              {timer && <TimerRing {...timer} />}
              {/* Straddling the bottom edge, mostly inside the circle; your round result takes its place while it shows.
                Purple-600 to match the turn pulse it sits next to. */}
              {isYou && !result && (
                <span className="absolute inset-x-0 -bottom-[5px] flex justify-center">
                  <span className="rounded-full bg-purple-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide text-slate-100 shadow">
                    You
                  </span>
                </span>
              )}
              {/* Pinned to the avatar's bottom edge without taking space, so the seat doesn't move when it appears. */}
              {result && (
                <span className="absolute inset-x-0 -bottom-1 flex justify-center">
                  <span className="whitespace-nowrap rounded-full bg-black/85 px-2 py-0.5 shadow ring-1 ring-white/15 animate-in fade-in zoom-in-75 duration-300">
                    {result}
                  </span>
                </span>
              )}
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {occupant.displayName}
            {dimmedReason && (
              <span className="text-muted-foreground"> · {dimmedReason}</span>
            )}
          </TooltipContent>
        </Tooltip>
      </div>
      {/* Hung off the avatar, out of the flow: the seat centers only the avatar on the armrest, and the
          number's width changing as it rolls never moves anything. */}
      <div
        className={cn(
          "absolute flex flex-col gap-2 whitespace-nowrap",
          // The viewer's stay beside their avatar on phones too.
          side === "left" && !top
            ? "right-full top-1/2 mr-2 -translate-y-1/2 items-end md:mr-3.5"
            : "left-1/2 top-full mt-3.5 -translate-x-1/2 items-center",
          // Along the top rail, above the avatar: below is the felt, with their cards.
          top && "md:bottom-full md:top-auto md:mb-2 md:mt-0",
        )}
      >
        {stack}
        {net !== undefined && (
          <UpDown
            net={net}
            // Held through the round, then rolls to the new total as the result pill pops in (or when betting reopens).
            hold={!!holdNet && !result}
            onFelt
            className="text-sm font-medium leading-none"
          />
        )}
      </div>
    </div>
  );
}

/** A seated player's spot on the felt: bet and cards. */
export function PlayerSpot({
  dimmed,
  waiting,
  children,
}: {
  dimmed?: boolean;
  /** See PlayerAvatar's `waiting`. */
  waiting?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex w-full flex-col items-center gap-2 transition-opacity",
        dimmed ? "opacity-50" : waiting && "opacity-70",
      )}
    >
      {children}
    </div>
  );
}

export function OccupantAvatar({
  occupant,
  size,
  typing,
}: {
  occupant: SeatOccupant;
  size: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  typing?: boolean;
}) {
  return (
    <UserAvatar
      id={occupant.userId}
      name={occupant.name}
      displayName={occupant.displayName}
      imageUrl={occupant.imageUrl}
      createdAt={new Date(occupant.createdAt)}
      status={null}
      lastStatusUpdate={null}
      showStatus={false}
      disableSheet
      size={size}
      variant={typing ? "typing" : "default"}
    />
  );
}
