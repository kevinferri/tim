import { beforeEach, describe, it, expect } from "vitest";
import { pgClient, resetDb } from "../test/db";
import { decrypt } from "../lib/encryption";
import {
  writeMessage,
  editMessage,
  deleteMessage,
  getMessageForUser,
  getMessageOwnerInTopic,
  getMessageHistoryForTopic,
  getMessageForReplyPreview,
} from "./messages";

beforeEach(resetDb);

async function createUser() {
  const [user] = await pgClient("users")
    .insert({
      id: crypto.randomUUID(),
      googleId: `google-${crypto.randomUUID()}`,
      name: "Test User",
      displayName: "Test",
    })
    .returning(["id"]);
  return user.id as string;
}

async function createCircle(userId: string) {
  const [circle] = await pgClient("circles")
    .insert({ id: crypto.randomUUID(), name: "Test Circle", userId })
    .returning(["id"]);
  return circle.id as string;
}

async function createTopic(userId: string, circleId: string) {
  const [topic] = await pgClient("topics")
    .insert({ id: crypto.randomUUID(), name: "Test Topic", userId, circleId })
    .returning(["id"]);
  return topic.id as string;
}

async function createMessage(userId: string, topicId: string, text = "hello") {
  return writeMessage({ userId, topicId, text, mediaUrl: undefined as any });
}

describe("writeMessage", () => {
  it("stores the message text encrypted and returns it decryptable", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);

    const message = await writeMessage({
      userId,
      topicId,
      text: "hello world",
      mediaUrl: undefined as any,
    });

    expect(decrypt(message.text!, message.id)).toBe("hello world");

    const stored = await pgClient("messages").where("id", message.id).first();
    expect(stored.text).not.toBe("hello world");
  });
});

describe("writeMessage command", () => {
  it("records the canonical command name, resolving aliases", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);

    const yt = await createMessage(userId, topicId, "/yt never gonna");
    const roll = await createMessage(userId, topicId, "/roll d20");

    const rows = await pgClient("messages")
      .whereIn("id", [yt.id, roll.id])
      .select("id", "command");
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.command]));
    expect(byId[yt.id]).toBe("youtube");
    expect(byId[roll.id]).toBe("roll");
  });

  it("leaves command null for plain and unknown-slash messages", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);

    const plain = await createMessage(userId, topicId, "hello");
    const unknown = await createMessage(userId, topicId, "/shrug");

    const rows = await pgClient("messages")
      .whereIn("id", [plain.id, unknown.id])
      .select("command");
    expect(rows.map((r) => r.command)).toEqual([null, null]);
  });

  it("keeps the command when the text is edited", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);

    const message = await createMessage(userId, topicId, "/8ball will it?");
    await editMessage({ userId, messageId: message.id, text: "nevermind" });

    const stored = await pgClient("messages").where("id", message.id).first();
    expect(stored.command).toBe("8ball");
  });
});

describe("writeMessage with replyToId", () => {
  it("persists and returns the replyToId", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const original = await createMessage(userId, topicId, "original");

    const reply = await writeMessage({
      userId,
      topicId,
      text: "a reply",
      mediaUrl: undefined as any,
      replyToId: original.id,
      threadRootId: original.id,
    });

    expect(reply.replyToId).toBe(original.id);
    expect(reply.threadRootId).toBe(original.id);
  });

  it("persists a nested reply under the flat thread root", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const original = await createMessage(userId, topicId, "original");
    const firstReply = await writeMessage({
      userId,
      topicId,
      text: "first reply",
      mediaUrl: undefined as any,
      replyToId: original.id,
      threadRootId: original.id,
    });

    const nested = await writeMessage({
      userId,
      topicId,
      text: "reply to reply",
      mediaUrl: undefined as any,
      replyToId: firstReply.id,
      threadRootId: original.id,
    });

    expect(nested.replyToId).toBe(firstReply.id);
    expect(nested.threadRootId).toBe(original.id);
  });

  it("clamps reply createdAt to after a future-dated parent", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const future = new Date(Date.now() + 60 * 60 * 1000);
    const parentId = crypto.randomUUID();

    await pgClient("messages").insert({
      id: parentId,
      text: "encrypted-parent",
      userId,
      topicId,
      createdAt: future,
      updatedAt: future,
    });

    const reply = await writeMessage({
      userId,
      topicId,
      text: "a reply",
      mediaUrl: undefined as any,
      replyToId: parentId,
      threadRootId: parentId,
      replyToCreatedAt: future,
    });

    expect(new Date(reply.createdAt!).getTime()).toBeGreaterThan(
      future.getTime(),
    );
  });
});

