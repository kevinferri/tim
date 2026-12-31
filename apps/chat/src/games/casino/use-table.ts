"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  SeatOccupant,
  TableClosingPayload,
  TableErrorPayload,
  TableGame,
  TableRef,
  TableSitPayload,
} from "@tim/casino";
import { useSocketContext } from "@/components/socket/socket-provider";
import { SocketEvent, useSocketHandler } from "@/components/socket/use-socket";
import { useSelf } from "@/components/auth/self-provider";
import { useToast } from "@/components/ui/use-toast";
import {
  initialPresence,
  nextPresence,
  type PresenceEvent,
  type PresenceNotice,
  type PresenceState,
} from "./table-presence";

// Fallback for an action the server never answered, so the controls can't stay locked.
const ACTION_TIMEOUT_MS = 3000;

/** Shown on the table in place of its status (short: the status line is one line); the app's own toasts cover the connection itself. */
export const TABLE_NOTICES = {
  restarting: "Table restarting",
  restarted: "Table restarted",
  disconnected: "You were disconnected",
} satisfies Record<NonNullable<PresenceNotice>, string>;
export type TableNotice = keyof typeof TABLE_NOTICES;

// How long a seat-lost notice holds the status before the table's own comes back.
const NOTICE_MS = 6_000;

type TableViewBase = {
  circleId: string;
  game: TableGame;
  serverId: string;
  msLeft: number | null;
  phase: string;
  turn: unknown;
  seats: ({ occupant: SeatOccupant; leaving: boolean } | null)[];
};

export type TableStatus = "joining" | "live" | "reconnecting" | "off";

