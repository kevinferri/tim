import { describe, expect, it } from "vitest";
import { POT_SHOWN, potChips, potStacks } from "./pot-stacks";

const count = (stacks: number[][]) => stacks.flat().length;

describe("potChips", () => {
  it("keeps the chips that went in", () => {
    expect(potChips([1, 1, 1, 1, 1, 1], 6)).toEqual([1, 1, 1, 1, 1, 1]);
  });
  it("fills in what it has no record of", () => {
    expect(potChips([1, 1, 1], 9)).toEqual([1, 1, 1, 5, 1]);
  });
  it("starts over when the record runs past the pot", () => {
    expect(potChips([25], 6)).toEqual([5, 1]);
  });
});

describe("potStacks", () => {
  it("stacks by value, biggest first, smallest on top of a shared last stack", () => {
    expect(potStacks([1, 5, 25, 100, 1], 3)).toEqual([[100], [25], [1, 1, 5]]);
  });
  it("never gets fewer chips as bets are added below the cap", () => {
    // Two 3s, then two 5s, then two 15s: the fewest chips would go 2, 4, 6 chips... and shrink.
    const bets = [3, 3, 5, 5, 15, 15];
    const chips: number[] = [];
    let last = 0;
    for (const bet of bets) {
      chips.push(...(bet === 3 ? [1, 1, 1] : bet === 5 ? [5] : [5, 5, 5]));
      const n = count(potStacks(chips, 3));
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
  });
  it("swaps a stack's smallest chips for bigger ones past the cap", () => {
    const stacks = potStacks(Array(POT_SHOWN + 2).fill(1), 3);
    expect(stacks.every((s) => s.length <= POT_SHOWN)).toBe(true);
    expect(stacks.flat().reduce((n, c) => n + c, 0)).toBe(POT_SHOWN + 2);
  });
  it("keeps the total when it can't swap", () => {
    const stacks = potStacks(Array(POT_SHOWN + 3).fill(100), 3);
    expect(count(stacks)).toBe(POT_SHOWN + 3);
  });
});
