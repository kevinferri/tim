"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  BIG_BLIND,
  DEAL_STAGGER_MS,
  HOLDEM_MIN_PLAYERS,
  HOLDEM_TURN_MS,
  STARTING_STACK,
  SMALL_BLIND,
  type HoldemTableAction,
  type HoldemTableView,
} from "@tim/casino";
import {
  CHIP_MS,
  ActionBubble,
  ChatBubble,
  DealProvider,
  JOINED,
  JoinKey,
  OvalTable,
  OccupantAvatar,
  NetAmount,
  PlayerAvatar,
  PlayerSpot,
  SoundToggle,
  StatusLine,
  TABLE_NOTICES,
  TableShell,
  useCountUp,
  cardSpot,
  YourSeat,
  circleShell,
  playYourTurn,
  truncateName,
  useChatBubbles,
  useTable,
  useTableChat,
  type Size,
  type TableCircle,
  isWide,
  reducedMotion,
  CasinoGameOff,
  casinoStandingsQueryKey,
} from "@/games/casino";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { TEXAS_HOLDEM_GAME_ID } from "../lib/game-id";
import { TexasHoldemIcon } from "./icon";
import {
  BettingControls,
  ControlPanel,
  IdleControls,
  PANEL_SIZE,
} from "./betting-controls";
import {
  Board,
  AllInPlaque,
  DealerButton,
  HoleCards,
  Pot,
  winnerBeatMs,
  POT_STACKS,
  BestHand,
  cardKey,
  type Spotlight,
  StreetBet,
} from "./felt";
import { useCardSize } from "./use-card-size";
import { BEST_HAND_ROW, boardSize, potStackRoom } from "../lib/card-size";
import { useHandEvents } from "./use-hand-events";
import { useMuck } from "./use-muck";
import { usePayout } from "./use-payout";
import { useShownTurn } from "./use-shown-turn";
import { usePreAction } from "./use-pre-action";
import type { PreAction } from "../lib/pre-action";
import { usePotChips } from "./use-pot-chips";
import { capitalizeRanks, decidingKicker, withHand } from "../lib/hand-name";
import { liveNet } from "../lib/live-net";
import { PREDICTION } from "../lib/predict-action";

// The blinds go in, then the deal starts.
const BLINDS_LEAD_MS = CHIP_MS.place + 150;
const BLINDS_PRINT = [`BLINDS ${SMALL_BLIND}/${BIG_BLIND}`];

const tableShell = (circle: TableCircle) => ({
  ...circleShell(circle),
  titleIcon: <TexasHoldemIcon className="size-4" />,
  title: (
    <span className="whitespace-nowrap">
      {/* Phones only have room for the short name. */}
      <span className="max-sm:hidden">Texas </span>Hold ’em
    </span>
  ),
});

function TableOff({
  circle,
  notice,
}: {
  circle: TableCircle;
  notice: ReactNode;
}) {
  return (
    <TableShell {...tableShell(circle)} notice={notice}>
      {null}
    </TableShell>
  );
}

export function TexasHoldemTable({
  enabled,
  isAdmin,
  ...circle
}: TableCircle & { enabled: boolean; isAdmin: boolean }) {
  const router = useRouter();
  return enabled ? (
    <LiveTable {...circle} />
  ) : (
    <TableOff
      circle={circle}
      notice={
        <div className="w-full max-w-sm rounded-xl border bg-card">
          <CasinoGameOff
            table={{ circleId: circle.circleId, game: TEXAS_HOLDEM_GAME_ID }}
            icon={<TexasHoldemIcon />}
            isAdmin={isAdmin}
            onTurnedOn={() => router.refresh()}
          />
        </div>
      }
    />
  );
}

