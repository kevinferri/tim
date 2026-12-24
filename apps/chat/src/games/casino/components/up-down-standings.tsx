"use client";

import { BarChartIcon } from "@radix-ui/react-icons";
import { useSelf } from "@/components/auth/self-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/spinner";
import { getInitials } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";
import type { UpDownRow } from "../server/standings";
import { chipText } from "./chips";
import { EmptyState } from "./empty-state";
import { UpDown } from "./up-down";

const playedLabel = ({ handsPlayed: n, wagered }: UpDownRow) =>
  `${n.toLocaleString()} ${n === 1 ? "hand" : "hands"} · ${chipText(wagered)} wagered`;

/** One game's all-time up/down leaderboard, best first. */
export function UpDownStandings({
  rows,
  isLoading,
}: {
  rows: UpDownRow[];
  isLoading: boolean;
}) {
  const self = useSelf();

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<BarChartIcon />}
        title="No standings yet"
        description="Play a hand to get on the board."
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <span>All time</span>
        <span>Up/Down</span>
      </div>
      {rows.map((row, index) => (
        <StandingRow
          key={row.user.id}
          row={row}
          rank={index + 1}
          mine={row.user.id === self.id}
        />
      ))}
    </div>
  );
}

function StandingRow({
  row,
  rank,
  mine,
}: {
  row: UpDownRow;
  rank: number;
  mine: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm",
        mine && "border-foreground/20 bg-accent/50",
      )}
    >
      <span className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground">
        {rank}
      </span>
      <Avatar className="size-6">
        <AvatarImage src={row.user.imageUrl ?? undefined} alt="" />
        <AvatarFallback className="text-[10px]">
          {getInitials(row.user.displayName)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">
          {row.user.displayName}
          {mine && (
            <span className="font-normal text-muted-foreground"> (you)</span>
          )}
        </div>
        <div className="text-xs text-muted-foreground tabular-nums">
          {playedLabel(row)}
        </div>
      </div>
      <UpDown net={row.net} className="shrink-0 font-medium" />
    </div>
  );
}
