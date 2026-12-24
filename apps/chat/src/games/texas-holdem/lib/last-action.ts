import type { HoldemTableView } from "@tim/casino";

export type LastAction = { seat: number; text: string; chips: boolean };

/** What the player to act did between two updates (a timeout reads as its check or fold); null if they haven't acted. */
export function lastAction(
  prev: HoldemTableView,
  next: HoldemTableView,
): LastAction | null {
  const seat = prev.turn;
  if (!prev.hand || !next.hand || seat === null) return null;
  // The button moves every hand, so a different one means updates were missed.
  if (prev.hand.button !== next.hand.button) return null;
  const before = prev.hand.players.find((p) => p.seat === seat);
  const after = next.hand.players.find((p) => p.seat === seat);
  if (!before || !after) return null;
  if (after.folded) return { seat, text: "Fold", chips: false };

  // From the stack, as the street's bets are collected in the same update that ends it.
  const added = before.stack - after.stack;
  if (added > 0) {
    const to = before.streetBet + added;
    const text = after.allIn
      ? "All-in"
      : prev.hand.currentBet === 0
        ? `Bet ${to}`
        : to > prev.hand.currentBet
          ? `Raise to ${to}`
          : "Call";
    return { seat, text, chips: true };
  }
  // Someone else leaving can end the hand while this player is still deciding.
  const moved = next.hand.phase !== "settled" && next.turn !== seat;
  return moved ? { seat, text: "Check", chips: false } : null;
}