describe("getMessageForReplyPreview", () => {
  it("returns id/text/userId/name/threadRootId when the message belongs to the topic", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const message = await createMessage(userId, topicId, "original text");

    const preview = await getMessageForReplyPreview({
      messageId: message.id,
      topicId,
    });

    expect(preview?.userId).toBe(userId);
    expect(preview?.name).toBe("Test User");
    expect(preview?.threadRootId).toBeNull();
    expect(decrypt(preview!.text, preview!.id)).toBe("original text");
  });

  it("returns undefined when the message belongs to a different topic", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const otherTopicId = await createTopic(userId, circleId);
    const message = await createMessage(userId, topicId);

    await expect(
      getMessageForReplyPreview({
        messageId: message.id,
        topicId: otherTopicId,
      }),
    ).resolves.toBeUndefined();
  });
});

describe("editMessage", () => {
  it("updates the text of a message owned by the user", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const message = await createMessage(userId, topicId);

    const edited = await editMessage({
      userId,
      messageId: message.id,
      text: "edited",
      mediaUrl: undefined,
    });

    expect(decrypt(edited.text!, edited.id)).toBe("edited");
  });

  it("does not update a message owned by a different user", async () => {
    const owner = await createUser();
    const attacker = await createUser();
    const circleId = await createCircle(owner);
    const topicId = await createTopic(owner, circleId);
    const message = await createMessage(owner, topicId);

    const result = await editMessage({
      userId: attacker,
      messageId: message.id,
      text: "hijacked",
      mediaUrl: undefined,
    });

    expect(result).toBeUndefined();
  });
});

describe("getMessageForUser", () => {
  it("returns the message id/text/command when owned by the user", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const message = await createMessage(userId, topicId);

    await expect(
      getMessageForUser({ messageId: message.id, userId }),
    ).resolves.toEqual({
      id: message.id,
      text: message.text,
      command: null,
      gameEvent: null,
    });
  });

  it("returns undefined for a message owned by a different user", async () => {
    const owner = await createUser();
    const outsider = await createUser();
    const circleId = await createCircle(owner);
    const topicId = await createTopic(owner, circleId);
    const message = await createMessage(owner, topicId);

    await expect(
      getMessageForUser({ messageId: message.id, userId: outsider }),
    ).resolves.toBeUndefined();
  });
});

describe("getMessageOwnerInTopic", () => {
  it("returns the message id/userId when it belongs to the topic", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const message = await createMessage(userId, topicId);

    await expect(
      getMessageOwnerInTopic({ messageId: message.id, topicId }),
    ).resolves.toEqual({ id: message.id, userId });
  });

  it("returns undefined when the message isn't in that topic", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const otherTopicId = await createTopic(userId, circleId);
    const message = await createMessage(userId, topicId);

    await expect(
      getMessageOwnerInTopic({ messageId: message.id, topicId: otherTopicId }),
    ).resolves.toBeUndefined();
  });
});

describe("getMessageHistoryForTopic", () => {
  it("returns the most recent messages for a topic, oldest first, with sender name", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    await createMessage(userId, topicId, "first");
    await createMessage(userId, topicId, "second");

    const history = await getMessageHistoryForTopic({ topicId, limit: 10 });

    expect(history).toHaveLength(2);
    expect(history.map((m) => decrypt(m.text, m.id))).toEqual([
      "first",
      "second",
    ]);
    expect(history[0].name).toBe("Test User");
  });

  it("respects the limit", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    await createMessage(userId, topicId, "first");
    await createMessage(userId, topicId, "second");
    await createMessage(userId, topicId, "third");

    const history = await getMessageHistoryForTopic({ topicId, limit: 2 });

    expect(history.map((m) => decrypt(m.text, m.id))).toEqual([
      "second",
      "third",
    ]);
  });
});

describe("deleteMessage", () => {
  it("deletes a message owned by the user", async () => {
    const userId = await createUser();
    const circleId = await createCircle(userId);
    const topicId = await createTopic(userId, circleId);
    const message = await createMessage(userId, topicId);

    await deleteMessage({ userId, messageId: message.id });

    await expect(
      pgClient("messages").where("id", message.id).first(),
    ).resolves.toBeUndefined();
  });
});
