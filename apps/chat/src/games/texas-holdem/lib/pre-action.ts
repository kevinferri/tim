import type { HoldemAction, HoldemLegalActions } from "@tim/casino";

/** A move picked before your turn. `call` holds the call it was picked at (0: a check), so it lapses if the bet changes. */
export type PreAction =
  { kind: "call"; amount: number } | { kind: "any" } | { kind: "checkFold" };

/** Chips your call would add now; your whole stack when it's short. */
export const callNow = (currentBet: number, streetBet: number, stack: number) =>
  Math.min(Math.max(0, currentBet - streetBet), stack);

/** Whether a pre-action still holds: a set call or check only at the same price, Call any never into an all-in. */
export function stillHolds(pre: PreAction, call: number, stack: number) {
  if (pre.kind === "call") return call === pre.amount;
  if (pre.kind === "any") return call < stack;
  return true;
}

/** What a pre-action does on your turn; null when it no longer fits, so you act yourself. */
export function preActionMove(
  pre: PreAction,
  legal: HoldemLegalActions,
  stack: number,
): HoldemAction | null {
  if (pre.kind === "checkFold")
    return legal.check ? { type: "check" } : { type: "fold" };
  if (legal.check) return { type: "check" };
  if (legal.call === null) return null;
  if (pre.kind === "call")
    return legal.call === pre.amount ? { type: "call" } : null;
  return legal.call < stack ? { type: "call" } : null;
}
