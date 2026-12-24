"use client";

import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Card, HoldemHandView, HoldemPlayerView } from "@tim/casino";
import {
  CARD_PX,
  LabelSideContext,
  ChipStack,
  DEAL_EASING,
  DEAL_MS,
  DealShoe,
  FeltPrint,
  playTableSound,
  reducedMotion,
  PlayingCard,
  cardBox,
  cardOverlap,
  STACK_STEP,
  breakdown,
  useDealingLive,
  type CardSize,
  TurnGlow,
} from "@/games/casino";
import { cn } from "@/lib/utils";
import { TexasHoldemIcon } from "./icon";
import { BOARD_CARDS, BOARD_GAP_PX } from "../lib/card-size";
import { POT_SHOWN } from "../lib/pot-stacks";

const OUTLINE = "rounded-md border-2 border-dashed border-white/20";

// The flop: put down as a stack on the first spot, flipped together, then spread left to right.
const FLOP_MS = 1050;
const PUT_DOWN = 0.3;
const FLIP = [0.35, 0.55];
const SPREAD = 0.65;
/** At a showdown, the cards that make the winning hand: lit gold if they're yours, green if not; the rest dim. */
export type Spotlight = { cards: Set<string> } | null;

// A shown hand turning over: edge-on halfway, the face swapped in there.
const REVEAL_MS = 420;
/** At a showdown, the winner comes a beat after the hands turn over, so everyone reads them first; none after a run-out, whose hands were shown before the board. */
export const winnerBeatMs = (hand: HoldemHandView | null | undefined) =>
  hand?.result?.showdown && !hand.runOut ? REVEAL_MS + 800 : 0;

export const cardKey = (card: Card) => `${card.rank}-${card.suit}`;

// A wrapper's look, so it doesn't fight the card's own deal animation.
const spotlit = (
  spotlight: Spotlight,
  card: Card | null | undefined,
  // A seat's cards lift toward the board instead (liftToward).
  lift = true,
) =>
  cn(
    "rounded-[4px] transition-[transform,filter] duration-300",
    spotlight &&
      card &&
      (spotlight.cards.has(cardKey(card))
        ? // The lift and the others dimming are enough: no outline.
          lift && "-translate-y-1.5"
        : "brightness-50"),
  );

const LIFT_PX = 6;
const isLit = (spotlight: Spotlight, card: Card | null | undefined) =>
  !!spotlight && !!card && spotlight.cards.has(cardKey(card));
/** A winning card's lift, toward the middle of the table from its seat: the player's right turned a quarter. */
const liftToward = ({ x, y }: { x: number; y: number }) =>
  `translate(${y * LIFT_PX}px, ${-x * LIFT_PX}px)`;

/** From a street's first card to its last landing, for whatever waits on it. */
export const streetDealMs = (boardCards: number) =>
  boardCards === 3 ? FLOP_MS : DEAL_MS;

// Cards come from the middle of the board.
const MIDDLE = Math.floor(BOARD_CARDS / 2);

