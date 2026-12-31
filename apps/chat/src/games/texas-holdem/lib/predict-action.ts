import {
  HOLDEM_TURN_MS,
  type HoldemPlayerView,
  type HoldemTableAction,
  type HoldemTableView,
} from "@tim/casino";

/** The table as it will look once the server applies your action, to show it at once; null if it isn't your turn or the move isn't legal. */
export function predictAction(
  view: HoldemTableView,
  seat: number,
  action: HoldemTableAction,
): HoldemTableView | null {
  const { hand } = view;
  const me = hand?.players.find((p) => p.seat === seat);
  if (!hand?.legal || !me || view.turn !== seat) return null;
  const { legal } = hand;

  const bet = (added: number): HoldemPlayerView => ({
    ...me,
    stack: me.stack - added,
    streetBet: me.streetBet + added,
    allIn: added === me.stack,
    acted: true,
  });
  let mine: HoldemPlayerView;
  let { currentBet } = hand;
  switch (action.type) {
    case "fold":
      mine = { ...me, folded: true, acted: true, handName: null };
      break;
    case "check":
      if (!legal.check) return null;
      mine = { ...me, acted: true };
      break;
    case "call":
      if (legal.call === null) return null;
      mine = bet(legal.call);
      break;
    case "bet":
    case "raise": {
      const range = legal[action.type];
      if (!range || action.amount < range.min || action.amount > range.max)
        return null;
      mine = bet(action.amount - me.streetBet);
      currentBet = action.amount;
      break;
    }
  }

  const raised = currentBet > hand.currentBet;
  const players = hand.players.map((p) =>
    p.seat === seat ? mine : raised ? { ...p, acted: false } : p,
  );
  const at = players.indexOf(mine);
  const next =
    players.filter((p) => !p.folded).length > 1
      ? [...players.slice(at + 1), ...players.slice(0, at)].find(
          (p) =>
            !p.folded && !p.allIn && (!p.acted || p.streetBet < currentBet),
        )
      : undefined;
  const turn = next?.seat ?? null;
  return {
    ...view,
    turn,
    msLeft: turn === null ? null : HOLDEM_TURN_MS,
    hand: {
      ...hand,
      // Collecting the bets, the next card and any result are left to the server.
      phase: turn === null ? "street-over" : "betting",
      turn,
      legal: null,
      currentBet,
      players,
    },
  };
}

/** Whether the server's table has your move as predicted: not if, say, your clock ran out first and it checked or folded you. */
export function confirmsAction(
  predicted: HoldemTableView,
  next: HoldemTableView,
  seat: number,
) {
  const shown = predicted.hand?.players.find((p) => p.seat === seat);
  const mine = next.hand?.players.find((p) => p.seat === seat);
  return (
    !!shown &&
    !!mine &&
    predicted.turn === next.turn &&
    shown.folded === mine.folded &&
    shown.stack === mine.stack
  );
}

/** For useTable. */
export const PREDICTION = { predict: predictAction, confirms: confirmsAction };
