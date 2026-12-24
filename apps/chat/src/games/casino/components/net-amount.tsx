import { cn } from "@/lib/utils";

/** A seat's win or loss on its avatar (never a push). Your win is gold; others' are green. */
export function NetAmount({ net, mine }: { net: number; mine: boolean }) {
  return (
    <span
      className={cn(
        "text-sm font-semibold tabular-nums",
        net < 0
          ? "text-rose-300"
          : mine
            ? "text-amber-300"
            : "text-emerald-300",
      )}
    >
      {net > 0 ? `+${net}` : `−${-net}`}
    </span>
  );
}
