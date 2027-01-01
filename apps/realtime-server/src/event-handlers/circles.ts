import { SocketEvent, HandlerArgs } from "./main";
import { RoomType, toRoomKey } from "./rooms";
import { evictFromCircle } from "../lib/evict-from-circle";

export function handleUpsertedCircle({ socket, server }: HandlerArgs) {
  socket.on(SocketEvent.UpsertedCircle, async (payload) => {
    const members = [...new Set([...payload.prevMembers, ...payload.members])];

    members.forEach((userId: string) => {
      const roomKey = toRoomKey({
        id: userId,
        roomType: RoomType.User,
      });

      server.to(roomKey).emit(SocketEvent.UpsertedCircle, payload);
    });

    const removed = members.filter((id) => !payload.members.includes(id));
    await Promise.all(
      removed.map((userId: string) =>
        evictFromCircle({ server, circleId: payload.id, userId }),
      ),
    );
  });
}

export function handleDeletedCircle({ socket, server }: HandlerArgs) {
  socket.on(SocketEvent.DeletedCircle, async (payload) => {
    payload.members.forEach((userId: string) => {
      const roomKey = toRoomKey({
        id: userId,
        roomType: RoomType.User,
      });

      server.to(roomKey).emit(SocketEvent.DeletedCircle, payload);
    });
  });
}
