"use client";

import type { ComponentType } from "react";
import type { TableRef } from "@tim/casino";
import { EventCard } from "@/games/game-room";
import { casinoTablePath } from "../table-link";

/** Someone sat down: which table, and a way to join them. */
export function TableInvite({
  table,
  copy,
  Icon,
}: {
  table: TableRef;
  copy: string;
  Icon: ComponentType<{ className?: string }>;
}) {
  return (
    <EventCard
      title="Entered the casino"
      copy={copy}
      action="Join me"
      href={casinoTablePath(table)}
      newTab
      art={
        // Fills the card's height: square beside the usual text.
        <div className="flex min-h-20 w-20 shrink-0 items-center justify-center rounded-md bg-emerald-600/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400">
          <Icon className="size-10 transition-transform duration-300 group-hover:-rotate-6 motion-reduce:transition-none" />
        </div>
      }
    />
  );
}
