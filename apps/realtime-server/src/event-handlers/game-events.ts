import { getGameEventMessage } from "../db/messages";
import { broadcastGameEvent } from "../lib/game-events";
import { HandlerArgs, SocketEvent } from "./main";
import { RoomType, registerRoomEvent } from "./rooms";

type Payload = { circleId?: unknown; messageId?: unknown } | undefined;

// The chat app already saved the message; everything but its id is read back from the database, not trusted from the browser.
export function handleGameEventPosted({ socket, server }: HandlerArgs) {
  registerRoomEvent<Payload>({
    socket,
    server,
    event: SocketEvent.GameEventPosted,
    roomType: RoomType.Circle,
    getId: (payload) =>
      typeof payload?.circleId === "string" ? payload.circleId : "",
    handler: async ({ socket, server, payload }) => {
      const circleId = payload!.circleId as string;
      const messageId = payload!.messageId;
      if (typeof messageId !== "string") return;

      const user = socket.data.user;
      const message = await getGameEventMessage({
        messageId,
        userId: user.id,
        circleId,
      });
      if (message) broadcastGameEvent({ server, user, circleId, message });
    },
  });
}
