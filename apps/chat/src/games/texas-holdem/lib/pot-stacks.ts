import { CHIP_COLORS, breakdown } from "@/games/casino";

/** The pot's stack stands taller than a bet's: most chips drawn. */
export const POT_SHOWN = 13;

const sum = (chips: number[]) => chips.reduce((n, c) => n + c, 0);

/** The chips that went into the pot, or as near as there's a record of: a load or reconnect missed how they came in. */
export function potChips(kept: number[], pot: number) {
  const known = sum(kept);
  if (known === pot) return kept;
  return known < pot ? [...kept, ...breakdown(pot - known)] : breakdown(pot);
}

const group = (chips: number[], most: number) => {
  const stacks: number[][] = [];
  for (const chip of [...chips].sort((a, b) => b - a)) {
    const last = stacks[stacks.length - 1];
    if (last && (last[0] === chip || stacks.length === most)) last.push(chip);
    else stacks.push([chip]);
  }
  return stacks;
};

/** Sorted by color, as a dealer stacks them: one stack per value, biggest first, the smallest values sharing the last of `most` stacks (biggest on top). A stack past POT_SHOWN swaps its smallest chips for bigger ones, the only time the pot loses chips. */
export function potStacks(chips: number[], most: number) {
  let pile = chips;
  for (;;) {
    const stacks = group(pile, most);
    const over = stacks.find((s) => s.length > POT_SHOWN);
    const small = over && Math.min(...over);
    const up = small && CHIP_COLORS.find((c) => c.value > small)?.value;
    const count = small ? pile.filter((c) => c === small).length : 0;
    if (!small || !up || count < up / small)
      return stacks.map((s) => s.reverse());
    let swap = up / small;
    pile = [...pile.filter((c) => c !== small || swap-- <= 0), up];
  }
}
