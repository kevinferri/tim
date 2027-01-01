import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockServer, createMockSocket } from "../test/socket-mocks";

vi.mock("../db/circles", () => ({
  isUserInCircle: vi.fn(),
  getTopicIdsForCircle: vi.fn(),
}));
vi.mock("../db/topics", () => ({
  isUserInTopic: vi.fn(),
  getParentCircleIdForTopic: vi.fn(),
}));
vi.mock("../db/topic-read-state", () => ({ markTopicRead: vi.fn() }));

import { SocketEvent } from "@tim/socket-types";
import { getTopicIdsForCircle, isUserInCircle } from "../db/circles";
import { getParentCircleIdForTopic, isUserInTopic } from "../db/topics";
import { markTopicRead } from "../db/topic-read-state";
import { RoomType, handleJoinRoom } from "../event-handlers/rooms";
import { evictFromCircle } from "./evict-from-circle";

const registry = { removeSocketFromCircle: vi.fn() };

function setup(...sockets: ReturnType<typeof createMockSocket>[]) {
  const server = {
    ...createMockServer(),
    sockets: { sockets: new Map(sockets.map((s) => [s.id, s])) },
  };
  const evict = (userId: string) =>
    evictFromCircle({
      server: server as any,
      circleId: "c1",
      userId,
      registry,
    });
  return { server, evict };
}

function connect(userId: string, ...rooms: string[]) {
  const socket = createMockSocket({ id: userId });
  rooms.forEach((room) => socket.rooms.add(room));
  return socket;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isUserInCircle).mockResolvedValue(false);
  vi.mocked(getTopicIdsForCircle).mockResolvedValue([
    { id: "t1" },
    { id: "t2" },
  ] as any);
  vi.mocked(getParentCircleIdForTopic).mockResolvedValue({ id: "c1" } as any);
});

describe("evictFromCircle", () => {
  it("drops every one of the user's sockets from the circle, and only them", async () => {
    const tab1 = connect("ada", "user::ada", "circle::c1", "topic::t1");
    const tab2 = connect("ada", "circle::c1", "circle::c2", "topic::other");
    const bystander = connect("bob", "circle::c1", "topic::t1");
    const { server, evict } = setup(tab1, tab2, bystander);

    await evict("ada");

    expect([...tab1.rooms]).toEqual(["user::ada"]);
    expect([...tab2.rooms]).toEqual(["circle::c2", "topic::other"]);
    expect([...bystander.rooms]).toEqual(["circle::c1", "topic::t1"]);
    expect(registry.removeSocketFromCircle.mock.calls).toEqual([
      [tab1.id, "c1"],
      [tab2.id, "c1"],
    ]);
    // The rest of the circle sees them go.
    expect(server.emit).toHaveBeenCalledTimes(1);
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.UserJoinedOrLeftTopic,
      expect.objectContaining({ circleId: "c1", topicId: "t1" }),
    );
    expect(markTopicRead).not.toHaveBeenCalled();
  });

  it("leaves someone who is still a member alone", async () => {
    vi.mocked(isUserInCircle).mockResolvedValue(true);
    const socket = connect("ada", "circle::c1", "topic::t1");

    await setup(socket).evict("ada");

    expect(socket.leave).not.toHaveBeenCalled();
    expect(registry.removeSocketFromCircle).not.toHaveBeenCalled();
  });

  it("catches a join that passed its check just before the removal", async () => {
    let allowJoin!: (allowed: boolean) => void;
    vi.mocked(isUserInTopic).mockReturnValue(
      new Promise((resolve) => (allowJoin = resolve)),
    );
    const socket = connect("ada", "circle::c1");
    const { server, evict } = setup(socket);
    handleJoinRoom({ socket: socket as any, server: server as any });

    const join = socket.trigger(SocketEvent.JoinRoom, {
      id: "t1",
      roomType: RoomType.Topic,
    });
    const eviction = evict("ada");
    allowJoin(true);
    await Promise.all([join, eviction]);

    expect(socket.join).toHaveBeenCalledWith("topic::t1");
    expect([...socket.rooms]).toEqual([]);
  });
});
