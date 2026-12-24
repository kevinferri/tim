import {
  CARD_PX,
  cardSpot,
  ovalFits,
  type CardSize,
  type Dock,
  type Size,
} from "@/games/casino";

export const PHONE_SIZE: CardSize = "lg";
// Largest first. Where not even the last fits (a short window), things may touch.
const SIZES: CardSize[] = ["2xl", "xl", "lg", "md"];

export const BOARD_CARDS = 5;
export const BOARD_GAP_PX = 6;
/** Your best hand's row under the board, with its margin. */
export const BEST_HAND_ROW = { w: 250, h: 40 };
/** Between the board and the pot to its right. */
export const POT_GAP_PX = 16;
/** The pot beside the board, gap included: its row of stacks (36px chips, 4px apart) and "Pot 300" under
 * them, and the stacks rising from that row (POT_RISE_PX, matching felt.tsx's POT_SHOWN). */
export const potBeside = (stacks: number) => {
  const row = stacks * 36 + (stacks - 1) * 4;
  const w = Math.max(80, row);
  return {
    w: POT_GAP_PX + w,
    h: 66,
    stack: { w: row, h: 36, x: POT_GAP_PX + w / 2, bottom: -33 },
  };
};
export const POT_BESIDE = potBeside(1);
// The status line, or your win's amount and the hand that won it.
const STATUS = { w: 240, h: 78 };
// All that must stay clear where that doesn't fit: the status line alone.
const STATUS_LINE = { w: 240, h: 36 };

export const boardSize = (size: CardSize): Size => ({
  w: BOARD_CARDS * CARD_PX[size].w + (BOARD_CARDS - 1) * BOARD_GAP_PX,
  h: CARD_PX[size].h,
});

/** One size for every card on the table: the largest that keeps each seat's cards and bets clear of the middle and your own row, with the pot at one stack. `dock` is the open bet menu. */
export const tableCardSize = (
  felt: Size,
  opponents: number,
  dock: Dock,
): CardSize =>
  SIZES.find((size) => fits(felt, opponents, dock, size, STATUS, 1)) ??
  SIZES.find((size) => fits(felt, opponents, dock, size, STATUS_LINE, 1)) ??
  SIZES[SIZES.length - 1];

/** How many stacks the pot may spread into beside the board at this card size, up to `most`, still clear of every seat. */
export const potStackRoom = (
  felt: Size,
  opponents: number,
  dock: Dock,
  size: CardSize,
  most: number,
) => {
  const status = fits(felt, opponents, dock, size, STATUS, 1)
    ? STATUS
    : STATUS_LINE;
  for (let n = most; n > 1; n--)
    if (fits(felt, opponents, dock, size, status, n)) return n;
  return 1;
};

const fits = (
  felt: Size,
  opponents: number,
  dock: Dock,
  size: CardSize,
  status: Size,
  stacks: number,
) =>
  ovalFits({
    felt,
    opponents,
    cards: cardSpot(size, 2),
    board: boardSize(size),
    under: BEST_HAND_ROW,
    beside: potBeside(stacks),
    status,
    dock,
  });
