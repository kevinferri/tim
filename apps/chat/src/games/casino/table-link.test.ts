import { describe, expect, it } from "vitest";
import { casinoTablePath, parseCasinoTablePath } from "./table-link";

describe("parseCasinoTablePath", () => {
  it.each(["blackjack", "texas-holdem"] as const)(
    "round-trips a %s table with casinoTablePath",
    (game) => {
      const table = { circleId: "c 1", game };
      expect(parseCasinoTablePath(casinoTablePath(table))).toEqual(table);
    },
  );

  it("ignores anything else, like the /blackjack command's reply", () => {
    for (const value of [
      "🃏 Type /blackjack to open Blackjack.",
      "/circles/c1/topics/t1",
      "/circles/c1/casino/roulette",
      "/circles/c1/casino/toString",
      "/circles/c1/casino/blackjack/extra",
      "https://evil.example/circles/c1/casino/blackjack",
    ]) {
      expect(parseCasinoTablePath(value)).toBeNull();
    }
  });
});
