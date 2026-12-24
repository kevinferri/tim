import type { HoldemTableView } from "@tim/casino";

export type ChipMove = {
  seat: number;
  amount: number;
  /** From a stack to in front of its player, from there to the pot, or an uncalled bet back to its stack. */
  kind: "bet" | "collect" | "return";
  /** A bet's chips already in front of its player. */
  onto?: number;
};

/** How the chips moved from one update to the next. Winnings are left out. */
export function chipMoves(
  prev: HoldemTableView,
  next: HoldemTableView,
): ChipMove[] {
  if (!next.hand) return [];
  // The button moves every hand.
  const before =
    prev.hand?.button === next.hand.button ? prev.hand.players : null;
  return next.hand.players.flatMap((p): ChipMove[] => {
    const { seat } = p;
    const was = before?.find((b) => b.seat === seat);
    const inFront = was?.streetBet ?? 0;
    const added = was
      ? was.stack - (was.won ?? 0) - (p.stack - (p.won ?? 0))
      : p.streetBet;
    // A street's bets are collected in the same update as the call or fold that ends it.
    const collected = inFront + added - p.streetBet;
    const moves: ChipMove[] = [
      { seat, kind: "bet", amount: added, onto: inFront },
      { seat, kind: "return", amount: -added },
      { seat, kind: "collect", amount: collected },
    ];
    return moves.filter((m) => m.amount > 0);
  });
}
