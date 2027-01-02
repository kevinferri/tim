import { beforeEach, describe, it, expect, vi } from "vitest";
import { prismaClient, resetDb } from "@/test/db";
import { circleModel } from "./circle-model";

beforeEach(resetDb);

async function createUser(
  overrides: Partial<{ googleId: string; name: string; email: string }> = {},
) {
  return prismaClient.user.create({
    data: {
      googleId: overrides.googleId ?? `google-${crypto.randomUUID()}`,
      name: overrides.name ?? "Test User",
      displayName: "Test",
      email: overrides.email ?? `${crypto.randomUUID()}@example.com`,
    },
  });
}

async function createCircleWithMember() {
  const owner = await createUser();
  const member = await createUser();
  const circle = await prismaClient.circle.create({
    data: {
      name: "Test Circle",
      userId: owner.id,
      members: { connect: [{ id: owner.id }, { id: member.id }] },
    },
  });
  const topic = await prismaClient.topic.create({
    data: { name: "Topic", userId: owner.id, circleId: circle.id },
  });
  await prismaClient.topicReadState.createManyForUsers({
    topicId: topic.id,
    userIds: [owner.id, member.id],
  });

  return { owner, member, circle, topic };
}

async function memberIds(circleId: string) {
  const circle = await prismaClient.circle.findUniqueOrThrow({
    where: { id: circleId },
    select: { members: { select: { id: true } } },
  });
  return circle.members.map(({ id }) => id).sort();
}

describe("circleModel.isUserInCircle", () => {
  it("returns true when the user is a member", async () => {
    const owner = await createUser();
    const circle = await prismaClient.circle.create({
      data: {
        name: "Test Circle",
        userId: owner.id,
        members: { connect: [{ id: owner.id }] },
      },
    });

    await expect(
      prismaClient.circle.isUserInCircle({
        circleId: circle.id,
        userId: owner.id,
      }),
    ).resolves.toBe(true);
  });

  it("returns false when the user is not a member", async () => {
    const owner = await createUser();
    const outsider = await createUser();
    const circle = await prismaClient.circle.create({
      data: {
        name: "Test Circle",
        userId: owner.id,
        members: { connect: [{ id: owner.id }] },
      },
    });

    await expect(
      prismaClient.circle.isUserInCircle({
        circleId: circle.id,
        userId: outsider.id,
      }),
    ).resolves.toBe(false);
  });

  it("returns false when circleId or userId is missing", async () => {
    await expect(
      prismaClient.circle.isUserInCircle({ circleId: undefined, userId: "x" }),
    ).resolves.toBe(false);
    await expect(
      prismaClient.circle.isUserInCircle({ circleId: "x", userId: undefined }),
    ).resolves.toBe(false);
  });
});

describe("circleModel.getForUser", () => {
  it("returns only circles the user is a member of", async () => {
    const member = await createUser();
    const outsider = await createUser();
    await prismaClient.circle.create({
      data: {
        name: "Mine",
        userId: member.id,
        members: { connect: [{ id: member.id }] },
      },
    });
    await prismaClient.circle.create({
      data: {
        name: "Not mine",
        userId: outsider.id,
        members: { connect: [{ id: outsider.id }] },
      },
    });

    const circles = await prismaClient.circle.getForUser({
      userId: member.id,
      select: { name: true },
    });

    expect(circles).toEqual([{ name: "Mine" }]);
  });

  it("returns undefined when userId is missing", async () => {
    await expect(
      prismaClient.circle.getForUser({
        userId: undefined,
        select: { name: true },
      }),
    ).resolves.toBeUndefined();
  });
});