/** One of the flop's three: down on the first spot with the others, flipped with them, then spread to its own. Live only; otherwise it just shows. */
function FlopCard({
  card,
  index,
  size,
}: {
  card: Card;
  index: number;
  size: CardSize;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const dealingLive = useDealingLive();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !back.current || !dealingLive() || reducedMotion()) return;
    const step = CARD_PX[size].w + BOARD_GAP_PX;
    // A slightly squared-off stack, the first card on top.
    const stacked = `translate(${-index * step + index}px, ${-index}px)`;
    const timing = {
      duration: FLOP_MS,
      easing: "linear",
      fill: "backwards" as const,
    };
    const ease = { easing: DEAL_EASING };
    const move = el.animate(
      [
        {
          transform: `translate(${(MIDDLE - index) * step}px, -12px)`,
          opacity: 0,
          ...ease,
        },
        { transform: stacked, opacity: 1, offset: PUT_DOWN },
        { transform: stacked, offset: FLIP[0] },
        { transform: `${stacked} scaleX(0)`, offset: (FLIP[0] + FLIP[1]) / 2 },
        { transform: stacked, offset: FLIP[1] },
        { transform: stacked, offset: SPREAD, ...ease },
        { transform: "none", opacity: 1 },
      ],
      timing,
    );
    // The back shows until the flip is edge-on.
    const turn = (FLIP[0] + FLIP[1]) / 2;
    const flip = back.current.animate(
      [
        { opacity: 1 },
        { opacity: 1, offset: turn },
        { opacity: 0, offset: turn },
        { opacity: 0 },
      ],
      { ...timing, fill: "both" },
    );
    flip.onfinish = () => flip.cancel();
    // The stack set down, then spread.
    const sounds =
      index === 0
        ? [0, SPREAD * FLOP_MS].map((ms) =>
            setTimeout(() => playTableSound("cardSlide", { volume: 0.4 }), ms),
          )
        : [];
    return () => {
      sounds.forEach(clearTimeout);
      move.cancel();
      flip.cancel();
    };
    // Mount only: the flop is dealt once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    // The first card ends up on top of the stack.
    <div ref={ref} className="relative" style={{ zIndex: 3 - index }}>
      <PlayingCard card={card} size={size} dealDelayMs={null} />
      <div ref={back} aria-hidden className="absolute inset-0 opacity-0">
        <PlayingCard card={null} size={size} dealDelayMs={null} />
      </div>
    </div>
  );
}

/** The community cards. */
export function Board({
  hand,
  handKey,
  size,
  spotlight,
}: {
  hand: HoldemHandView | null;
  /** Changes each hand, so a new hand's cards are dealt afresh. */
  handKey: string | null;
  size: CardSize;
  spotlight: Spotlight;
}) {
  return (
    <div
      aria-label="Board"
      className="relative flex"
      style={{ gap: BOARD_GAP_PX }}
    >
      {/* Never seen: it marks the middle of the table, where cards are dealt from. */}
      <DealShoe
        size={size}
        className="left-1/2 top-0 -translate-x-1/2 opacity-0"
        style={{ position: "absolute" }}
      />
      {Array.from({ length: BOARD_CARDS }, (_, i) => {
        const card = hand?.board[i];
        return (
          <div
            key={`${handKey}-${i}`}
            className={cn(cardBox(size), "relative", spotlit(spotlight, card))}
          >
            {/* Printed on the felt: covered only once a card sits on it. */}
            <div aria-hidden className={cn("absolute inset-0", OUTLINE)} />
            {card &&
              (i < 3 ? (
                <FlopCard card={card} index={i} size={size} />
              ) : (
                <PlayingCard card={card} size={size} />
              ))}
          </div>
        );
      })}
    </div>
  );
}

/** How far the pot's top rises. */
export const POT_RISE_PX = (POT_SHOWN - 1) * STACK_STEP;
/** At most this many stacks, side by side, 4px apart (gap-1), where there's room. */
export const POT_STACKS = 3;

const POT_LABEL =
  "whitespace-nowrap text-[15px] font-semibold uppercase leading-5 tabular-nums tracking-[0.12em] text-white/85";

