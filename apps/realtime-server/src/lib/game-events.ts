import { GameEvent } from "@tim/game-events";
import { SocketEvent } from "@tim/socket-types";
import { getDefaultTopicId } from "../db/circles";
import { writeMessage } from "../db/messages";
import { RoomType, toRoomKey } from "../event-handlers/rooms";
import { AppServer, SocketUser } from "./socket";

/** Posts a game event to its circle's default topic as the player; does nothing if there's no such topic. */
export async function postGameEvent({
  server,
  user,
  event,
}: {
  server: AppServer;
  user: SocketUser;
  event: GameEvent;
}) {
  const { circleId } = event;
  const topicId = await getDefaultTopicId({ circleId });
  if (!topicId) return;

  const saved = await writeMessage({
    userId: user.id,
    topicId,
    // No text: the chat app draws the whole message from gameEvent.
    text: "",
    mediaUrl: null,
    gameEvent: event,
  });
  server
    .to(toRoomKey({ id: circleId, roomType: RoomType.Circle }))
    .emit(SocketEvent.SendMessage, {
      ...saved,
      circleId,
      text: "",
      sentBy: user,
      highlights: [],
    });
}
