"use client";

import { usePathname } from "next/navigation";
import type { LetterScore, WordsmithFinishedEvent } from "@tim/game-events";
import { EventCard } from "@/games/game-room";
import { cn } from "@/lib/utils";
import { formatGameDate, getGameDate } from "../lib/day";
import { openWordsmith } from "./view-store";

// Not the tiles' colors: their dark-mode gray is the card's hover fill, so misses would vanish.
const SQUARE_CLASSES: Record<LetterScore, string> = {
  hit: "bg-success",
  near: "bg-warning",
  miss: "bg-muted-foreground/40",
};

/** A finished game's message: how it went, as colors only, since readers may still be playing. */
export function ResultCard({ event }: { event: WordsmithFinishedEvent }) {
  const pathname = usePathname();
  const { circleId, gameDate, solved, scores } = event;
  // Wordsmith only shows today's results.
  const isToday = gameDate === getGameDate();
  const circlePath = `/circles/${encodeURIComponent(circleId)}`;

  return (
    <EventCard
      title={
        solved
          ? `Solved Wordsmith in ${scores.length} ${scores.length === 1 ? "guess" : "guesses"}`
          : "Didn’t solve Wordsmith"
      }
      copy={formatGameDate(gameDate)}
      action={isToday ? "See results" : "Open Wordsmith"}
      href={circlePath}
      onClick={(e) => {
        // Opening a new tab or window: leave this one alone.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        openWordsmith(isToday ? "results" : "play", circleId);
        // Already in this circle: stay on the current topic.
        if (pathname.startsWith(`${circlePath}/`)) e.preventDefault();
      }}
      art={
        <div
          aria-hidden
          className="flex w-20 shrink-0 flex-col items-center justify-center gap-0.5"
        >
          {scores.map((row, i) => (
            <div key={i} className="flex gap-0.5">
              {row.map((score, j) => (
                <span
                  key={j}
                  className={cn("size-3 rounded-[2px]", SQUARE_CLASSES[score])}
                />
              ))}
            </div>
          ))}
        </div>
      }
    />
  );
}