describe("circleModel.upsertForUser", () => {
  it("creates a circle with a default topic and the creator as a member", async () => {
    const owner = await createUser();

    const result = await prismaClient.circle.upsertForUser({
      userId: owner.id,
      circleId: null,
      name: "New Circle",
      description: null,
      imageUrl: null,
      defaultTopicName: null,
    });

    expect(result).not.toBe(false);
    if (result === false) return;

    expect(result.data.name).toBe("New Circle");
    expect(result.data.defaultTopicId).toBeTruthy();

    const topic = await prismaClient.topic.findUnique({
      where: { id: result.data.defaultTopicId! },
    });
    expect(topic?.name).toBe("General");
    expect(topic?.circleId).toBe(result.data.id);
  });

  it("seeds read state for the default topic", async () => {
    const owner = await createUser();

    const result = await prismaClient.circle.upsertForUser({
      userId: owner.id,
      circleId: null,
      name: "New Circle",
      description: null,
      imageUrl: null,
      defaultTopicName: null,
    });

    if (result === false) throw new Error("expected circle to be created");

    const rows = await prismaClient.topicReadState.findMany({
      where: { topicId: result.data.defaultTopicId! },
    });
    expect(rows.map((r) => r.userId)).toEqual([owner.id]);
    expect(await memberIds(result.data.id!)).toEqual([owner.id]);
  });

  it("leaves members and their read state alone when editing", async () => {
    const { owner, member, circle, topic } = await createCircleWithMember();

    const result = await prismaClient.circle.upsertForUser({
      userId: owner.id,
      circleId: circle.id,
      name: "Renamed",
      description: null,
      imageUrl: null,
      defaultTopicName: null,
    });

    if (result === false) throw new Error("expected circle to be updated");
    expect(result.data.name).toBe("Renamed");
    expect(await memberIds(circle.id)).toEqual([owner.id, member.id].sort());
    expect(
      await prismaClient.topicReadState.count({
        where: { topicId: topic.id, userId: member.id },
      }),
    ).toBe(1);
  });

  it("refuses to update a circle the user doesn't own", async () => {
    const owner = await createUser();
    const attacker = await createUser();
    const circle = await prismaClient.circle.create({
      data: {
        name: "Original",
        userId: owner.id,
        members: { connect: [{ id: owner.id }] },
      },
    });

    const result = await prismaClient.circle.upsertForUser({
      userId: attacker.id,
      circleId: circle.id,
      name: "Hijacked",
      description: null,
      imageUrl: null,
      defaultTopicName: null,
    });

    expect(result).toBe(false);
  });
});

describe("circleModel.addMemberByEmail", () => {
  it("adds the person, keeps everyone else, and seeds read state for existing topics", async () => {
    const { owner, member, circle, topic } = await createCircleWithMember();
    const added = await createUser({ email: "new@example.com" });

    const result = await prismaClient.circle.addMemberByEmail({
      userId: owner.id,
      circleId: circle.id,
      email: "New@Example.com",
    });

    expect(result.changedMember?.id).toBe(added.id);
    expect(await memberIds(circle.id)).toEqual(
      [owner.id, member.id, added.id].sort(),
    );
    expect(
      await prismaClient.topicReadState.count({
        where: { topicId: topic.id, userId: added.id },
      }),
    ).toBe(1);
  });

  it("ignores case in the stored email, but treats _ and % literally", async () => {
    const { owner, circle } = await createCircleWithMember();
    const added = await createUser({ email: "Jane.Doe@Example.com" });
    const add = (email: string) =>
      prismaClient.circle.addMemberByEmail({
        userId: owner.id,
        circleId: circle.id,
        email,
      });

    expect(await add("jane_doe@example.com")).toEqual({ error: "no-account" });
    expect(await add("%@example.com")).toEqual({ error: "no-account" });
    expect((await add("jane.doe@example.com")).changedMember?.id).toBe(
      added.id,
    );
  });

  it("reports an unknown email or an existing member", async () => {
    const { owner, member, circle } = await createCircleWithMember();
    const add = (email: string) =>
      prismaClient.circle.addMemberByEmail({
        userId: owner.id,
        circleId: circle.id,
        email,
      });

    expect(await add("nobody@example.com")).toEqual({ error: "no-account" });
    expect(await add(member.email!)).toEqual({ error: "already-member" });
  });

  it("refuses anyone but the creator", async () => {
    const { member, circle } = await createCircleWithMember();
    const outsider = await createUser();

    for (const userId of [member.id, outsider.id, undefined]) {
      expect(
        await prismaClient.circle.addMemberByEmail({
          userId,
          circleId: circle.id,
          email: outsider.email!,
        }),
      ).toEqual({ error: "forbidden" });
    }
    expect(await memberIds(circle.id)).not.toContain(outsider.id);
  });
});

