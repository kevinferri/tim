import { describe, expect, it } from "vitest";
import { liveNet } from "./live-net";

describe("liveNet", () => {
  it("goes down by every chip put in", () => {
    expect(
      liveNet({ net: 40, settled: false, stack: 291, shownStack: 291 }),
    ).toBe(31);
  });

  it("goes up only as winnings land, ending at the server's total", () => {
    // Put in 9, won 18: the server's net already has the +9.
    const settled = { net: 49, settled: true, stack: 309 };
    expect(liveNet({ ...settled, shownStack: 291 })).toBe(31);
    expect(liveNet({ ...settled, shownStack: 309 })).toBe(49);
  });

  it("ends down by what was lost", () => {
    expect(
      liveNet({ net: 31, settled: true, stack: 291, shownStack: 291 }),
    ).toBe(31);
  });
});