/** Watches one live table: snapshots, reconnects, errors, and intents. */
export function useTable<View extends TableViewBase, Action>(
  ref: TableRef,
  /** Shows your actions before the server answers; leave out to wait for it. Must be stable. */
  prediction?: {
    /** The table as your action will leave it; null to wait for the server. */
    predict: (view: View, mySeat: number, action: Action) => View | null;
    /** Whether the server's table is the one predicted. */
    confirms: (predicted: View, next: View, mySeat: number) => boolean;
  },
) {
  const { circleId, game } = ref;
  const { socket } = useSocketContext();
  const self = useSelf();
  const { toast } = useToast();
  const [view, setView] = useState<View | null>(null);
  const [status, setStatus] = useState<TableStatus>("joining");
  // performance.now() deadline for view.msLeft, so countdowns don't depend on clock skew.
  const [deadline, setDeadline] = useState<number | null>(null);

  // One action in flight at a time: a double tap or a bet racing the auto-bet sends only once.
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  // What my last action can change; another player's move leaves it alone, so it doesn't unlock.
  const actedOn = useRef<string | null>(null);
  // The action whose predicted result is showing, and that result.
  const predicted = useRef<{ action: Action; view: View } | null>(null);
  // A snapshot that undid a prediction, and the server's table before it.
  const [corrected, setCorrected] = useState<{ view: View; from: View } | null>(
    null,
  );
  const settle = useCallback(() => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
    predicted.current = null;
  }, []);
  useEffect(() => settle, [settle]);

  const [notice, setNotice] = useState<TableNotice | null>(null);
  // The last snapshot before a restart, so the game can say what happened to your bet.
  const [restartedFrom, setRestartedFrom] = useState<View | null>(null);
  const lastView = useRef<View | null>(null);
  const lastDeadline = useRef<number | null>(null);

  const show = useCallback((next: View | null, deadline: number | null) => {
    setView(next);
    setDeadline(deadline);
  }, []);
  /** Shows what the action does to the last snapshot, until the server answers; false if that can't be told. */
  const showPredicted = useCallback(
    (action: Action) => {
      const from = lastView.current;
      const seat =
        from?.seats.findIndex((s) => s?.occupant.userId === self.id) ?? -1;
      const next =
        from && seat !== -1 ? prediction?.predict(from, seat, action) : null;
      if (!next) return false;
      predicted.current = { action, view: next };
      show(next, next.msLeft === null ? null : performance.now() + next.msLeft);
      return true;
    },
    [prediction, self.id, show],
  );
  /** The action didn't go through: back to the server's table. */
  const abandon = useCallback(() => {
    const last = lastView.current;
    if (predicted.current && last) {
      setCorrected({ view: last, from: last });
      show(last, lastDeadline.current);
    }
    settle();
  }, [settle, show]);

  const presence = useRef<PresenceState>(initialPresence);
  // Stable, so the watch effect below doesn't re-run because of it.
  const onPresence = useCallback((event: PresenceEvent) => {
    const { state, notice } = nextPresence(presence.current, event);
    presence.current = state;
    // Called before lastView takes the new snapshot, so this is the table as it was before the restart.
    if (notice === "restarted") setRestartedFrom(lastView.current);
    setNotice(state.shown);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => onPresence({ type: "expire" }), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice, onPresence]);

  const isThisTable = (p: { circleId: string; game: string }) =>
    p.circleId === circleId && p.game === game;

  useEffect(() => {
    const watch = () =>
      socket.emit(SocketEvent.TableWatch, { circleId, game } as TableRef);
    const onConnect = () => watch();
    const onDisconnect = () => {
      abandon();
      onPresence({ type: "disconnect" });
      setStatus((s) => (s === "off" ? s : "reconnecting"));
    };

    // Every reconnect is a new server connection, so watch again on each one.
    if (socket.connected) watch();
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.emit(SocketEvent.TableUnwatch, { circleId, game } as TableRef);
    };
  }, [socket, circleId, game, onPresence, abandon]);

  useSocketHandler<View>(SocketEvent.TableState, (next) => {
    if (!isThisTable(next)) return;
    const mine = next.seats.find((s) => s?.occupant.userId === self.id);
    const key = JSON.stringify([mine, next.phase, next.turn]);
    if (key !== actedOn.current) {
      // Not what I predicted, e.g. my clock ran out first.
      const shown = predicted.current?.view;
      const from = lastView.current;
      const seat = next.seats.findIndex((s) => s?.occupant.userId === self.id);
      if (shown && from && !prediction?.confirms(shown, next, seat))
        setCorrected({ view: next, from });
      settle();
    }
    actedOn.current = key;
    onPresence({
      type: "state",
      serverId: next.serverId,
      seated: !!mine,
      leaving: !!mine?.leaving,
    });

    lastView.current = next;
    lastDeadline.current =
      next.msLeft === null ? null : performance.now() + next.msLeft;
    // Sent before the server got my action (someone sat down, say): keep my move on top of it.
    if (!predicted.current || !showPredicted(predicted.current.action)) {
      predicted.current = null;
      show(next, lastDeadline.current);
    }
    setStatus("live");
  });

  useSocketHandler<TableErrorPayload>(SocketEvent.TableError, (payload) => {
    if (!isThisTable(payload)) return;
    if (payload.action) abandon();
    // Someone else's business (a chat line, say) leaves a move being shown alone.
    else if (!predicted.current) settle();
    if (payload.code === "game_off") return setStatus("off");
    toast({ title: payload.message, variant: "quiet-destructive" });
  });

  useSocketHandler<TableClosingPayload>(SocketEvent.TableClosing, (payload) => {
    if (!isThisTable(payload)) return;
    onPresence({ type: "closing" });
  });

  const sit = useCallback(
    // No seat = the server picks the first free one.
    (seat?: number) =>
      socket.emit(SocketEvent.TableSit, {
        circleId,
        game,
        seat,
      } as TableSitPayload),
    [socket, circleId, game],
  );

  const stand = useCallback(() => {
    onPresence({ type: "stand" });
    socket.emit(SocketEvent.TableStand, { circleId, game } as TableRef);
  }, [socket, circleId, game, onPresence]);

  const act = useCallback(
    (action: Action) => {
      if (pending.current || predicted.current) return;
      socket.emit(SocketEvent.TableAction, { circleId, game, action });
      // A shown move has no controls to unlock, and undoing it early would play it twice when a slow answer comes.
      if (!showPredicted(action))
        pending.current = setTimeout(settle, ACTION_TIMEOUT_MS);
    },
    [socket, circleId, game, settle, showPredicted],
  );

  const mySeat = view
    ? view.seats.findIndex((s) => s?.occupant.userId === self.id)
    : -1;

  return {
    view,
    status,
    deadline,
    /** Set when this view undoes a move shown early: the server's table before it, to tell what really happened. */
    correctedFrom: view && view === corrected?.view ? corrected.from : null,
    notice,
    restartedFrom: notice === "restarted" ? restartedFrom : null,
    mySeat: mySeat === -1 ? null : mySeat,
    selfId: self.id,
    sit,
    stand,
    act,
  };
}
