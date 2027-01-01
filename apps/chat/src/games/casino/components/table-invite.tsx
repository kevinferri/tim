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
      Icon={Icon}
    />
  );
}
