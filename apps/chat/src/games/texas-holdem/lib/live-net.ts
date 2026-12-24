import { STARTING_STACK } from "@tim/casino";

/** A player's up/down as the hand plays out: down by what they've put in, up by what's landed back with them. `net` is the server's, which takes in the hand's result as it ends. */
export function liveNet({
  net,
  settled,
  stack,
  shownStack,
}: {
  net: number;
  settled: boolean;
  /** Their chips now, winnings included once settled. */
  stack: number;
  /** As shown: without winnings or returned chips that haven't landed yet. */
  shownStack: number;
}) {
  const before = settled ? net - (stack - STARTING_STACK) : net;
  return before + shownStack - STARTING_STACK;
}
