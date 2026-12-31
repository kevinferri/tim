import { beforeEach, describe, expect, it } from "vitest";
import { SocketEvent } from "@tim/socket-types";
import { GameEvent } from "@tim/game-events";
import { writeMessage } from "../db/messages";
import { pgClient, resetDb } from "../test/db";
import { createMockServer, createMockSocket } from "../test/socket-mocks";
import { handleGameEventPosted } from "./game-events";

beforeEach(resetDb);

async function createUser() {
  const id = crypto.randomUUID();
  await pgClient("users").insert({
    id,
    googleId: `google-${id}`,
    displayName: "Test",
  });
  return id;
}

async function createCircle(userId: string) {
  const id = crypto.randomUUID();
  await pgClient("circles").insert({ id, name: "Circle", userId });
  return id;
}

async function createTopic(userId: string, circleId: string) {
  const id = crypto.randomUUID();
  await pgClient("topics").insert({ id, name: "General", userId, circleId });
  return id;
}

async function setup() {
  const userId = await createUser();
  const circleId = await createCircle(userId);
  const topicId = await createTopic(userId, circleId);
  const gameEvent: GameEvent = {
    type: "finished",
    game: "wordsmith",
    circleId,
    gameDate: "2026-12-30",
    solved: true,
    scores: [["hit", "hit", "hit", "hit", "hit"]],
  };
  const post = (event?: GameEvent) =>
    writeMessage({
      userId,
      topicId,
      text: "",
      mediaUrl: null,
      gameEvent: event,
    });
  return { userId, circleId, topicId, gameEvent, post };
}

async function ping(userId: string, payload: unknown, rooms: string[]) {
  const socket = createMockSocket({ id: userId });
  rooms.forEach((id) => socket.rooms.add(`circle::${id}`));
  const server = createMockServer();
  handleGameEventPosted({ socket: socket as any, server: server as any });
  await socket.trigger(SocketEvent.GameEventPosted, payload);
  return server;
}

describe("handleGameEventPosted", () => {
  it("ignores an old message, so it can't be replayed", async () => {
    const { userId, circleId, gameEvent, post } = await setup();
    const { id: messageId } = await post(gameEvent);
    await pgClient("messages")
      .where({ id: messageId })
      .update({ createdAt: new Date(Date.now() - 2 * 60 * 1000) });

    const server = await ping(userId, { circleId, messageId }, [circleId]);
    expect(server.emit).not.toHaveBeenCalled();
  });

  it("broadcasts the saved message to its circle", async () => {
    const { userId, circleId, topicId, gameEvent, post } = await setup();
    const { id: messageId } = await post(gameEvent);

    const server = await ping(userId, { circleId, messageId }, [circleId]);

    expect(server.to).toHaveBeenCalledWith(`circle::${circleId}`);
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.SendMessage,
      expect.objectContaining({
        id: messageId,
        circleId,
        topicId,
        gameEvent,
        text: "",
        sentBy: expect.objectContaining({ id: userId }),
      }),
    );
  });

  it("ignores someone else's message, a plain one, another circle's, and bad ids", async () => {
    const { userId, circleId, gameEvent, post } = await setup();
    const other = await createUser();
    const otherCircle = await createCircle(userId);
    const event = await post(gameEvent);
    const plain = await post();

    const servers = [
      await ping(other, { circleId, messageId: event.id }, [circleId]),
      await ping(userId, { circleId, messageId: plain.id }, [circleId]),
      await ping(userId, { circleId: otherCircle, messageId: event.id }, [
        otherCircle,
      ]),
      await ping(userId, { circleId, messageId: event.id }, []),
      await ping(userId, { circleId, messageId: 1 }, [circleId]),
      await ping(userId, undefined, [circleId]),
    ];

    for (const server of servers) expect(server.emit).not.toHaveBeenCalled();
  });
});
