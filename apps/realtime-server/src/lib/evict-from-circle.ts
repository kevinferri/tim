import { casinoRegistry } from "../casino/registry";
import { getTopicIdsForCircle, isUserInCircle } from "../db/circles";
import { HandlerArgs } from "../event-handlers/main";
import {
  RoomType,
  emitUserChangeInTopic,
  enqueueRoomOp,
  toRoomKey,
} from "../event-handlers/rooms";

/** Drops all of a user's sockets from a circle's rooms and casino tables, unless the database says they're still a member. */
export async function evictFromCircle({
  server,
  circleId,
  userId,
  registry = casinoRegistry,
}: Pick<HandlerArgs, "server"> & {
  circleId: string;
  userId: string;
  registry?: Pick<typeof casinoRegistry, "removeSocketFromCircle">;
}) {
  // Not the user's room: joining that is up to their client.
  const sockets = [...server.sockets.sockets.values()].filter(
    ({ data }) => data.user?.id === userId,
  );

  await Promise.all(
    sockets.map((socket) =>
      // Queued so a join that passed its check just before the removal can't land after this.
      enqueueRoomOp(socket, async () => {
        if (await isUserInCircle({ userId, circleId })) return;

        registry.removeSocketFromCircle(socket.id, circleId);

        const topics = await getTopicIdsForCircle({ circleId });
        socket.leave(toRoomKey({ id: circleId, roomType: RoomType.Circle }));

        for (const { id: topicId } of topics) {
          const topicKey = toRoomKey({ id: topicId, roomType: RoomType.Topic });
          if (!socket.rooms.has(topicKey)) continue;
          socket.leave(topicKey);
          // Not marked read: removal already deleted their read state.
          await emitUserChangeInTopic({ server, socket, topicId });
        }
      }),
    ),
  );
}
