import { SocketEvent, HandlerArgs } from "./main";
import { RoomType, toRoomKey } from "./rooms";
import { isUserInCircle } from "../db/circles";
import { evictFromCircle } from "../lib/evict-from-circle";

export function handleUpsertedCircle({ socket, server }: HandlerArgs) {
  socket.on(SocketEvent.UpsertedCircle, async (payload) => {
    const notify = (userId: string) =>
      server
        .to(toRoomKey({ id: userId, roomType: RoomType.User }))
        .emit(SocketEvent.UpsertedCircle, payload);

    const members = new Set<string>(payload.members);
    members.forEach(notify);

    const removed = new Set<string>(
      payload.prevMembers.filter((id: string) => !members.has(id)),
    );
    await Promise.all(
      [...removed].map(async (userId) => {
        try {
          // Their client goes Home on this, so a made-up removal must not reach someone who is still a member.
          if (await isUserInCircle({ userId, circleId: payload.id })) return;
          notify(userId);
          await evictFromCircle({ server, circleId: payload.id, userId });
        } catch (err) {
          console.error("Failed to handle a circle removal", err);
        }
      }),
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
