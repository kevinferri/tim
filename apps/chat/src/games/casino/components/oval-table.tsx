"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import {
  STATUS_GAP_PX,
  arcSpot,
  arcStart,
  boardTop,
  isReleased,
  isTopSeat,
  placeArc,
  seatSpots,
  viewerSpots,
  type Hold,
  type Dock,
  type Size,
} from "../oval-layout";
import { LabelSideContext } from "./label-side";
import { TableShell, type TableShellProps } from "./table-shell";

type Props = Omit<TableShellProps, "children"> & {
  /** Cards everyone shares, in the middle of the table, and their size. */
  board: ReactNode;
  boardSize: Size;
  /** Right under the board, e.g. the pot. */
  under: ReactNode;
  underSize: Size;
  /** What's happening, right above the board. */
  status?: ReactNode;
  /** The viewer's controls: right of their cards, or in their place while they're not seated. */
  dock?: ReactNode;
  /** The dock at its tallest; opponents keep clear of it. */
  dockSize: Dock;
  /** Seated players only, opponents spread around the sides and top in `seat` order. */
  players?: {
    key: string;
    seat: number;
    /** On the felt. */
    cards: ReactNode;
    /** On the rail. */
    avatar: ReactNode;
    /** In front of their cards: what they've bet. */
    bet: ReactNode;
    /** By their bet, e.g. the dealer button. */
    marker?: ReactNode;
  }[];
  /** The viewer's seat, which gets the bottom of the table. */
  centerSeat?: number | null;
  /** The size of each player's `cards`. */
  cardsSize: Size;
  /** A round is on: seated players keep their spots, and anyone who sits down takes the widest opening. */
  holdSeats?: Hold;
  /** The felt's inside size, whenever it changes (e.g. to fit the cards to it). */
  onFeltSize?: (felt: Size) => void;
};

