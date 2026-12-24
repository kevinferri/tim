// An oval table with players all the way around, like online poker rooms: where everyone sits, and the room left in the middle.

import { MAX_STACK_RISE_PX } from "./chip-geometry";

export type Size = { w: number; h: number };
/** The viewer's dock at its largest, and how wide it is at rest: the seat is centered with the dock at rest. */
export type Dock = Size & { restW?: number };
type Vec = { x: number; y: number };

/** Whether seats (and card sizes) stay put: false between rounds. A game with no pause between rounds passes a string that changes with each one. */
export type Hold = boolean | string;
/** Whether things may move now: nothing holds them, or a new round began. */
export const isReleased = (prev: Hold, next: Hold) =>
  !next || (!!prev && prev !== next);

// Up to this many share the whole ring with the viewer evenly; more close up to stay above the viewer's row.
const RING_START = 0.2;

/** Where each opponent sits along their arc, 0 to 1: clockwise from the viewer's left around to their right, starting with the next seat after `center` (the viewer's). */
export function arcShares(seats: number[], center: number | null) {
  const sorted = seats.filter((s) => s !== center).sort((a, b) => a - b);
  const start = Math.max(
    0,
    center === null ? 0 : sorted.findIndex((s) => s > center),
  );
  const order = [...sorted.slice(start), ...sorted.slice(0, start)];
  const n = order.length;
  const first = Math.max(0, 1 / (n + 1) - RING_START) / (1 - 2 * RING_START);
  const step = n > 1 ? (1 - 2 * first) / (n - 1) : 0;
  return new Map(order.map((seat, k) => [seat, first + k * step]));
}

/** The spot along the arc farthest from anyone's. */
export function widestOpening(taken: number[]) {
  const sorted = [...taken].sort((a, b) => a - b);
  const middles = sorted.slice(1).map((share, i) => (share + sorted[i]) / 2);
  const room = (share: number) =>
    Math.min(...taken.map((other) => Math.abs(other - share)));
  return [0, ...middles, 1].reduce((best, share) =>
    room(share) > room(best) + 1e-9 ? share : best,
  );
}

/** Arc shares for these seats: spread evenly, or while held, kept where they were, with a newcomer in the widest opening. */
export function placeArc(
  seats: number[],
  prev: Map<number, number>,
  hold: boolean,
  center: number | null,
) {
  const others = seats.filter((seat) => seat !== center);
  if (!hold || !others.some((seat) => prev.has(seat)))
    return arcShares(seats, center);
  const placed = new Map([...prev].filter(([seat]) => others.includes(seat)));
  for (const seat of others.sort((a, b) => a - b)) {
    if (!placed.has(seat))
      placed.set(seat, widestOpening([...placed.values()]));
  }
  return placed;
}

/** The rail's width (the felt's border); avatars center on it. */
export const RAIL_PX = 36;
const AVATAR_RADIUS_PX = 36;
// Around the dealer button.
const MARKER_RADIUS_PX = 12;
const AVATAR_GAP_PX = 8;
const BET_RADIUS_PX = 20;
const CARDS_TO_BET_PX = 8;
const STACK_CLEAR_PX = MAX_STACK_RISE_PX + 4 - CARDS_TO_BET_PX;
type XY = { x: number; y: number };

// Clear of the bet's chips.
const MARKER_GAP_PX = 10;

/** The dealer button beside a seat's bet, on the player's own left as they face the middle; further off when that's above the bet, clear of a tall stack. */
function markerAt(bet: XY, inward: XY) {
  const left = { x: inward.y, y: -inward.x };
  const reach =
    BET_RADIUS_PX +
    MARKER_GAP_PX +
    MARKER_RADIUS_PX +
    Math.max(0, -left.y) * MAX_STACK_RISE_PX;
  return { x: bet.x + left.x * reach, y: bet.y + left.y * reach };
}

