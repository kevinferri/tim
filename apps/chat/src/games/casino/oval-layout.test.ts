import { describe, expect, it } from "vitest";
import { SEAT_COUNT } from "@tim/casino";
import {
  arcShares,
  arcSpot,
  arcStart,
  isReleased,
  placeArc,
  seatAt,
  seatSpots,
  viewerSpots,
  widestOpening,
} from "./oval-layout";

const FELT = { w: 1000, h: 600 };
const DOCK = { w: 340, h: 144 };
const CARDS = { w: 80, h: 60 };

describe("arcShares", () => {
  it("spreads opponents evenly and symmetrically, without the viewer", () => {
    for (let n = 2; n <= SEAT_COUNT; n++) {
      const seats = Array.from({ length: n }, (_, i) => i);
      for (const center of seats) {
        const shares = arcShares(seats, center);
        expect(shares.has(center)).toBe(false);
        const sorted = [...shares.values()].sort((a, b) => a - b);
        expect(sorted).toHaveLength(n - 1);
        expect(sorted[0]).toBeGreaterThanOrEqual(0);
        sorted.forEach((share, i) =>
          expect(share + sorted[sorted.length - 1 - i]).toBeCloseTo(1),
        );
      }
    }
    expect([...arcShares([3, 5], 3).values()]).toEqual([0.5]);
  });

  it("keeps everyone in order, the next seat on the viewer's left", () => {
    expect([...arcShares([1, 4, 6, 8], 6).keys()]).toEqual([8, 1, 4]);
    expect([...arcShares([1, 4, 8], 8).keys()]).toEqual([1, 4]);
    expect([...arcShares([7, 2, 5], null).keys()]).toEqual([2, 5, 7]);
    const next = arcSpot(arcShares([0, 1, 2], 0).get(1)!, 0.2);
    expect(seatAt(next, FELT).avatar.x).toBeLessThan(FELT.w / 2);
  });
});

describe("placeArc", () => {
  const spread = arcShares([2, 6], 2);

  it("re-spreads everyone when not held", () => {
    expect(placeArc([2, 4, 6], spread, false, 2)).toEqual(
      arcShares([2, 4, 6], 2),
    );
  });

  it("while held, keeps everyone's spot and puts a newcomer in the widest opening", () => {
    const placed = placeArc([2, 4, 6], spread, true, 2);
    expect(placed.get(6)).toBe(0.5);
    expect(placed.get(4)).toBe(0);
    expect(widestOpening([0, 0.5])).toBe(1);
    expect(widestOpening([0, 1])).toBe(0.5);
  });

  it("doesn't move anyone when the viewer sits down mid-hand", () => {
    const watching = arcShares([2, 6], null);
    expect(placeArc([2, 4, 6], watching, true, 4)).toEqual(watching);
  });
});

describe("the viewer's row", () => {
  it("seats the viewer on the bottom rail with cards above, the dock beside, clear of every opponent", () => {
    const { avatar, hand, dock } = viewerSpots(FELT, CARDS, DOCK);
    expect(avatar.y).toBe(seatAt(0, FELT).avatar.y);
    expect(hand.x).toBe(avatar.x);
    // Seat and dock, together, are centered.
    const seatLeft = hand.x - Math.max(CARDS.w / 2, 36);
    expect(seatLeft + dock.left + dock.w).toBeCloseTo(FELT.w);
    // With a narrower dock at rest, that's what's centered; the open dock reaches past it.
    const rest = viewerSpots(FELT, CARDS, { ...DOCK, restW: 100 });
    const restLeft = rest.hand.x - Math.max(CARDS.w / 2, 36);
    expect(restLeft + rest.dock.left + 100).toBeCloseTo(FELT.w);
    expect(rest.dock.w).toBe(DOCK.w);
    expect(hand.y + CARDS.h / 2).toBeLessThan(avatar.y);
    expect(dock.left).toBeGreaterThan(hand.x + CARDS.w / 2);
    // The lowest opponents come down beside your row, never over it.
    const start = arcStart(FELT, CARDS, DOCK);
    const left = seatAt(start, FELT).avatar;
    const right = seatAt(1 - start, FELT).avatar;
    const above = (y: number) => y + 36 < dock.y - DOCK.h / 2;
    expect(left.x + 36 < seatLeft || above(left.y)).toBe(true);
    expect(right.x - 36 > dock.left + dock.w || above(right.y)).toBe(true);
  });
});

describe("seatAt", () => {
  it("goes clockwise around the rail from the bottom middle", () => {
    const at = (spot: number) => {
      const { avatar, inward } = seatAt(spot, FELT);
      return [avatar.x, avatar.y, inward.x, inward.y].map(
        (v) => Math.round(v) + 0,
      );
    };
    expect(at(0)).toEqual([500, 618, 0, -1]);
    expect(at(0.25)).toEqual([-18, 300, 1, 0]);
    expect(at(0.5)).toEqual([500, -18, 0, 1]);
    expect(at(0.75)).toEqual([1018, 300, -1, 0]);
  });

  it("works on a tall felt too", () => {
    const { avatar } = seatAt(0.5, { w: 400, h: 700 });
    expect(avatar.x).toBeCloseTo(200);
    expect(avatar.y).toBeCloseTo(-18);
  });

  it("puts cards inside the rail, with the bet in front of them", () => {
    const left = seatSpots(0.25, FELT, CARDS);
    expect(left.hand.x).toBeGreaterThan(0);
    expect(left.bet.x).toBeGreaterThan(left.hand.x + CARDS.w / 2);
    const across = seatSpots(0.5, FELT, CARDS);
    expect(across.bet.x).toBe(across.hand.x);
    expect(across.bet.y).toBeGreaterThan(across.hand.y + CARDS.h / 2);
  });

  it("puts the dealer button beside the bet, on the player's own left", () => {
    // Across the table, their left is your right.
    const across = seatSpots(0.5, FELT, CARDS);
    expect(across.marker.y).toBeCloseTo(across.bet.y);
    expect(across.marker.x).toBeGreaterThan(across.bet.x);
    // On your left side, facing right: their left is up.
    const left = seatSpots(0.25, FELT, CARDS);
    expect(left.marker.y).toBeLessThan(left.bet.y);
    const mine = viewerSpots(FELT, CARDS, DOCK);
    expect(mine.marker.y).toBe(mine.bet.y);
    expect(mine.marker.x).toBeLessThan(mine.bet.x);
  });
});

describe("isReleased", () => {
  it("holds through a round and lets go between rounds or when a new one starts", () => {
    expect(isReleased(true, true)).toBe(false);
    expect(isReleased(true, false)).toBe(true);
    expect(isReleased(false, true)).toBe(false);
    expect(isReleased("hand-1", "hand-1")).toBe(false);
    expect(isReleased("hand-1", "hand-2")).toBe(true);
  });
});
