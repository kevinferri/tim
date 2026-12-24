import { describe, expect, it } from "vitest";
import type { HoldemLegalActions } from "@tim/casino";
import { callNow, preActionMove, stillHolds } from "./pre-action";

const legal = (call: number | null): HoldemLegalActions => ({
  fold: true,
  check: call === null,
  call,
  bet: null,
  raise: null,
});

describe("callNow", () => {
  it("is what's owed, capped by the stack", () => {
    expect(callNow(12, 3, 300)).toBe(9);
    expect(callNow(400, 0, 300)).toBe(300);
    expect(callNow(3, 3, 300)).toBe(0);
  });
});

describe("stillHolds", () => {
  it("keeps a check or call only at the price it was set at", () => {
    expect(stillHolds({ kind: "call", amount: 0 }, 0, 300)).toBe(true);
    expect(stillHolds({ kind: "call", amount: 0 }, 12, 300)).toBe(false);
    expect(stillHolds({ kind: "call", amount: 12 }, 40, 300)).toBe(false);
  });

  it("drops Call any once calling would put you all in", () => {
    expect(stillHolds({ kind: "any" }, 40, 300)).toBe(true);
    expect(stillHolds({ kind: "any" }, 300, 300)).toBe(false);
  });

  it("always keeps Check/fold", () => {
    expect(stillHolds({ kind: "checkFold" }, 300, 300)).toBe(true);
  });
});

describe("preActionMove", () => {
  it("checks when it's free, whatever was set", () => {
    for (const pre of [
      { kind: "call", amount: 0 },
      { kind: "any" },
      { kind: "checkFold" },
    ] as const)
      expect(preActionMove(pre, legal(null), 300)).toEqual({ type: "check" });
  });

  it("folds Check/fold to a bet", () => {
    expect(preActionMove({ kind: "checkFold" }, legal(12), 300)).toEqual({
      type: "fold",
    });
  });

  it("calls a set call only at its price", () => {
    expect(preActionMove({ kind: "call", amount: 12 }, legal(12), 300)).toEqual(
      { type: "call" },
    );
    expect(preActionMove({ kind: "call", amount: 12 }, legal(40), 300)).toBe(
      null,
    );
    expect(preActionMove({ kind: "call", amount: 0 }, legal(12), 300)).toBe(
      null,
    );
  });

  it("calls any amount short of all-in", () => {
    expect(preActionMove({ kind: "any" }, legal(120), 300)).toEqual({
      type: "call",
    });
    expect(preActionMove({ kind: "any" }, legal(300), 300)).toBe(null);
  });
});