/** A spot's avatar center, in px within the felt, and the direction into the table from there. */
export function seatAt(spot: number, felt: Size): { avatar: Vec; inward: Vec } {
  // Straight sides joined by round ends (a CSS pill): walk its edge clockwise from the bottom middle.
  const r = Math.min(felt.w, felt.h) / 2;
  const flatX = felt.w - 2 * r;
  const flatY = felt.h - 2 * r;
  const quarter = (Math.PI / 2) * r;
  let left = (((spot % 1) + 1) % 1) * (2 * (flatX + flatY) + 4 * quarter);
  const out = RAIL_PX / 2;
  const line = (x: number, y: number, n: Vec) => ({
    avatar: { x: x + n.x * out, y: y + n.y * out },
    inward: { x: -n.x, y: -n.y },
  });
  // Each straight half-side or corner in turn; `turn` is the corner's starting angle.
  const corner = (cx: number, cy: number, turn: number) => {
    const a = turn + left / r;
    const n = { x: Math.cos(a), y: Math.sin(a) };
    return line(cx + n.x * r, cy + n.y * r, n);
  };
  const steps: [number, () => { avatar: Vec; inward: Vec }][] = [
    [flatX / 2, () => line(felt.w / 2 - left, felt.h, { x: 0, y: 1 })],
    [quarter, () => corner(r, felt.h - r, Math.PI / 2)],
    [flatY, () => line(0, felt.h - r - left, { x: -1, y: 0 })],
    [quarter, () => corner(r, r, Math.PI)],
    [flatX, () => line(r + left, 0, { x: 0, y: -1 })],
    [quarter, () => corner(felt.w - r, r, -Math.PI / 2)],
    [flatY, () => line(felt.w, r + left, { x: 1, y: 0 })],
    [quarter, () => corner(felt.w - r, felt.h - r, 0)],
  ];
  for (const [length, place] of steps) {
    if (left <= length) return place();
    left -= length;
  }
  return line(felt.w - r - left, felt.h, { x: 0, y: 1 });
}

/** Along the top, where the cards are right below the avatar, so its labels go beside it instead. */
export const isTopSeat = (inward: Vec) => inward.y > 0.6;

/** A seat's cards, bet and dealer button, by their centers: in line into the table, or along the top, side by side, to leave the middle its room. */
export function seatSpots(spot: number, felt: Size, cards: Size) {
  const { avatar, inward } = seatAt(spot, felt);
  const depth = Math.abs(inward.x) * cards.w + Math.abs(inward.y) * cards.h;
  const near = AVATAR_RADIUS_PX + AVATAR_GAP_PX;
  const go = (px: number) => ({
    x: avatar.x + inward.x * px,
    y: avatar.y + inward.y * px,
  });
  const hand = go(near + depth / 2);
  // Always in front of the cards, toward the middle. Stacks build up the screen, so where the
  // cards are above, the bet sits far enough off them for a full stack to clear.
  const clear = Math.max(0, inward.y) * STACK_CLEAR_PX;
  const bet = go(near + depth + CARDS_TO_BET_PX + BET_RADIUS_PX + clear);
  const marker = markerAt(bet, inward);
  return { avatar, inward, hand, bet, marker };
}

// Between the viewer's seat and the dock.
const ROW_GAP_PX = 16;

// Matches blackjack's gap between a seat and its cards.
const VIEWER_CARDS_GAP_PX = 16;

/** The viewer's seat, as at blackjack: avatar on the bottom rail with cards on the felt above it, and the dock on the felt to its right, centered on the cards. Seat and dock at rest are centered together. */
export function viewerSpots(felt: Size, cards: Size, dock: Dock) {
  const column = Math.max(cards.w, 2 * AVATAR_RADIUS_PX);
  const rest = Math.min(dock.restW ?? dock.w, felt.w - column - ROW_GAP_PX);
  const x = (felt.w - (column + ROW_GAP_PX + rest)) / 2 + column / 2;
  const left = x + column / 2 + ROW_GAP_PX;
  // The bottom rail is straight here, so the seat keeps its height off-center.
  const avatar = { x, y: seatAt(0, felt).avatar.y };
  const cardsBottom = avatar.y - AVATAR_RADIUS_PX - VIEWER_CARDS_GAP_PX;
  const hand = { x, y: cardsBottom - cards.h / 2 };
  const top = cardsBottom - cards.h;
  const bet = { x, y: top - CARDS_TO_BET_PX - BET_RADIUS_PX };
  return {
    hand,
    avatar,
    bet,
    marker: markerAt(bet, { x: 0, y: -1 }),
    dock: {
      left,
      y: hand.y,
      w: Math.min(dock.w, felt.w - left),
    },
  };
}

// What hangs under an opponent's avatar, with some clearance.
const LABELS_PX = 68;

