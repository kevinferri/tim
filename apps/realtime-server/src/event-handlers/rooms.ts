import { RoomType } from "@tim/socket-types";
import { getTopicIdsForCircle, isUserInCircle } from "../db/circles";
import { getParentCircleIdForTopic, isUserInTopic } from "../db/topics";
import { SocketEvent, HandlerArgs } from "./main";
import { markTopicRead } from "../db/topic-read-state";
import { ActiveUserState, AppSocket } from "../lib/socket";

export { RoomType };

const ROOM_KEY_INDICATOR = "::";

// A user connected from more than one socket (multiple tabs/devices) has
// more than one socket in the same room, which would otherwise surface as
// that user appearing twice in a single room's active-user list. Merges
// rather than picking one arbitrarily (last-write-wins on fetchSockets()'s
// order would make presence flicker depending on which tab connected last):
// idle only counts once every one of the user's sockets is idle, and typing
// counts as soon as any one of them is.
function mergeActiveUserState(
  a: ActiveUserState,
  b: ActiveUserState,
): ActiveUserState {
  return {
    isIdle: a.isIdle && b.isIdle,
    isTyping: a.isTyping || b.isTyping,
  };
}

function dedupeUsersById<T extends { id: string; state: ActiveUserState }>(
  users: T[],
): T[] {
  const byId = new Map<string, T>();

  for (const user of users) {
    const existing = byId.get(user.id);

    byId.set(
      user.id,
      existing
        ? { ...user, state: mergeActiveUserState(existing.state, user.state) }
        : user,
    );
  }

  return [...byId.values()];
}

export function toRoomKey({
  id,
  roomType,
}: {
  id: string;
  roomType: RoomType;
}) {
  return `${roomType}${ROOM_KEY_INDICATOR}${id}`;
}

// Splits on the first occurrence only, so an id that happens to contain
// the separator still round-trips correctly (roomType itself never does).
export function parseRoomKey(roomKey: string): {
  roomType: RoomType;
  id: string;
} {
  const separatorIndex = roomKey.indexOf(ROOM_KEY_INDICATOR);
  return {
    roomType: roomKey.slice(0, separatorIndex) as RoomType,
    id: roomKey.slice(separatorIndex + ROOM_KEY_INDICATOR.length),
  };
}

export function getRoomKeyOrFail({
  id,
  roomType,
  socket,
}: {
  socket: AppSocket;
  id: string;
  roomType: RoomType;
}) {
  const roomKey = toRoomKey({
    id,
    roomType,
  });

  if (socket.rooms.has(roomKey)) {
    return roomKey;
  }

  return false;
}

// Registers a handler for `event` that first verifies the acting socket is
// in the room derived from `getId(payload)`/`roomType`, bailing out silently
// otherwise -- the authorization pattern most handlers in this directory need.
export function registerRoomEvent<P = any>({
  socket,
  server,
  event,
  roomType,
  getId,
  handler,
}: HandlerArgs & {
  event: SocketEvent;
  roomType: RoomType;
  getId: (payload: P) => string;
  handler: (
    args: HandlerArgs & { payload: P; roomKey: string },
  ) => void | Promise<void>;
}) {
  socket.on(event, async (payload: P) => {
    const roomKey = getRoomKeyOrFail({
      socket,
      id: getId(payload),
      roomType,
    });

    if (!roomKey) return;

    await handler({ socket, server, payload, roomKey });
  });
}

async function canJoinRoom({
  id,
  roomType,
  socket,
}: {
  id: string;
  roomType: RoomType;
  socket: AppSocket;
}) {
  if (roomType === RoomType.Topic) {
    return await isUserInTopic({ userId: socket.data.user.id, topicId: id });
  }

  if (roomType === RoomType.Circle) {
    return await isUserInCircle({ userId: socket.data.user.id, circleId: id });
  }

  if (roomType === RoomType.User) {
    return socket.data.user.id === id;
  }

  return false;
}

const roomOpQueues = new WeakMap<AppSocket, Promise<void>>();

// Join awaits an auth check, so without this a leave sent right after it would be handled first and briefly drop the user from presence.
export function enqueueRoomOp(socket: AppSocket, op: () => Promise<void>) {
  const next = (roomOpQueues.get(socket) ?? Promise.resolve())
    .then(op)
    .catch((err) => console.error("Room op failed", err));
  roomOpQueues.set(socket, next);
  return next;
}

