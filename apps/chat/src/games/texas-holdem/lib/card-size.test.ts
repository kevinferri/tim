import { describe, expect, it } from "vitest";
import { cardSpot, ovalFits } from "@/games/casino";
import {
  BEST_HAND_ROW,
  POT_BESIDE,
  boardSize,
  potBeside,
  potStackRoom,
  tableCardSize,
} from "./card-size";

const DOCK = { w: 264, h: 92, restW: 96 };
// The felt in a 1440×900 window with the table chat open.
const LAPTOP = { w: 952, h: 700 };

describe("tableCardSize", () => {
  it("keeps every seat clear of the middle and the viewer's row on a laptop, up to a full table", () => {
    for (let opponents = 1; opponents <= 8; opponents++) {
      const size = tableCardSize(LAPTOP, opponents, DOCK);
      expect(["lg", "xl", "2xl"]).toContain(size);
      expect(
        ovalFits({
          felt: LAPTOP,
          opponents,
          cards: cardSpot(size, 2),
          board: boardSize(size),
          under: BEST_HAND_ROW,
          beside: POT_BESIDE,
          status: { w: 240, h: 36 },
          dock: DOCK,
        }),
      ).toBe(true);
    }
  });

  it("stays readable when nothing fits", () => {
    expect(tableCardSize({ w: 400, h: 300 }, 8, DOCK)).toBe("md");
  });
});

describe("potStackRoom", () => {
  it("spreads the pot only as far as every seat stays clear", () => {
    for (let opponents = 1; opponents <= 8; opponents++) {
      const size = tableCardSize(LAPTOP, opponents, DOCK);
      const stacks = potStackRoom(LAPTOP, opponents, DOCK, size, 3);
      expect(stacks).toBeGreaterThanOrEqual(1);
      expect(
        ovalFits({
          felt: LAPTOP,
          opponents,
          cards: cardSpot(size, 2),
          board: boardSize(size),
          under: BEST_HAND_ROW,
          beside: potBeside(stacks),
          status: { w: 240, h: 36 },
          dock: DOCK,
        }),
      ).toBe(true);
    }
  });

  it("has room for three stacks on a big screen", () => {
    const felt = { w: 1400, h: 860 };
    for (let opponents = 1; opponents <= 8; opponents++)
      expect(
        potStackRoom(
          felt,
          opponents,
          DOCK,
          tableCardSize(felt, opponents, DOCK),
          3,
        ),
      ).toBe(3);
  });
});
