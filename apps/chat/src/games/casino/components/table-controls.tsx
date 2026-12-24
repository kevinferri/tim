"use client";

import { useEffect, type ReactNode } from "react";
import { SpeakerLoudIcon, SpeakerOffIcon } from "@radix-ui/react-icons";
import { useMessageSound } from "@/components/dashboard/use-message-sound";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/components/ui/user-avatar";
import { PRESS } from "@/lib/press";
import { cn } from "@/lib/utils";
import { UpDown } from "./up-down";

export type TableCircle = {
  circleId: string;
  circleName: string;
  circleImageUrl: string | null;
};

/** TableLayout's way back to the circle, and its name on the felt. */
export function circleShell({
  circleId,
  circleName,
  circleImageUrl,
}: TableCircle) {
  return {
    backHref: `/circles/${circleId}`,
    backLabel: circleName,
    logoName: circleName,
    // Same look as the circle in the circles rail.
    backAvatar: (
      <Avatar className="size-5">
        <AvatarImage src={circleImageUrl ?? undefined} alt="" />
        <AvatarFallback className="text-[9px]">
          {getInitials(circleName)}
        </AvatarFallback>
      </Avatar>
    ),
  };
}

/** In the header while you're seated: your up/down and the way out. */
export function YourSeat({
  net,
  hold,
  leaving,
  stand,
}: {
  net: number;
  /** See UpDown: rolls in step with your avatar's. */
  hold: boolean;
  leaving: boolean;
  stand: () => void;
}) {
  return (
    <>
      <UpDown
        net={net}
        hold={hold}
        // A fixed width, so the header doesn't shift as it rolls. Phones have it by your avatar only.
        className="min-w-[4.75rem] justify-end max-sm:hidden whitespace-nowrap text-sm font-medium"
      />
      {!leaving && (
        <Button variant="ghost" size="sm" className="text-sm" onClick={stand}>
          Leave
        </Button>
      )}
    </>
  );
}

/** Mutes or unmutes the table, through the app's own sound setting (shared with chat sounds). */
export function SoundToggle() {
  const on = useMessageSound((s) => s.isMessageSoundEnabled);
  const toggle = useMessageSound((s) => s.toggleMessageSound);
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-8"
      onClick={toggle}
      aria-label={on ? "Mute sounds" : "Unmute sounds"}
      aria-pressed={!on}
      title={on ? "Mute sounds" : "Unmute sounds"}
    >
      {on ? <SpeakerLoudIcon /> : <SpeakerOffIcon />}
    </Button>
  );
}

/** Modified keys, typing in a field, and Enter on a focused control (which it activates) aren't table commands. */
export function ignoreKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return true;
  const target = e.target as HTMLElement | null;
  const tag = target?.tagName ?? "";
  // A slider only uses the arrow keys, so commands still work after dragging one.
  if (tag === "INPUT" && (target as HTMLInputElement).type === "range")
    return e.key === "Enter";
  if (
    target?.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(tag)
  )
    return true;
  return e.key === "Enter" && (tag === "BUTTON" || tag === "A");
}

// The status is one wide-tracked line, so a long name is cut short to keep "'s turn" on the felt.
const STATUS_NAME_MAX = 12;
// By code points, so an emoji at the cut isn't split in half.
export const truncateName = (name: string) => {
  const chars = Array.from(name);
  return chars.length > STATUS_NAME_MAX
    ? `${chars
        .slice(0, STATUS_NAME_MAX - 1)
        .join("")
        .trimEnd()}…`
    : name;
};

/** Join table, printed like the other commands; Enter joins too. */
export function JoinKey({ full, join }: { full: boolean; join: () => void }) {
  useEffect(() => {
    if (full) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || ignoreKey(e)) return;
      e.preventDefault();
      join();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [full, join]);
  return (
    <PrintedKey
      keyLabel="↵"
      label={full ? "Table is full" : "Join table"}
      on={!full}
      onClick={join}
    />
  );
}

/** A command printed on the felt with its key: dim until it's usable, then lit. Tappable when lit. */
export function PrintedKey({
  keyLabel,
  label,
  on,
  onClick,
}: {
  keyLabel: string;
  label: ReactNode;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!on}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold uppercase tracking-[0.18em] transition-[color,text-shadow] duration-300",
        PRESS,
        on
          ? "text-white/85 [text-shadow:0_0_6px_rgba(255,255,255,0.2)] hover:text-white"
          : "cursor-default text-white/20",
      )}
    >
      <kbd
        className={cn(
          "flex h-6 min-w-6 items-center justify-center rounded-[3px] border border-current px-1 font-sans text-[13px] font-bold tracking-normal transition-shadow duration-300",
          on && "shadow-[0_0_6px_rgba(255,255,255,0.12)]",
        )}
      >
        {keyLabel}
      </kbd>
      {label}
    </button>
  );
}