export function Pot({
  pot,
  total,
  stacks,
  handKey,
  shown,
}: {
  pot: number;
  /** The whole pot, bets still on their way included. */
  total: number;
  /** Its stacks, bottom to top; one can be empty while its chips are on their way. */
  stacks: number[][];
  handKey: string | null;
  /** False once it's on its way to the winner. */
  shown: boolean;
}) {
  return (
    // The label's row is there even before there's a pot, so nothing shifts down. As wide as the stacks
    // showing, so the nearest of them sits POT_GAP_PX from the board. Phones: room above for a full stack.
    <div
      className="flex flex-col items-center gap-2.5 max-md:pt-[var(--stack-room)]"
      style={{ "--stack-room": `${POT_RISE_PX}px` } as CSSProperties}
    >
      <div
        data-pot-chips
        className="relative flex h-9 justify-center gap-1"
        style={{ width: Math.max(1, stacks.length) * 40 - 4 }}
      >
        {stacks.map((chips, i) => (
          // Each leaves on its own for a single winner.
          <div key={`${handKey}-${i}`} data-pot-stack={i} className="size-9">
            {chips.length > 0 && (
              <ChipStack
                amount={chips.reduce((n, c) => n + c, 0)}
                chips={chips}
                hidden={!shown}
                max={POT_SHOWN}
                still
              />
            )}
          </div>
        ))}
      </div>
      {/* Sized for the whole pot, bets on their way included, so its nearest edge keeps POT_GAP_PX from the board and
          the stacks don't move under landing chips as the number grows. */}
      <div className="relative">
        <p aria-hidden className={cn(POT_LABEL, "invisible")}>
          Pot {total}
        </p>
        <p
          className={cn(
            POT_LABEL,
            "absolute left-1/2 top-0 -translate-x-1/2 transition-opacity duration-300",
            (!shown || !pot) && "opacity-0",
          )}
        >
          Pot {pot}
        </p>
      </div>
    </div>
  );
}

