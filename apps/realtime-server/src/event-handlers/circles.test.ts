import { beforeEach, describe, it, expect, vi } from "vitest";
import { createMockSocket, createMockServer } from "../test/socket-mocks";
import { handleUpsertedCircle, handleDeletedCircle } from "./circles";
import { SocketEvent } from "@tim/socket-types";
import { isUserInCircle } from "../db/circles";
import { evictFromCircle } from "../lib/evict-from-circle";

vi.mock("../db/circles", () => ({ isUserInCircle: vi.fn() }));
vi.mock("../lib/evict-from-circle", () => ({ evictFromCircle: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("handleUpsertedCircle", () => {
  it("emits to the deduped union of prevMembers and members", async () => {
    const socket = createMockSocket();
    const server = createMockServer();
    handleUpsertedCircle({ socket: socket as any, server: server as any });

    const payload = {
      id: "c1",
      prevMembers: ["u1", "u2"],
      members: ["u2", "u3"],
    };
    await socket.trigger(SocketEvent.UpsertedCircle, payload);

    expect(server.to).toHaveBeenCalledTimes(3);
    expect(server.to).toHaveBeenCalledWith("user::u1");
    expect(server.to).toHaveBeenCalledWith("user::u2");
    expect(server.to).toHaveBeenCalledWith("user::u3");
    expect(server.emit).toHaveBeenCalledTimes(3);
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.UpsertedCircle,
      payload,
    );
    expect(evictFromCircle).toHaveBeenCalledTimes(1);
    expect(evictFromCircle).toHaveBeenCalledWith({
      server,
      circleId: "c1",
      userId: "u1",
    });
  });
});

describe("handleUpsertedCircle removals", () => {
  const payload = { id: "c1", prevMembers: ["u1", "u2"], members: ["u2"] };

  async function send() {
    const socket = createMockSocket();
    const server = createMockServer();
    handleUpsertedCircle({ socket: socket as any, server: server as any });
    await socket.trigger(SocketEvent.UpsertedCircle, payload);
    return server;
  }

  it("doesn't tell or evict someone who is still a member", async () => {
    vi.mocked(isUserInCircle).mockResolvedValueOnce(true);
    const server = await send();

    expect(server.to.mock.calls).toEqual([["user::u2"]]);
    expect(evictFromCircle).not.toHaveBeenCalled();
  });

  it("still tells current members when the check fails, without throwing", async () => {
    vi.mocked(isUserInCircle).mockRejectedValueOnce(new Error("db down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const server = await send();

    expect(server.to.mock.calls).toEqual([["user::u2"]]);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

describe("handleDeletedCircle", () => {
  it("emits to every member's user room", async () => {
    const socket = createMockSocket();
    const server = createMockServer();
    handleDeletedCircle({ socket: socket as any, server: server as any });

    const payload = { members: ["u1", "u2"] };
    await socket.trigger(SocketEvent.DeletedCircle, payload);

    expect(server.to).toHaveBeenCalledWith("user::u1");
    expect(server.to).toHaveBeenCalledWith("user::u2");
    expect(server.emit).toHaveBeenCalledTimes(2);
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.DeletedCircle,
      payload,
    );
  });
});
