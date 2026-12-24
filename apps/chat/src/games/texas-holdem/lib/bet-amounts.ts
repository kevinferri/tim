import type { HoldemAmountRange, HoldemHandView } from "@tim/casino";

/** Everything bet this hand, the bets still in front of the seats included. */
export const potTotal = (hand: HoldemHandView) =>
  hand.pot + hand.players.reduce((sum, p) => sum + p.streetBet, 0);

export const clampAmount = (amount: number, { min, max }: HoldemAmountRange) =>
  Math.max(min, Math.min(max, amount));

export type BetPreset = { label: string; amount: number; legal: boolean };

const POT_PRESETS: [string, number][] = [
  ["½ pot", 0.5],
  ["Pot", 1],
];

/** Quick amounts, as "to" totals. A pot-sized raise calls first, then raises by the pot that makes. */
export function betPresets(
  hand: HoldemHandView,
  toCall: number,
  range: HoldemAmountRange,
): BetPreset[] {
  const pot = potTotal(hand) + toCall;
  return [
    { label: "Min", amount: range.min, legal: true },
    ...POT_PRESETS.map(([label, share]) => {
      const amount = hand.currentBet + Math.round(pot * share);
      return {
        label,
        amount,
        legal: amount >= range.min && amount <= range.max,
      };
    }),
    { label: "All-in", amount: range.max, legal: true },
  ];
}