/** The share of the way around where the opponents' arc starts (it ends at the mirror image): as low as their seats stay clear of yours and the open dock. */
export function arcStart(felt: Size, cards: Size, dock: Dock) {
  const viewer = viewerSpots(felt, cards, dock);
  const column = Math.max(cards.w, 2 * AVATAR_RADIUS_PX);
  // Your seat, your bet and the open dock, out to the bottom rail.
  const yours: Rect = {
    x0: viewer.hand.x - column / 2,
    x1: viewer.dock.left + viewer.dock.w,
    // The dock at rest is as tall as the cards.
    y0: Math.min(
      viewer.bet.y - BET_RADIUS_PX,
      viewer.dock.y - Math.max(dock.h, cards.h) / 2,
    ),
    y1: felt.h,
  };
  const clear = (spot: number) => {
    const { avatar, hand, bet } = seatSpots(spot, felt, cards);
    return ![
      {
        x0: avatar.x - AVATAR_RADIUS_PX,
        x1: avatar.x + AVATAR_RADIUS_PX,
        y0: avatar.y - AVATAR_RADIUS_PX,
        y1: avatar.y + AVATAR_RADIUS_PX + LABELS_PX,
      },
      rectAt(hand, cards),
      rectAt(bet, { w: 2 * BET_RADIUS_PX, h: 2 * BET_RADIUS_PX }),
    ].some((r) => overlaps(r, yours));
  };
  let spot = 0.3;
  while (spot > 0.08 && clear(spot - 0.01) && clear(1 - spot + 0.01))
    spot -= 0.01;
  return spot;
}

/** An arc share as a share of the whole way around. */
export const arcSpot = (share: number, start: number) =>
  start + share * (1 - 2 * start);

export const STATUS_GAP_PX = 16;

/** The board's top: its cards sit dead center, with the status above and the pot below. */
export function boardTop(felt: Size, board: Size) {
  return (felt.h - board.h) / 2;
}

type Rect = { x0: number; y0: number; x1: number; y1: number };
const rectAt = (c: Vec, s: Size): Rect => ({
  x0: c.x - s.w / 2,
  y0: c.y - s.h / 2,
  x1: c.x + s.w / 2,
  y1: c.y + s.h / 2,
});
// Clearance kept between any two things on the felt.
const FIT_GAP_PX = 6;
const overlaps = (a: Rect, b: Rect) =>
  a.x0 < b.x1 + FIT_GAP_PX &&
  b.x0 < a.x1 + FIT_GAP_PX &&
  a.y0 < b.y1 + FIT_GAP_PX &&
  b.y0 < a.y1 + FIT_GAP_PX;

/** Whether this many opponents' cards and bets stay clear of each other, the middle of the table and the viewer's row. */
export function ovalFits({
  felt,
  opponents,
  cards,
  board,
  under,
  beside,
  status,
  dock,
}: {
  felt: Size;
  opponents: number;
  /** A seat's two cards. */
  cards: Size;
  board: Size;
  under: Size;
  /** Hugging the board's right edge, gap included, centered on it; `stack` is a narrow part rising above it, placed from the board's right edge and middle. */
  beside?: Size & { stack?: Size & { x: number; bottom: number } };
  status: Size;
  dock: Dock;
}) {
  const x = felt.w / 2;
  const top = boardTop(felt, board);
  const statusY = top - STATUS_GAP_PX - status.h / 2;
  if (statusY - status.h / 2 < FIT_GAP_PX) return false;
  const chips = { w: 2 * BET_RADIUS_PX, h: 2 * BET_RADIUS_PX };
  const mine = viewerSpots(felt, cards, dock);
  const fixed = [
    rectAt({ x, y: statusY }, status),
    rectAt({ x, y: top + board.h / 2 }, board),
    rectAt({ x, y: top + board.h + under.h / 2 }, under),
    ...(beside
      ? [
          rectAt(
            { x: x + (board.w + beside.w) / 2, y: top + board.h / 2 },
            beside,
          ),
        ]
      : []),
    ...(beside?.stack
      ? [
          rectAt(
            {
              x: x + board.w / 2 + beside.stack.x,
              y: top + board.h / 2 + beside.stack.bottom - beside.stack.h / 2,
            },
            beside.stack,
          ),
        ]
      : []),
    rectAt(mine.bet, chips),
    rectAt(mine.hand, cards),
    {
      x0: mine.dock.left,
      y0: mine.dock.y - Math.max(dock.h, cards.h) / 2,
      x1: mine.dock.left + mine.dock.w,
      y1: mine.dock.y + Math.max(dock.h, cards.h) / 2,
    },
  ];
  const start = arcStart(felt, cards, dock);
  const seats = Array.from({ length: opponents }, (_, i) => i);
  const taken = [...arcShares(seats, null).values()].map((share) => {
    const { hand, bet } = seatSpots(arcSpot(share, start), felt, cards);
    return [rectAt(hand, cards), rectAt(bet, chips)];
  });
  return taken.every((seat, i) =>
    seat.every(
      (r) =>
        !fixed.some((f) => overlaps(f, r)) &&
        !taken.some((other, j) => j > i && other.some((o) => overlaps(o, r))),
    ),
  );
}