function LiveTable(circle: TableCircle) {
  const { circleId } = circle;
  const queryClient = useQueryClient();
  const {
    view,
    status,
    deadline,
    correctedFrom,
    notice,
    mySeat,
    selfId,
    sit,
    stand,
    act,
  } = useTable<HoldemTableView, HoldemTableAction>(
    { circleId, game: "texas-holdem" },
    PREDICTION,
  );
  const chat = useTableChat({ circleId, game: "texas-holdem" });
  const chatBubbles = useChatBubbles(chat.latest);
  const tableChat = { ...chat, selfId, disabled: status !== "live" };
  const live = status === "live";
  const bubbles = useHandEvents(view, live, mySeat, correctedFrom);

  const hand = view?.hand ?? null;
  // One hand runs straight into the next, and the button moves with each one.
  const handKey = hand && `button-${hand.button}`;
  const myPlayer = hand?.players.find((p) => p.seat === mySeat) ?? null;
  const [felt, setFelt] = useState<Size | null>(null);
  const opponents =
    view && view.seats.filter((s, i) => s && i !== mySeat).length;
  const cardSize = useCardSize({
    felt,
    opponents,
    hold: handKey ?? false,
    dock: PANEL_SIZE,
  });
  const mucking = useMuck(view, live, cardSize);
  // Phones stack the pot under the board, with room to spread.
  const wide = isWide();
  const potRoom = useMemo(
    () =>
      felt && wide && opponents !== null
        ? potStackRoom(felt, opponents, PANEL_SIZE, cardSize, POT_STACKS)
        : POT_STACKS,
    [felt, wide, opponents, cardSize],
  );
  const potChips = usePotChips(view, live, mySeat, potRoom, correctedFrom);
  const payout = usePayout(view, live, mySeat, potChips.allChips);

  // At a showdown the hands turn over first; the winner, their five and the losers' dimming come a beat later.
  const settledHand =
    view?.phase === "results" && hand?.result ? handKey : null;
  const [winnerShown, setWinnerShown] = useState<string | null>(null);
  useEffect(() => {
    if (!settledHand) return;
    const timer = setTimeout(
      () => setWinnerShown(settledHand),
      live ? winnerBeatMs(hand) : 0,
    );
    return () => clearTimeout(timer);
    // Once per result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledHand]);
  // No beat (a run-out, a win by folds, a reload): the winner from the first frame.
  const decided =
    !!settledHand &&
    (winnerShown === settledHand || !live || !winnerBeatMs(hand));
  // Between the flip and the winner.
  const showingDown = !!settledHand && !decided;
  const spotlight = decided ? showdownSpotlight(view) : null;
  const boardLit = !!hand?.board.some((c) => spotlight?.cards.has(cardKey(c)));

  const turn = useShownTurn(view, live);
  const isMyTurn = live && mySeat !== null && turn === mySeat;
  const preAction = usePreAction({
    hand,
    handKey,
    mySeat,
    myTurn: isMyTurn,
    live,
    undone: !!correctedFrom,
    act,
  });
  useEffect(() => {
    // A set move plays itself; no call to act.
    if (isMyTurn && !preAction.playing) playYourTurn();
    // When the turn comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMyTurn]);

  // Up/down standings change once per hand, when it settles.
  const phase = view?.phase;
  useEffect(() => {
    if (phase === "results")
      queryClient.invalidateQueries({
        queryKey: casinoStandingsQueryKey({
          circleId,
          game: TEXAS_HOLDEM_GAME_ID,
        }),
      });
  }, [phase, circleId, queryClient]);

  if (status === "off") {
    return (
      <TableOff
        circle={circle}
        notice={
          <Alert variant="secondary" className="max-w-sm text-center">
            <AlertDescription>
              Texas Hold ’em was turned off in this circle.
            </AlertDescription>
          </Alert>
        }
      />
    );
  }

  const layout = {
    ...tableShell(circle),
    chat: tableChat,
    onFeltSize: setFelt,
    board: (
      // The pot to the board's right, which stays centered; phones, under it.
      <div className="flex flex-col items-center md:relative">
        <Board
          hand={hand}
          handKey={handKey}
          size={cardSize}
          spotlight={spotlight}
        />
        {/* md:ml-4 is POT_GAP_PX, as far as the status line is above the board. */}
        <div className="md:absolute md:left-full md:top-1/2 md:ml-4 md:-translate-y-1/2">
          <Pot
            pot={potChips.pot}
            total={potChips.total}
            stacks={potChips.stacks}
            handKey={handKey}
            shown={payout.potShown}
          />
        </div>
      </div>
    ),
    boardSize: boardSize(cardSize),
    // Not seated: Join table where the felt's printing goes once you sit.
    under:
      view && live && mySeat === null ? (
        <JoinKey full={view.seats.every(Boolean)} join={() => sit()} />
      ) : (
        <BestHand
          key={handKey}
          name={
            myPlayer?.handName && !myPlayer.folded
              ? capitalizeRanks(myPlayer.handName)
              : null
          }
          boardCards={hand?.board.length ?? 0}
          blinds={BLINDS_PRINT}
          // Your win, split or not, already names the hand above the board.
          hidden={decided && !!hand?.result && !!myPlayer?.won}
        />
      ),
    underSize: BEST_HAND_ROW,
    cardsSize: cardSpot(cardSize, 2),
    dockSize: PANEL_SIZE,
  };
  if (!view) {
    return (
      // The empty table, so the real one fills in where it stands.
      <OvalTable {...layout} status={<StatusLine>Joining table</StatusLine>} />
    );
  }

  const me = mySeat === null ? null : view.seats[mySeat];
  const myShare =
    view.phase === "results" && hand?.result
      ? hand.players.find((p) => p.seat === mySeat)?.won
      : null;
  // A split pot reads as one, not as a win. The whole pot you take, as your score climbs by it: your bets came off as you made them.
  const myWin =
    !decided || (hand?.result?.winners.length ?? 0) > 1 ? null : myShare;
  // Rose whenever the hand cost you chips, folded or not; everyone starts each hand at STARTING_STACK.
  const myLoss =
    decided &&
    !!hand?.result &&
    !!myPlayer &&
    !myShare &&
    myPlayer.stack < STARTING_STACK;
  const winningHand = decided ? winningHandText(view, mySeat) : null;
  const turnSeat = turn === null ? null : view.seats[turn];

  // One card at a time, starting left of the button.
  const dealt = hand?.players.map((p) => p.seat) ?? [];
  const firstDealt = hand
    ? Math.max(
        0,
        dealt.findIndex((s) => s > hand.button),
      )
    : 0;
  const dealDelay = (seat: number) => (cardIndex: number) => {
    const position =
      (dealt.indexOf(seat) - firstDealt + dealt.length) % dealt.length;
    return (
      BLINDS_LEAD_MS + (cardIndex * dealt.length + position) * DEAL_STAGGER_MS
    );
  };

  const netOf = (seat: number) => {
    const net = view.seats[seat]?.net ?? 0;
    const player = hand?.players.find((p) => p.seat === seat);
    if (!player) return net;
    return liveNet({
      net,
      settled: view.phase === "results",
      stack: player.stack,
      shownStack: payout.asPaid(player).stack - potChips.returning(seat),
    });
  };

  return (
    <DealProvider live={live} snapshot={view}>
      <OvalTable
        {...layout}
        titleAction={<SoundToggle />}
        headerRight={
          me && (
            <YourSeat
              net={netOf(mySeat!)}
              hold={false}
              leaving={me.leaving}
              stand={stand}
            />
          )
        }
        status={
          // Rises with the lifted winning board cards (6px plus their ring), keeping the gap even.
          <div
            className={cn(
              "flex flex-col items-center gap-3 transition-[padding] duration-300",
              boardLit && "md:pb-2",
            )}
          >
            <StatusLine
              detail={
                live && !notice
                  ? (winningHand ?? preActionNote(preAction.pre))
                  : null
              }
              leading={
                !notice &&
                live &&
                turnSeat && (
                  <OccupantAvatar occupant={turnSeat.occupant} size="md" />
                )
              }
              deadline={live && turn !== null ? deadline : null}
              duration={HOLDEM_TURN_MS}
              tone={
                !live || notice ? null : myWin ? "win" : myLoss ? "loss" : null
              }
              fadeKey={live && !notice && myWin ? `won-${handKey}` : undefined}
            >
              {notice ? (
                TABLE_NOTICES[notice]
              ) : live && myWin ? (
                <>
                  You won <CountUp to={myWin} still={!payout.animated} />
                </>
              ) : live && showingDown ? (
                "Showdown"
              ) : (
                statusText({ ...view, turn }, mySeat, live)
              )}
            </StatusLine>
          </div>
        }
        centerSeat={mySeat}
        holdSeats={handKey ?? false}
        dock={
          me ? (
            <ControlPanel>
              {isMyTurn && hand?.legal && !preAction.playing ? (
                <BettingControls
                  // A fresh amount for each decision.
                  key={`${handKey}-${hand.street}-${hand.currentBet}`}
                  hand={hand}
                  legal={hand.legal}
                  act={act}
                />
              ) : (
                <IdleControls
                  picker={
                    preAction.open || preAction.playing ? preAction : null
                  }
                  // Out of the hand it stays Bet: nothing to raise.
                  betInto={
                    !!hand?.players.some(
                      (p) => p.seat === mySeat && !p.folded,
                    ) &&
                    hand.phase === "betting" &&
                    hand.currentBet > 0
                  }
                />
              )}
            </ControlPanel>
          ) : null
        }
        players={view.seats.flatMap((seat, i) => {
          if (!seat) return [];
          const dealtIn = hand?.players.find((p) => p.seat === i);
          const player = dealtIn ? payout.asPaid(dealtIn) : null;
          const mine = i === mySeat;
          const active = turn === i;
          const waiting = turn !== null && !active;
          // With the "wins" line, as it comes up.
          const won = decided && !!dealtIn?.won;
          const lost = decided && !!player && !won;
          // The hand's result under the avatar, as at blackjack: a win once its chips land, a loss as the seat dims.
          // A winner's pill is what they take, as their score climbs by it; a loser's, what the hand cost.
          const handNet =
            !settledHand || !dealtIn
              ? 0
              : dealtIn.won
                ? dealtIn.won
                : dealtIn.stack - STARTING_STACK;
          const resultShown =
            handNet !== 0 && (handNet > 0 ? won && payout.paid : lost);
          // Out of the hand: as at blackjack, the cards fade and the avatar dims, not the whole seat.
          const out = !!player?.folded || lost;
          const dimmedReason = seat.leaving
            ? "Leaving after this hand"
            : hand && !player
              ? "Joins next hand"
              : player?.folded
                ? "Folded"
                : lost
                  ? "Lost the hand"
                  : null;
          const bubble = bubbles.get(i);
          const said = chatBubbles.get(seat.occupant.userId);
          return [
            {
              key: seat.occupant.userId,
              seat: i,
              cards: (
                <PlayerSpot dimmed={!!dimmedReason && !out}>
                  <HoleCards
                    seat={i}
                    player={player}
                    handKey={handKey}
                    size={cardSize}
                    shaded={waiting && !out}
                    faded={out}
                    glow={active && live && !!player && !player.folded}
                    spotlight={spotlight}
                    dealDelayMs={dealDelay(i)}
                  />
                </PlayerSpot>
              ),
              // Bright even after a fold: those chips are still in play.
              bet: (
                <StreetBet seat={i} {...potChips.betOf(i)}>
                  {player?.allIn && (
                    <AllInPlaque key={handKey} size={cardSize} />
                  )}
                </StreetBet>
              ),
              marker: hand?.button === i && <DealerButton key={handKey} />,
              avatar: (
                // Phones: room for the up/down hung under the avatar.
                <div className="max-md:mb-7">
                  <PlayerAvatar
                    occupant={seat.occupant}
                    isYou={mine}
                    net={netOf(i)}
                    active={active}
                    dimmedReason={dimmedReason}
                    waiting={waiting}
                    joining={bubble?.text === JOINED}
                    won={won}
                    result={
                      resultShown && <NetAmount net={handNet} mine={mine} />
                    }
                    bubble={
                      // A game call takes the spot over a chat line.
                      bubble ? (
                        <ActionBubble
                          key={bubble.id}
                          text={bubble.text}
                          ms={bubble.ms}
                        />
                      ) : (
                        said && (
                          <ChatBubble
                            key={said.line.id}
                            text={said.line.text}
                            ms={said.ms}
                          />
                        )
                      )
                    }
                  />
                </div>
              ),
            },
          ];
        })}
      />
      {potChips.layer}
      {payout.layer}
      {mucking}
    </DealProvider>
  );
}

/** Under the status while a move is set, so it isn't forgotten. */
function preActionNote(pre: PreAction | null) {
  if (!pre) return null;
  if (pre.kind === "any") return "Call any is set";
  if (pre.kind === "checkFold") return "Check/fold is set";
  return pre.amount ? `Call ${pre.amount} is set` : "Check is set";
}

/** The hand that won; a win by folds shows your own hand only to you, since nobody else saw it. */
function winningHandText(
  { hand, phase }: HoldemTableView,
  mySeat: number | null,
) {
  if (phase !== "results" || !hand?.result) return null;
  const { winners, showdown } = hand.result;
  if (!showdown && !winners.includes(mySeat ?? -1)) return null;
  const winner = hand.players.find((p) => p.seat === winners[0]);
  const name = winner?.handName;
  if (!name) return null;
  // Only when it decided the pot; a split pot was a tie.
  const others = hand.players.flatMap((p) =>
    p.bestCards && !winners.includes(p.seat) ? [p.bestCards] : [],
  );
  const kicker =
    winners.length === 1 && winner.bestCards
      ? decidingKicker(winner.bestCards, others)
      : null;
  return `with ${withHand(name)}${kicker ? `, ${kicker}` : ""}`;
}

function CountUp({ to, still }: { to: number; still: boolean }) {
  return useCountUp(to, still);
}

function statusText(
  { hand, phase, seats, turn }: HoldemTableView,
  mySeat: number | null,
  live: boolean,
) {
  if (!live) return "Reconnecting…";
  const nameOf = (seat: number) =>
    truncateName(seats[seat]?.occupant.displayName ?? "");
  if (phase === "waiting") {
    const ready = seats.filter((s) => s && !s.leaving).length;
    return ready < HOLDEM_MIN_PLAYERS ? "Waiting for players" : "Dealing";
  }
  if (phase === "results" && hand?.result) {
    const { winners } = hand.result;
    if (winners.length > 1) return "Split pot";
    const won = hand.players.find((p) => p.seat === winners[0])?.won;
    return `${nameOf(winners[0])} wins ${won}`;
  }
  if (turn !== null)
    return turn === mySeat ? "Your turn" : `${nameOf(turn)}'s turn`;
  return hand?.runOut ? "All-in" : "";
}

/** The winning five at a showdown, every winner's in a split pot; none when everyone else folded. */
function showdownSpotlight(view: HoldemTableView | null): Spotlight {
  const hand = view?.hand;
  if (view?.phase !== "results" || !hand?.result) return null;
  const winners = hand.players.filter((p) =>
    hand.result!.winners.includes(p.seat),
  );
  const cards = winners.flatMap((p) => p.bestCards ?? []);
  if (!cards.length) return null;
  return { cards: new Set(cards.map(cardKey)) };
}
