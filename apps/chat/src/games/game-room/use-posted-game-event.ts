"use client";

import { SocketEvent, useSocketEmit } from "@/components/socket/use-socket";

/** Call after the server saved a game event message so it shows up live in everyone's open tabs. */
export function usePostedGameEvent() {
  const { emit } = useSocketEmit<{ circleId: string; messageId: string }>(
    SocketEvent.GameEventPosted,
  );
  return (circleId: string, messageId: string) => emit({ circleId, messageId });
}
