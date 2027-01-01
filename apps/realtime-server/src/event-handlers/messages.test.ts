import { beforeEach, describe, it, expect, vi } from "vitest";
import { createMockSocket, createMockServer } from "../test/socket-mocks";
import { encrypt } from "../lib/encryption";

vi.mock("../db/messages", () => ({
  writeMessage: vi.fn(),
  deleteMessage: vi.fn(),
  editMessage: vi.fn(),
  getMessageForUser: vi.fn(),
  getMessageForReplyPreview: vi.fn(),
  getMessageOwnerInTopic: vi.fn(),
}));
vi.mock("../lib/media-fetchers", () => ({
  getRandomGif: vi.fn(),
  getYoutubeVideo: vi.fn(),
}));
vi.mock("../lib/open-ai", () => ({
  getChatGpt: vi.fn(),
}));
vi.mock("../db/topics", () => ({
  isUserInTopic: vi.fn().mockResolvedValue(true),
}));
vi.mock("../db/notifications", () => ({
  createNotification: vi.fn().mockResolvedValue(undefined),
}));

import {
  writeMessage,
  deleteMessage,
  editMessage,
  getMessageForUser,
  getMessageForReplyPreview,
  getMessageOwnerInTopic,
} from "../db/messages";
import { getRandomGif } from "../lib/media-fetchers";
import {
  handleSendMessage,
  handleDeleteMessage,
  handleEditMessage,
  handleShuffleGif,
} from "./messages";
import { SocketEvent, RoomType } from "@tim/socket-types";
import { toRoomKey } from "./rooms";

