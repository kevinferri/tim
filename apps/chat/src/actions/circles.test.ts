import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/session", () => ({
  getLoggedInUserId: vi.fn(),
}));
vi.mock("@/lib/prisma/client", () => ({
  prismaClient: {
    circle: {
      upsertForUser: vi.fn(),
      deleteByIdForUser: vi.fn(),
      addMemberByEmail: vi.fn(),
      removeMember: vi.fn(),
      leave: vi.fn(),
      joinByInviteToken: vi.fn(),
      createInvite: vi.fn(),
    },
  },
}));

import { getLoggedInUserId } from "@/lib/session";
import { prismaClient } from "@/lib/prisma/client";
import {
  addCircleMember,
  deleteCircle,
  joinCircle,
  leaveCircle,
  removeCircleMember,
  createCircleInvite,
  upsertCircle,
} from "./circles";

beforeEach(() => {
  vi.clearAllMocks();
});

function formData(fields: Record<string, string | null>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null) data.set(key, value);
  }
  return data;
}

describe("upsertCircle", () => {
  it("rejects a payload missing a required field", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    const result = await upsertCircle(
      formData({
        name: "",
        circleId: null,
        description: null,
        imageUrl: null,
        defaultTopicName: null,
      }),
    );

    expect(result).toBe(false);
    expect(prismaClient.circle.upsertForUser).not.toHaveBeenCalled();
  });

  it("delegates to the model with the logged-in user id on a valid payload", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");
    vi.mocked(prismaClient.circle.upsertForUser).mockResolvedValue({
      data: { id: "circle-1" },
    } as any);

    const result = await upsertCircle(
      formData({
        name: "My Circle",
        circleId: null,
        description: null,
        imageUrl: null,
        defaultTopicName: null,
      }),
    );

    expect(prismaClient.circle.upsertForUser).toHaveBeenCalledWith({
      userId: "user-1",
      circleId: null,
      name: "My Circle",
      description: null,
      imageUrl: null,
      defaultTopicName: null,
    });
    expect(result).toEqual({ data: { id: "circle-1" } });
  });
});

describe("deleteCircle", () => {
  it("delegates to the model with the logged-in user id", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");
    vi.mocked(prismaClient.circle.deleteByIdForUser).mockResolvedValue(
      true as any,
    );

    const result = await deleteCircle({ circleId: "circle-1" });

    expect(prismaClient.circle.deleteByIdForUser).toHaveBeenCalledWith({
      userId: "user-1",
      circleId: "circle-1",
    });
    expect(result).toBe(true);
  });
});

describe("addCircleMember", () => {
  it("rejects something that isn't an email", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    expect(
      await addCircleMember({ circleId: "circle-1", email: "not an email" }),
    ).toEqual({ error: "invalid-email" });
    expect(prismaClient.circle.addMemberByEmail).not.toHaveBeenCalled();
  });

  it("passes the logged-in user and a trimmed email to the model", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    await addCircleMember({ circleId: "circle-1", email: " a@example.com " });

    expect(prismaClient.circle.addMemberByEmail).toHaveBeenCalledWith({
      userId: "user-1",
      circleId: "circle-1",
      email: "a@example.com",
    });
  });
});

describe("removeCircleMember", () => {
  it("passes the logged-in user to the model", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    await removeCircleMember({ circleId: "circle-1", memberId: "user-2" });

    expect(prismaClient.circle.removeMember).toHaveBeenCalledWith({
      userId: "user-1",
      circleId: "circle-1",
      memberId: "user-2",
    });
  });
});

describe("joinCircle", () => {
  it("rejects something that isn't a token", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    expect(await joinCircle({ token: "nope" })).toEqual({
      error: "invalid-invite",
    });
    expect(prismaClient.circle.joinByInviteToken).not.toHaveBeenCalled();
  });

  it("only ever adds the logged-in user", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");
    const token = crypto.randomUUID();

    await joinCircle({ token, userId: "user-2" } as { token: string });

    expect(prismaClient.circle.joinByInviteToken).toHaveBeenCalledWith({
      userId: "user-1",
      token,
    });
  });
});

describe("createCircleInvite", () => {
  it("rejects anything but a circle id, which Prisma would read as a wider filter", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    for (const circleId of [undefined, { not: "x" }]) {
      expect(
        await createCircleInvite({ circleId } as unknown as {
          circleId: string;
        }),
      ).toBe(false);
    }
    expect(prismaClient.circle.createInvite).not.toHaveBeenCalled();
  });

  it("passes the logged-in user to the model", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    await createCircleInvite({ circleId: "circle-1" });

    expect(prismaClient.circle.createInvite).toHaveBeenCalledWith({
      userId: "user-1",
      circleId: "circle-1",
    });
  });
});

describe("leaveCircle", () => {
  it("only ever removes the logged-in user", async () => {
    vi.mocked(getLoggedInUserId).mockResolvedValue("user-1");

    await leaveCircle({ circleId: "circle-1" });

    expect(prismaClient.circle.leave).toHaveBeenCalledWith({
      userId: "user-1",
      circleId: "circle-1",
    });
  });
});