describe("circleModel.removeMember", () => {
  it("removes only that member and their read state", async () => {
    const { owner, member, circle, topic } = await createCircleWithMember();

    const result = await prismaClient.circle.removeMember({
      userId: owner.id,
      circleId: circle.id,
      memberId: member.id,
    });

    expect(result.changedMember?.id).toBe(member.id);
    expect(await memberIds(circle.id)).toEqual([owner.id]);
    const rows = await prismaClient.topicReadState.findMany({
      where: { topicId: topic.id },
    });
    expect(rows.map((r) => r.userId)).toEqual([owner.id]);
  });

  it("refuses anyone but the creator, and never removes the creator", async () => {
    const { owner, member, circle } = await createCircleWithMember();
    const remove = (userId: string, memberId: string) =>
      prismaClient.circle.removeMember({
        userId,
        circleId: circle.id,
        memberId,
      });

    expect(await remove(member.id, owner.id)).toEqual({ error: "forbidden" });
    expect(await remove(owner.id, owner.id)).toEqual({ error: "forbidden" });
    expect(await memberIds(circle.id)).toEqual([owner.id, member.id].sort());
  });

  it("reports someone who already left", async () => {
    const { owner, circle } = await createCircleWithMember();
    const outsider = await createUser();

    expect(
      await prismaClient.circle.removeMember({
        userId: owner.id,
        circleId: circle.id,
        memberId: outsider.id,
      }),
    ).toEqual({ error: "not-member" });
  });
});

describe("circle invites", () => {
  const getInvite = (circleId: string) =>
    prismaClient.circle.findUniqueOrThrow({
      where: { id: circleId },
      select: { inviteToken: true, inviteExpiresAt: true },
    });

  async function createInvite(circle: { id: string; userId: string }) {
    await prismaClient.circle.createInvite({
      userId: circle.userId,
      circleId: circle.id,
    });
    return (await getInvite(circle.id)).inviteToken!;
  }

  it("makes links that stop working after an hour", async () => {
    const { circle } = await createCircleWithMember();
    const { id: userId } = await createUser();
    expect((await getInvite(circle.id)).inviteToken).toBeNull();

    const token = await createInvite(circle);
    const { inviteExpiresAt } = await getInvite(circle.id);
    const minutesLeft = (inviteExpiresAt!.getTime() - Date.now()) / 60_000;
    expect(minutesLeft).toBeGreaterThan(59);
    expect(minutesLeft).toBeLessThanOrEqual(60);

    await prismaClient.circle.update({
      where: { id: circle.id },
      data: { inviteExpiresAt: new Date(Date.now() - 1) },
    });
    expect(
      await prismaClient.circle.getByInviteToken({ userId, token }),
    ).toBeNull();
    expect(
      await prismaClient.circle.joinByInviteToken({ userId, token }),
    ).toEqual({ error: "invalid-invite" });
  });

  it("previews only the name, picture and member count", async () => {
    const { member, circle } = await createCircleWithMember();
    const outsider = await createUser();
    const token = await createInvite(circle);
    const preview = (userId?: string) =>
      prismaClient.circle.getByInviteToken({ userId, token });

    expect(await preview(outsider.id)).toEqual({
      id: circle.id,
      name: "Test Circle",
      imageUrl: null,
      isMember: false,
      memberCount: 2,
    });
    expect((await preview(member.id))?.isMember).toBe(true);
    expect(await preview(undefined)).toBeNull();
  });

  it("lets anyone with the link join, and seeds read state", async () => {
    const { owner, member, circle, topic } = await createCircleWithMember();
    const joiner = await createUser();

    const result = await prismaClient.circle.joinByInviteToken({
      userId: joiner.id,
      token: await createInvite(circle),
    });

    expect(result.changedMember?.id).toBe(joiner.id);
    expect(await memberIds(circle.id)).toEqual(
      [owner.id, member.id, joiner.id].sort(),
    );
    expect(
      await prismaClient.topicReadState.count({
        where: { topicId: topic.id, userId: joiner.id },
      }),
    ).toBe(1);
  });

  it("refuses an unknown token, a member, and signed-out users", async () => {
    const { member, circle } = await createCircleWithMember();
    const token = await createInvite(circle);
    const join = (userId: string | undefined, token: string) =>
      prismaClient.circle.joinByInviteToken({ userId, token });

    expect(await join(member.id, crypto.randomUUID())).toEqual({
      error: "invalid-invite",
    });
    expect(await join(member.id, token)).toEqual({ error: "already-member" });
    expect(await join(undefined, token)).toEqual({ error: "forbidden" });
  });

  it("stops a removed member rejoining with the old link, but not one who left", async () => {
    const { owner, member, circle } = await createCircleWithMember();
    const token = await createInvite(circle);
    const rejoin = () =>
      prismaClient.circle.joinByInviteToken({ userId: member.id, token });

    await prismaClient.circle.leave({ userId: member.id, circleId: circle.id });
    expect((await rejoin()).changedMember?.id).toBe(member.id);

    await prismaClient.circle.removeMember({
      userId: owner.id,
      circleId: circle.id,
      memberId: member.id,
    });
    expect(await rejoin()).toEqual({ error: "invalid-invite" });
    expect(await memberIds(circle.id)).toEqual([owner.id]);
  });

  it("lets only the creator make a link, which kills the old one", async () => {
    const { owner, member, circle } = await createCircleWithMember();
    const outsider = await createUser();
    const token = await createInvite(circle);
    const create = (userId?: string) =>
      prismaClient.circle.createInvite({ userId, circleId: circle.id });

    for (const userId of [member.id, outsider.id, undefined]) {
      expect(await create(userId)).toBe(false);
    }
    expect((await getInvite(circle.id)).inviteToken).toBe(token);

    expect(await create(owner.id)).toBe(true);
    expect((await getInvite(circle.id)).inviteToken).not.toBe(token);
    expect(
      await prismaClient.circle.joinByInviteToken({
        userId: outsider.id,
        token,
      }),
    ).toEqual({ error: "invalid-invite" });
  });

  it("treats a link that's replaced mid-join as dead", async () => {
    const { owner, circle } = await createCircleWithMember();
    const joiner = await createUser();
    // The check passes, then the token is gone by the time of the update.
    const check = vi.spyOn(circleModel, "getByInviteToken").mockResolvedValue({
      id: circle.id,
      name: circle.name,
      imageUrl: null,
      isMember: false,
      memberCount: 2,
    });

    try {
      expect(
        await circleModel.joinByInviteToken({
          userId: joiner.id,
          token: crypto.randomUUID(),
        }),
      ).toEqual({ error: "invalid-invite" });
    } finally {
      check.mockRestore();
    }
    expect(await memberIds(circle.id)).toContain(owner.id);
    expect(await memberIds(circle.id)).not.toContain(joiner.id);
  });

  it("never returns the token with a membership change", async () => {
    const { owner, member, circle } = await createCircleWithMember();

    const result = await prismaClient.circle.removeMember({
      userId: owner.id,
      circleId: circle.id,
      memberId: member.id,
    });

    expect(result.data).not.toHaveProperty("inviteToken");
  });
});