const userRoomKey = (id: string) => toRoomKey({ id, roomType: RoomType.User });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("handleSendMessage", () => {
  it("saves a plain message and emits it decrypted to the circle room", async () => {
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-1",
      text: encrypt("hello", "msg-1"),
      topicId: "topic-1",
      mediaUrl: undefined,
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "hello",
    });

    expect(writeMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        text: "hello",
        topicId: "topic-1",
      }),
    );
    expect(server.to).toHaveBeenCalledWith("circle::circle-1");
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.SendMessage,
      expect.objectContaining({ text: "hello", circleId: "circle-1" }),
    );
  });

  it("does nothing when the socket isn't in the circle room", async () => {
    const socket = createMockSocket({ id: "user-1" });
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "hello",
    });

    expect(writeMessage).not.toHaveBeenCalled();
  });

  it("resolves a slash command and attaches the result as mediaUrl", async () => {
    vi.mocked(getRandomGif).mockResolvedValue("http://gif.example/cats.gif");
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-1",
      text: encrypt("/giphy cats", "msg-1"),
      topicId: "topic-1",
      mediaUrl: "http://gif.example/cats.gif",
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "/giphy cats",
    });

    expect(getRandomGif).toHaveBeenCalledWith("cats");
    expect(writeMessage).toHaveBeenCalledWith(
      expect.objectContaining({ mediaUrl: "http://gif.example/cats.gif" }),
    );
  });

  it("notifies a mentioned user via their own user room", async () => {
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-1",
      text: encrypt("hey @Bob", "msg-1"),
      topicId: "topic-1",
      mediaUrl: undefined,
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "hey @Bob",
      mentionedUserIds: ["bob"],
    });

    expect(server.to).toHaveBeenCalledWith(userRoomKey("bob"));
    expect(server.emit).toHaveBeenCalledWith(
      "notification:create",
      expect.objectContaining({ messageId: "msg-1", topicId: "topic-1" }),
    );
  });

  it("attaches a decrypted quote preview and notifies the original author when replying", async () => {
    vi.mocked(getMessageForReplyPreview).mockResolvedValue({
      id: "original-msg",
      text: encrypt("original text", "original-msg"),
      userId: "author-1",
      name: "Author One",
      threadRootId: null,
    } as any);
    vi.mocked(getMessageOwnerInTopic).mockResolvedValue({
      id: "original-msg",
      userId: "author-1",
    } as any);
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-2",
      text: encrypt("a reply", "msg-2"),
      topicId: "topic-1",
      mediaUrl: undefined,
      replyToId: "original-msg",
      threadRootId: "original-msg",
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "a reply",
      replyToId: "original-msg",
      // The sender manually @'d the person they're replying to.
      mentionedUserIds: ["author-1"],
    });

    expect(getMessageForReplyPreview).toHaveBeenCalledWith({
      messageId: "original-msg",
      topicId: "topic-1",
    });
    expect(writeMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        replyToId: "original-msg",
        threadRootId: "original-msg",
      }),
    );
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.SendMessage,
      expect.objectContaining({
        replyTo: {
          id: "original-msg",
          text: "original text",
          sentBy: { id: "author-1", name: "Author One" },
        },
      }),
    );
    // Exactly one notification for the author -- Replied only, Mentioned
    // would just double up since they're also the quoted author.
    expect(
      server.to.mock.calls.filter(([key]) => key === userRoomKey("author-1")),
    ).toHaveLength(1);
    expect(server.emit).toHaveBeenCalledWith(
      "notification:create",
      expect.objectContaining({
        messageId: "msg-2",
        notificationType: "reply:received",
      }),
    );
    // Receiver comes from the quoted author, not an ownership lookup on the reply.
    expect(getMessageOwnerInTopic).not.toHaveBeenCalled();
  });

  it("still mentions other users on a reply, but not the quoted author twice", async () => {
    vi.mocked(getMessageForReplyPreview).mockResolvedValue({
      id: "original-msg",
      text: encrypt("original text", "original-msg"),
      userId: "author-1",
      name: "Author One",
      threadRootId: null,
    } as any);
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-6",
      text: encrypt("a reply", "msg-6"),
      topicId: "topic-1",
      mediaUrl: undefined,
      replyToId: "original-msg",
      threadRootId: "original-msg",
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "a reply",
      replyToId: "original-msg",
      mentionedUserIds: ["author-1", "bob"],
    });

    expect(
      server.to.mock.calls.filter(([key]) => key === userRoomKey("author-1")),
    ).toHaveLength(1);
    expect(server.emit).toHaveBeenCalledWith(
      "notification:create",
      expect.objectContaining({ notificationType: "reply:received" }),
    );
    expect(server.to).toHaveBeenCalledWith(userRoomKey("bob"));
    expect(server.emit).toHaveBeenCalledWith(
      "notification:create",
      expect.objectContaining({
        messageId: "msg-6",
        notificationType: "mention:received",
      }),
    );
  });

  it("replies to a media-only message without throwing on its null text", async () => {
    vi.mocked(getMessageForReplyPreview).mockResolvedValue({
      id: "original-msg",
      text: null,
      userId: "author-1",
      name: "Author One",
      threadRootId: null,
    } as any);
    vi.mocked(getMessageOwnerInTopic).mockResolvedValue({
      id: "original-msg",
      userId: "author-1",
    } as any);
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-4",
      text: encrypt("nice pic", "msg-4"),
      topicId: "topic-1",
      mediaUrl: undefined,
      replyToId: "original-msg",
      threadRootId: "original-msg",
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "nice pic",
      replyToId: "original-msg",
    });

    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.SendMessage,
      expect.objectContaining({
        replyTo: expect.objectContaining({ id: "original-msg", text: "" }),
      }),
    );
  });

  it("sends as a plain message when replyToId doesn't resolve (stale, deleted, or cross-topic)", async () => {
    vi.mocked(getMessageForReplyPreview).mockResolvedValue(undefined);
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-3",
      text: encrypt("hello anyway", "msg-3"),
      topicId: "topic-1",
      mediaUrl: undefined,
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "hello anyway",
      replyToId: "does-not-exist",
    });

    expect(writeMessage).toHaveBeenCalledWith(
      expect.objectContaining({ replyToId: undefined }),
    );
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.SendMessage,
      expect.objectContaining({ replyTo: undefined }),
    );
  });

  it("hangs a reply-to-reply off the flat thread root", async () => {
    vi.mocked(getMessageForReplyPreview).mockResolvedValue({
      id: "first-reply",
      text: encrypt("first reply", "first-reply"),
      userId: "author-1",
      name: "Author One",
      threadRootId: "original-msg",
    } as any);
    vi.mocked(getMessageOwnerInTopic).mockResolvedValue({
      id: "first-reply",
      userId: "author-1",
    } as any);
    vi.mocked(writeMessage).mockResolvedValue({
      id: "msg-5",
      text: encrypt("nested", "msg-5"),
      topicId: "topic-1",
      mediaUrl: undefined,
      replyToId: "first-reply",
      threadRootId: "original-msg",
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("circle::circle-1");
    const server = createMockServer();
    handleSendMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.SendMessage, {
      circleId: "circle-1",
      topicId: "topic-1",
      message: "nested",
      replyToId: "first-reply",
    });

    expect(writeMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        replyToId: "first-reply",
        threadRootId: "original-msg",
      }),
    );
  });
});