export function handleJoinRoom({ socket, server }: HandlerArgs) {
  socket.on(
    SocketEvent.JoinRoom,
    (payload: { id: string; roomType: RoomType }) =>
      enqueueRoomOp(socket, async () => {
        if (!payload.id || !payload.roomType) return;

        const { id, roomType } = payload;
        const canJoin = await canJoinRoom({
          id,
          roomType,
          socket,
        });

        if (!canJoin) return;

        const roomKey = toRoomKey({ id, roomType });
        socket.join(roomKey);

        if (roomType === RoomType.Topic) {
          // Not marked read here: useRoomResyncOnConnect re-joins on every reconnect (sleep/wake, deploys), which would clear unread the user never saw.
          await emitUserChangeInTopic({ server, socket, topicId: id });
        }

        if (roomType === RoomType.Circle) {
          await emitUserJoinedCircle({ server, socket, circleId: id });
        }
      }),
  );
}

export function handleLeaveRoom({ socket, server }: HandlerArgs) {
  socket.on(SocketEvent.LeaveRoom, (payload) =>
    enqueueRoomOp(socket, async () => {
      if (!payload.id || !payload.roomType) return;

      const { id, roomType } = payload;
      const roomKey = toRoomKey({ id, roomType });

      // Someone just removed from the circle is already out; marking read would bring back the read state removal deleted.
      if (!socket.rooms.has(roomKey)) return;

      socket.leave(roomKey);

      if (roomType === RoomType.Topic) {
        await emitUserChangeInTopic({
          server,
          socket,
          topicId: id,
          markRead: true,
        });
      }

      if (roomType === RoomType.Circle) {
        server.to(roomKey).emit(SocketEvent.UserLeftCircle, {
          circleId: id,
        });
      }
    }),
  );
}

export async function emitUserChangeInTopic({
  server,
  socket,
  topicId,
  disconnectingSocketId,
  markRead,
}: HandlerArgs & {
  topicId: string;
  disconnectingSocketId?: string;
  markRead?: boolean;
}) {
  const topicKey = toRoomKey({ id: topicId, roomType: RoomType.Topic });
  const roomSockets = await server.in(topicKey).fetchSockets();

  // The "disconnecting" event fires before the socket actually leaves its
  // rooms, so fetchSockets() above still includes it -- exclude it here by
  // its own connection id (not the user id) so a user with another tab
  // still open in this topic keeps showing up, merged from their remaining
  // socket(s), instead of vanishing entirely.
  const activeUsers = dedupeUsersById(
    roomSockets
      .filter((roomSocket) => roomSocket.id !== disconnectingSocketId)
      .map(({ data }) => data.user),
  );

  const parentCircle = await getParentCircleIdForTopic({ topicId });

  if (parentCircle) {
    const circleKey = toRoomKey({
      id: parentCircle.id,
      roomType: RoomType.Circle,
    });

    server.to(circleKey).emit(SocketEvent.UserJoinedOrLeftTopic, {
      circleId: parentCircle.id,
      topicId,
      activeUsers,
    });
  }

  if (markRead) {
    try {
      await markTopicRead({ userId: socket.data.user.id, topicId });
    } catch (err) {
      console.error("Failed to mark topic read", err);
    }
  }
}

async function emitUserJoinedCircle({
  server,
  socket,
  circleId,
}: HandlerArgs & { circleId: string }) {
  const topicMap = {};
  const topicsInCircle = await getTopicIdsForCircle({ circleId });
  const userId = socket.data.user.id;

  await Promise.all(
    topicsInCircle.map(async ({ id }) => {
      const topicKey = toRoomKey({ id, roomType: RoomType.Topic });
      const socketsInTopic = await server.in(topicKey).fetchSockets();
      const activeUsers = dedupeUsersById(
        socketsInTopic.map(({ data }) => ({
          ...data.user,
          circleId,
        })),
      );

      topicMap[id] = {
        activeUsers,
        circleId,
      };
    }),
  );

  // Gives the joining user the state of all the topics within the circle
  const userKey = toRoomKey({ id: userId, roomType: RoomType.User });
  server.to(userKey).emit(SocketEvent.UserJoinedCircle, { topicMap });
}