describe("circleModel.deleteByIdForUser", () => {
  it("deletes a circle owned by the user", async () => {
    const owner = await createUser();
    const circle = await prismaClient.circle.create({
      data: {
        name: "Doomed",
        userId: owner.id,
        members: { connect: [{ id: owner.id }] },
      },
    });

    const result = await prismaClient.circle.deleteByIdForUser({
      userId: owner.id,
      circleId: circle.id,
    });

    expect(result).not.toBe(false);
    await expect(
      prismaClient.circle.findUnique({ where: { id: circle.id } }),
    ).resolves.toBeNull();
  });

  it("refuses to delete a circle the user doesn't own", async () => {
    const owner = await createUser();
    const attacker = await createUser();
    const circle = await prismaClient.circle.create({
      data: {
        name: "Not yours",
        userId: owner.id,
        members: { connect: [{ id: owner.id }] },
      },
    });

    const result = await prismaClient.circle.deleteByIdForUser({
      userId: attacker.id,
      circleId: circle.id,
    });

    expect(result).toBe(false);
    await expect(
      prismaClient.circle.findUnique({ where: { id: circle.id } }),
    ).resolves.not.toBeNull();
  });
});

describe("circleModel.leave", () => {
  it("removes only the person leaving, with their read state", async () => {
    const { owner, member, circle, topic } = await createCircleWithMember();

    const result = await prismaClient.circle.leave({
      userId: member.id,
      circleId: circle.id,
    });

    expect(result.changedMember?.id).toBe(member.id);
    expect(await memberIds(circle.id)).toEqual([owner.id]);
    const rows = await prismaClient.topicReadState.findMany({
      where: { topicId: topic.id },
    });
    expect(rows.map((r) => r.userId)).toEqual([owner.id]);
  });

  it("refuses the creator, outsiders and signed-out users", async () => {
    const { owner, member, circle } = await createCircleWithMember();
    const outsider = await createUser();
    const leave = (userId?: string) =>
      prismaClient.circle.leave({ userId, circleId: circle.id });

    expect(await leave(owner.id)).toEqual({ error: "forbidden" });
    expect(await leave(outsider.id)).toEqual({ error: "not-member" });
    expect(await leave(undefined)).toEqual({ error: "forbidden" });
    expect((await memberIds(circle.id)).sort()).toEqual(
      [owner.id, member.id].sort(),
    );
  });
});
