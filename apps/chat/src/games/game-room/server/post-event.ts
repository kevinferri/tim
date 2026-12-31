import type { GameEvent } from "@tim/game-events";
import type { Tx } from "./notify";

/**
 * Saves a game event to its circle's default topic as the player, inside the caller's transaction.
 * Returns the message's id for the browser to pass to usePostedGameEvent, or null if the circle has no such topic.
 */
export async function postGameEvent(
  tx: Tx,
  { userId, event }: { userId: string; event: GameEvent },
): Promise<string | null> {
  const circle = await tx.circle.findUnique({
    where: { id: event.circleId },
    select: { defaultTopicId: true },
  });
  if (!circle?.defaultTopicId) return null;

  const message = await tx.message.create({
    data: { userId, topicId: circle.defaultTopicId, gameEvent: event },
    select: { id: true },
  });
  return message.id;
}