/** Your best hand so far, under the board; each street's waits for its last card to land. Until there is one, the blinds printed there. */
export function BestHand({
  name,
  boardCards,
  blinds,
  hidden = false,
}: {
  name: string | null;
  boardCards: number;
  blinds: string[];
  /** Nothing at all, not even the blinds. */
  hidden?: boolean;
}) {
  const dealingLive = useDealingLive();
  const [shown, setShown] = useState(name);
  useEffect(() => {
    const timer = setTimeout(
      () => setShown(name),
      dealingLive() && name ? streetDealMs(boardCards) : 0,
    );
    return () => clearTimeout(timer);
    // Once per street; a reconnect mustn't restart the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, boardCards]);
  if (hidden) return null;
  if (!shown) return <FeltPrint lines={blinds} />;
  const [kind, detail] = shown.split(", ");
  return (
    <span
      key={shown}
      aria-label={`Your hand: ${shown}`}
      className="whitespace-nowrap rounded-lg bg-black/85 px-2.5 py-1.5 text-[14px] font-semibold leading-none text-white shadow ring-1 ring-white/15 duration-300 animate-in fade-in"
    >
      {kind}
      {detail && <span className="font-medium text-white/75">, {detail}</span>}
    </span>
  );
}

/** A seat's two cards. */
export function HoleCards({
  seat,
  player,
  handKey,
  size,
  shaded,
  faded,
  glow,
  spotlight,
  dealDelayMs,
}: {
  seat: number;
  /** null when they're not in this hand. */
  player: HoldemPlayerView | null;
  handKey: string | null;
  size: CardSize;
  /** Someone else's turn. */
  shaded: boolean;
  /** Out of the hand: folded or lost. */
  faded: boolean;
  /** Their turn: their cards glow gold, as at blackjack. */
  glow: boolean;
  spotlight: Spotlight;
  dealDelayMs: (cardIndex: number) => number;
}) {
  const right = useContext(LabelSideContext).right ?? { x: 1, y: 0 };
  const cards: (Card | null)[] = player?.cards ?? [];
  // Printed on the felt until the last card lands on it.
  const lastLands = cards.length
    ? dealDelayMs(cards.length - 1) + DEAL_MS
    : null;
  const [covered, setCovered] = useState<string | null>(null);
  useEffect(() => {
    if (lastLands === null) return;
    const timer = setTimeout(() => setCovered(handKey), lastLands);
    return () => clearTimeout(timer);
    // Once per hand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handKey, lastLands === null]);
  const outlined = !cards.length || covered !== handKey;
  return (
    // Where a fold's cards leave from for the muck.
    <div data-hole-cards={seat} className="relative p-1">
      {/* A pair's footprint, so nothing moves as cards come and go. */}
      <div aria-hidden className="flex">
        <div className={cardBox(size)} />
        <div className={cn(cardBox(size), cardOverlap(size))} />
      </div>
      {outlined && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className={cn(cardBox(size), OUTLINE)} />
        </div>
      )}
      {cards.length > 0 && (
        <div
          key={handKey}
          className={cn(
            "absolute left-1 top-1 flex transition-opacity duration-300",
            // Folded (only you still see yours) or lost: see-through, as a lost hand at blackjack.
            faded && "opacity-40",
          )}
        >
          {glow && <TurnGlow count={cards.length} size={size} />}
          {cards.map((card, i) => (
            <div
              key={i}
              className={cn(
                i > 0 && cardOverlap(size),
                spotlit(spotlight, card, false),
              )}
              style={{
                transform: isLit(spotlight, card)
                  ? liftToward(right)
                  : undefined,
              }}
            >
              <RevealedCard
                card={card}
                size={size}
                dealDelayMs={dealDelayMs(i)}
                // Bright while they come in; the deal isn't anyone's turn.
                shaded={shaded && !outlined}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const TOSS_MS = 950;
/** When the tossed all-in chip first meets the felt: its keyframe at 0.75. */
export const ALL_IN_LANDS_MS = Math.round(TOSS_MS * 0.75);
// From the bet's center: past its chips, with a gap like the dealer button's on the other side.
const PLAQUE_REACH_PX = 18 + 6;
// A bet chip is 36px; the button sits a little under it.
const BUTTON_PX = 32;

/** An all-in player's marker, a dealer's round red button, tossed from the middle of the table to the right of their bet, opposite the dealer button. */
export function AllInPlaque({ size }: { size: CardSize }) {
  const right = useContext(LabelSideContext).right ?? { x: 1, y: 0 };
  const live = useDealingLive();
  const ref = useRef<HTMLDivElement>(null);
  // A round button a little smaller than a chip, growing a little with big cards.
  const w = Math.round(Math.max(BUTTON_PX, CARD_PX[size].w * 0.5));
  const h = w;
  const reach =
    PLAQUE_REACH_PX + (Math.abs(right.x) * w + Math.abs(right.y) * h) / 2;
  useLayoutEffect(() => {
    const el = ref.current;
    const board = document.querySelector('[aria-label="Board"]');
    if (!el || !board || !live() || reducedMotion()) return;
    const from = board.getBoundingClientRect();
    const to = el.getBoundingClientRect();
    const dx = from.x + from.width / 2 - (to.x + to.width / 2);
    const dy = from.y + from.height / 2 - (to.y + to.height / 2);
    const dist = Math.hypot(dx, dy) || 1;
    // A dealer's toss: spinning in, skidding a touch past, settling.
    const toss = el.animate(
      [
        {
          transform: `translate(${dx}px, ${dy}px) rotate(-150deg) scale(0.9)`,
          opacity: 0,
        },
        { opacity: 1, offset: 0.12 },
        {
          transform: `translate(${(-dx / dist) * 2}px, ${(-dy / dist) * 2}px) rotate(4deg)`,
          offset: 0.75,
        },
        { transform: "rotate(-1deg)", offset: 0.88 },
        { transform: "none", opacity: 1 },
      ],
      { duration: TOSS_MS, easing: "cubic-bezier(0.3, 0.5, 0.3, 1)" },
    );
    // A rerun must measure from where it rests, not mid-toss.
    return () => toss.cancel();
    // On mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 z-10"
      style={{
        width: w,
        transform: `translate(-50%, -50%) translate(${right.x * reach}px, ${right.y * reach}px) rotate(-4deg)`,
      }}
    >
      <div ref={ref} className="drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]">
        {/* A flat red marker chip, matte like the bet chips: a thin edge below, ALL IN printed across. */}
        <svg
          viewBox="0 0 100 104"
          role="img"
          aria-label="All in"
          className="block w-full overflow-visible"
        >
          <defs>
            {/* The chips' matte shading: a soft lift in the middle, falling off toward the rim. */}
            <radialGradient id={`${id}-shade`} cx="0.45" cy="0.4" r="0.65">
              <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
              <stop offset="0.7" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.22" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="53.5" r="46" fill="#8a0c12" />
          <circle cx="50" cy="50" r="46" fill="#d3161e" />
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="#000"
            strokeOpacity="0.18"
            strokeWidth="1"
          />
          <text
            textAnchor="middle"
            fontSize="27"
            fontWeight="800"
            letterSpacing="1"
            fill="#111"
            className="font-sans"
          >
            <tspan x="50" y="47">
              ALL
            </tspan>
            <tspan x="50" y="73">
              IN
            </tspan>
          </text>
          <circle cx="50" cy="50" r="46" fill={`url(#${id}-shade)`} />
        </svg>
      </div>
    </div>
  );
}

/** What a player has bet on this street, in front of them until it's collected: one stack, a call or raise piled on top. */
export function StreetBet({
  seat,
  amount,
  chips,
  children,
}: {
  seat: number;
  amount: number;
  chips?: number[];
  /** Beside the stack, e.g. an all-in plaque. */
  children?: ReactNode;
}) {
  return (
    // Always there, for chips to slide to.
    <div
      data-street-bet={seat}
      aria-label={amount ? `Bet ${amount}` : undefined}
      className="relative flex size-9 items-center justify-center"
    >
      {amount > 0 && <ChipStack amount={amount} chips={chips} still />}
      {children}
    </div>
  );
}

// Where the button sat last hand, so the next one slides over from there.
let lastButton: { x: number; y: number } | null = null;
const BUTTON_SLIDE_MS = 650;

/** The dealer button, left of the bet of the seat that has it; it slides across the felt to the next seat. */
export function DealerButton() {
  const live = useDealingLive();
  const ref = useRef<HTMLDivElement>(null);
  // Read once, so a rerun of the effect (Strict Mode) still slides from the old seat.
  const [from] = useState(() => lastButton);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const at = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    lastButton = at;
    if (reducedMotion()) return;
    const anim =
      from && live()
        ? el.animate(
            [
              {
                transform: `translate(${from.x - at.x}px, ${from.y - at.y}px)`,
              },
              { transform: "none" },
            ],
            {
              duration: BUTTON_SLIDE_MS,
              easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            },
          )
        : el.animate(
            [
              { transform: "scale(0.5)", opacity: 0 },
              { transform: "none", opacity: 1 },
            ],
            { duration: 300, easing: "ease-out" },
          );
    return () => anim.cancel();
    // On mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={ref}
      role="img"
      aria-label="Dealer button"
      title="Dealer button"
      // Yellow, so it's never taken for the white 1 chip.
      className="flex size-6 items-center justify-center rounded-full bg-amber-300 text-xs font-bold text-amber-950 shadow-[0_2px_3px_rgba(0,0,0,0.5)] ring-1 ring-inset ring-amber-600"
    >
      D
    </div>
  );
}

/** A card that turns over in place when it's shown (face down, then known); otherwise just the card. */
function RevealedCard({
  card,
  ...props
}: {
  card: Card | null;
  size: CardSize;
  dealDelayMs: number;
  shaded: boolean;
}) {
  const [shown, setShown] = useState(card);
  const ref = useRef<HTMLDivElement>(null);
  const key = card && cardKey(card);
  useLayoutEffect(() => {
    const el = ref.current;
    if ((shown && cardKey(shown)) === key) return;
    if (shown !== null || card === null || !el || reducedMotion()) {
      setShown(card);
      return;
    }
    let live = true;
    const half = { duration: REVEAL_MS / 2, easing: "ease-in" };
    let anim = el.animate(
      [{ transform: "rotateY(0)" }, { transform: "rotateY(90deg)" }],
      half,
    );
    anim.onfinish = () => {
      if (!live) return;
      setShown(card);
      anim = el.animate(
        [{ transform: "rotateY(-90deg)" }, { transform: "rotateY(0)" }],
        { ...half, easing: "ease-out" },
      );
    };
    return () => {
      live = false;
      anim.cancel();
    };
    // Once per card shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <div style={{ perspective: 600 }}>
      <div ref={ref}>
        <PlayingCard card={shown} {...props} />
      </div>
    </div>
  );
}