describe("handleDeleteMessage", () => {
  it("deletes and emits the deleted message id when owned by the user", async () => {
    vi.mocked(deleteMessage).mockResolvedValue({ id: "msg-1" } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleDeleteMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.DeleteMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
    });

    expect(deleteMessage).toHaveBeenCalledWith({
      userId: "user-1",
      messageId: "msg-1",
    });
    expect(server.emit).toHaveBeenCalledWith(SocketEvent.DeleteMessage, {
      deletedMessageId: "msg-1",
    });
  });

  it("does not emit when the mutation deletes nothing (not owner/not found)", async () => {
    vi.mocked(deleteMessage).mockResolvedValue(undefined);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleDeleteMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.DeleteMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
    });

    expect(server.emit).not.toHaveBeenCalled();
  });

  it("does nothing when not in the topic room", async () => {
    const socket = createMockSocket({ id: "user-1" });
    const server = createMockServer();
    handleDeleteMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.DeleteMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
    });

    expect(deleteMessage).not.toHaveBeenCalled();
  });
});

describe("handleEditMessage", () => {
  beforeEach(() => {
    vi.mocked(getMessageForUser).mockResolvedValue({
      id: "msg-1",
      command: null,
    } as any);
  });

  it("edits and emits the message decrypted", async () => {
    vi.mocked(editMessage).mockResolvedValue({
      id: "msg-1",
      text: encrypt("updated", "msg-1"),
      mediaUrl: undefined,
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleEditMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.EditMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
      text: "updated",
    });

    expect(editMessage).toHaveBeenCalledWith({
      userId: "user-1",
      messageId: "msg-1",
      text: "updated",
    });
    expect(server.emit).toHaveBeenCalledWith(
      SocketEvent.EditMessage,
      expect.objectContaining({ text: "updated" }),
    );
  });

  it("no-ops when text is missing from the payload", async () => {
    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleEditMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.EditMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
      text: "",
    });

    expect(editMessage).not.toHaveBeenCalled();
  });

  it("no-ops when the mutation edits nothing", async () => {
    vi.mocked(editMessage).mockResolvedValue(undefined);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleEditMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.EditMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
      text: "x",
    });

    expect(server.emit).not.toHaveBeenCalled();
  });

  it.each([
    ["command", { command: "roll" }],
    ["game", { gameEvent: { type: "sat", game: "blackjack", circleId: "c" } }],
  ])("refuses to edit a %s message", async (_, fields) => {
    vi.mocked(getMessageForUser).mockResolvedValue({
      id: "msg-1",
      ...fields,
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleEditMessage({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.EditMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
      text: "hello",
    });

    expect(editMessage).not.toHaveBeenCalled();
  });
});

describe("handleShuffleGif", () => {
  it("fetches a new gif for the message's command prompt and emits it", async () => {
    vi.mocked(getMessageForUser).mockResolvedValue({
      id: "msg-1",
      text: encrypt("/giphy cats", "msg-1"),
      command: "giphy",
    } as any);
    vi.mocked(getRandomGif).mockResolvedValue("http://gif.example/new.gif");
    vi.mocked(editMessage).mockResolvedValue({
      id: "msg-1",
      mediaUrl: "http://gif.example/new.gif",
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleShuffleGif({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.ShuffleGifMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
    });

    expect(getRandomGif).toHaveBeenCalledWith("cats");
    expect(server.emit).toHaveBeenCalledWith(SocketEvent.ShuffleGifMessage, {
      messageId: "msg-1",
      mediaUrl: "http://gif.example/new.gif",
    });
  });

  it("does nothing when the message isn't found for this user", async () => {
    vi.mocked(getMessageForUser).mockResolvedValue(undefined);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleShuffleGif({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.ShuffleGifMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
    });

    expect(getRandomGif).not.toHaveBeenCalled();
    expect(server.emit).not.toHaveBeenCalled();
  });

  it("does nothing for a message that wasn't sent with /giphy", async () => {
    vi.mocked(getMessageForUser).mockResolvedValue({
      id: "msg-1",
      text: encrypt("just a photo", "msg-1"),
      command: null,
    } as any);

    const socket = createMockSocket({ id: "user-1" });
    socket.rooms.add("topic::topic-1");
    const server = createMockServer();
    handleShuffleGif({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.ShuffleGifMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
    });

    expect(getRandomGif).not.toHaveBeenCalled();
    expect(editMessage).not.toHaveBeenCalled();
  });

  it("does nothing when not in the topic room", async () => {
    const socket = createMockSocket({ id: "user-1" });
    const server = createMockServer();
    handleShuffleGif({ socket: socket as any, server: server as any });

    await socket.trigger(SocketEvent.ShuffleGifMessage, {
      topicId: "topic-1",
      messageId: "msg-1",
    });

    expect(getMessageForUser).not.toHaveBeenCalled();
  });
});