/** A poker table: an oval with players all the way around (a grid on phones), the board in the middle and the viewer at the bottom. */
export function OvalTable(props: Props) {
  // In state, not a ref, so measuring re-attaches whenever it's replaced (after a notice, or a remount).
  const [feltEl, setFeltEl] = useState<HTMLDivElement | null>(null);
  const [felt, setFelt] = useState<Size>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!feltEl) return;
    const measure = () => {
      // A removed element reads as 0; ignore it.
      if (feltEl.isConnected)
        setFelt({ w: feltEl.clientWidth, h: feltEl.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(feltEl);
    return () => observer.disconnect();
  }, [feltEl]);
  const { onFeltSize } = props;
  useEffect(() => {
    if (felt.w) onFeltSize?.(felt);
  }, [felt, onFeltSize]);

  const placed = useRef(new Map<number, number>());
  const lastHold = useRef<Hold>(false);
  const hold = props.holdSeats ?? false;
  const viewerSeat = props.centerSeat ?? null;
  const shares = placeArc(
    props.players?.map((p) => p.seat) ?? [],
    placed.current,
    !isReleased(lastHold.current, hold),
    viewerSeat,
  );
  useLayoutEffect(() => {
    placed.current = shares;
    lastHold.current = hold;
  });

  const top = boardTop(felt, props.boardSize);
  const viewer = props.players?.find((p) => p.seat === viewerSeat);
  const mine = viewerSpots(felt, props.cardsSize, props.dockSize);
  const start = arcStart(felt, props.cardsSize, props.dockSize);
  // Until it's measured, nothing has a place to go.
  const unplaced = !felt.w && "md:invisible";

  return (
    <TableShell {...props}>
      {/* Wide: room for the avatars and their labels, which overhang the rail. */}
      <div className="flex min-h-0 flex-1 justify-center px-2 pb-6 pt-2 sm:px-6 sm:pt-6 md:px-12 md:pb-16 md:pt-12">
        {/* On wide screens the border is the padded armrest. */}
        <div
          ref={setFeltEl}
          className="relative max-w-[90rem] flex-1 overflow-y-auto rounded-3xl border-4 border-amber-900/70 bg-emerald-800 shadow-inner dark:border-amber-950 dark:bg-[#123a2f] md:overflow-visible md:rounded-[9999px] md:border-[36px] md:border-neutral-950 md:shadow-[inset_0_0_24px_rgba(0,0,0,0.45),inset_0_0_6px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.18),0_12px_32px_rgba(0,0,0,0.5)] dark:md:border-zinc-900"
        >
          {/* Shading over the armrest so it reads as padded: dark at its outer edge, a soft highlight along its crown. */}
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-[36px] hidden rounded-[9999px] shadow-[inset_0_0_10px_2px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] md:block"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-[19px] hidden rounded-[9999px] border-[5px] border-white/[0.11] blur-[5px] md:block"
          />
          {/* Lit from above the middle, with a line printed inside the rail. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 hidden rounded-[9999px] bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.07),transparent_65%)] md:block"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-3 hidden rounded-[9999px] border border-white/10 md:block"
          />
          {/* The felt is dark in both themes, so its contents use dark tokens. */}
          <div className="dark flex min-h-full w-full flex-col items-center gap-6 p-4 text-emerald-50 md:block md:h-full md:p-0">
            <div
              className={cn(
                "flex flex-col items-center md:absolute md:left-1/2 md:-translate-x-1/2",
                unplaced,
              )}
              style={{ top }}
            >
              {props.board}
              <div
                className="flex items-end justify-center"
                style={{ height: props.underSize.h }}
              >
                {props.under}
              </div>
            </div>
            {/* Pinned by its bottom, so a taller status grows upward. */}
            <div
              className={cn(
                "flex min-h-14 items-center md:absolute md:left-1/2 md:z-20 md:min-h-0 md:-translate-x-1/2 md:-translate-y-full",
                unplaced,
              )}
              style={{ top: top - STATUS_GAP_PX }}
            >
              {props.status}
            </div>
            <div className="flex w-full flex-wrap justify-center gap-2 md:contents">
              {props.players?.map((player) => {
                if (player === viewer) return null;
                const { avatar, hand, bet, marker, inward } = seatSpots(
                  arcSpot(shares.get(player.seat)!, start),
                  felt,
                  props.cardsSize,
                );
                return (
                  // Phones: one stacked cell per player. Wide: each part on its own spot.
                  <LabelSideContext.Provider
                    key={player.key}
                    value={{
                      side: "below",
                      top: isTopSeat(inward),
                      // Opposite the dealer button, which sits on their left.
                      right: { x: -inward.y, y: inward.x },
                    }}
                  >
                    <div className="flex w-[calc((100%-1rem)/3)] min-w-0 flex-col items-center gap-2 max-md:relative md:contents">
                      <Spot at={bet}>{player.bet}</Spot>
                      <div className="max-md:relative md:contents">
                        <Spot at={hand}>{player.cards}</Spot>
                        {player.marker && (
                          // Phones: left of the cards, as yours is.
                          <Spot
                            at={marker}
                            className="max-md:absolute max-md:!left-auto max-md:right-full max-md:!top-1/2 max-md:-translate-y-1/2 md:z-20"
                          >
                            {player.marker}
                          </Spot>
                        )}
                      </div>
                      {/* Phones: room for the up/down hung below the avatar (it's out of the flow). */}
                      <Spot
                        at={avatar}
                        seat={player.seat}
                        className="max-md:mb-7 md:z-10"
                      >
                        {player.avatar}
                      </Spot>
                    </div>
                  </LabelSideContext.Provider>
                );
              })}
            </div>
            {/* The viewer's row. Phones: pinned to the bottom of the screen, with the dock under it. */}
            <div
              className={cn(
                "flex flex-col items-center gap-3 max-md:sticky max-md:-bottom-px max-md:z-20 max-md:-mx-4 max-md:-mb-4 max-md:mt-auto max-md:w-[calc(100%+2rem)] max-md:border-t max-md:border-white/10 max-md:bg-emerald-900 max-md:px-3 max-md:py-4 max-md:dark:bg-[#0e2e25] md:contents",
              )}
            >
              {viewer && (
                // Phones: the same column as wide screens, bet over cards over avatar.
                <div className="flex flex-col items-center gap-3 md:contents">
                  <div className="max-md:relative md:contents">
                    <Spot at={mine.bet} className="md:z-10">
                      {viewer.bet}
                    </Spot>
                  </div>
                  <div className="max-md:relative md:contents">
                    <Spot at={mine.hand} className="md:z-10">
                      {viewer.cards}
                    </Spot>
                    {viewer.marker && (
                      // Phones: left of the cards, as on wide screens.
                      <Spot
                        at={mine.marker}
                        className="max-md:absolute max-md:!left-auto max-md:right-full max-md:!top-1/2 max-md:-translate-y-1/2 md:z-20"
                      >
                        {viewer.marker}
                      </Spot>
                    )}
                  </div>
                  <Spot at={mine.avatar} seat={viewer.seat} className="md:z-10">
                    {viewer.avatar}
                  </Spot>
                </div>
              )}
              {props.dock && (
                <div
                  className={cn(
                    "max-md:w-full md:absolute md:z-30",
                    viewer
                      ? "md:w-[var(--dock-w)] md:-translate-y-1/2"
                      : "flex justify-center md:-translate-x-1/2 md:-translate-y-1/2",
                    unplaced,
                  )}
                  style={
                    {
                      "--dock-w": `${mine.dock.w}px`,
                      "--cards-h": `${props.cardsSize.h}px`,
                      left: viewer ? mine.dock.left : felt.w / 2,
                      top: viewer ? mine.dock.y : mine.hand.y,
                    } as CSSProperties
                  }
                >
                  {props.dock}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </TableShell>
  );
}

type Point = { x: number; y: number };

/** Centered on its spot on wide screens, by a wrapper so the content's own animations keep `transform`; in the flow on phones. */
function Spot({
  at,
  seat,
  className,
  children,
}: {
  at: Point;
  /** Marks this seat's avatar. */
  seat?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-rail-seat={seat}
      className={cn(
        "md:absolute md:w-max md:-translate-x-1/2 md:-translate-y-1/2",
        className,
      )}
      style={{ left: at.x, top: at.y }}
    >
      {children}
    </div>
  );
}
