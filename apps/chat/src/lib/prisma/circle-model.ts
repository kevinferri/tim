import { randomUUID } from "crypto";
import { prismaClient } from "@/lib/prisma/client";
import { Prisma, Topic } from "@prisma/client";

const CIRCLE_SELECT = {
  id: true,
  imageUrl: true,
  name: true,
  createdBy: {
    select: {
      id: true,
      name: true,
      displayName: true,
    },
  },
  members: {
    select: {
      id: true,
    },
  },
} as const;

type CircleWithRelations = Prisma.CircleGetPayload<{
  include: typeof CIRCLE_SELECT;
}>;

const MEMBER_CHANGE_SELECT = {
  ...CIRCLE_SELECT,
  defaultTopicId: true,
} as const;

type MemberChangeResult<E extends string> =
  | { error: E; data?: undefined; changedMember?: undefined }
  | {
      error?: undefined;
      data: Prisma.CircleGetPayload<{ select: typeof MEMBER_CHANGE_SELECT }>;
      changedMember: { id: string; displayName: string };
    };

// `in`, not `equals`: insensitive `equals` becomes ILIKE, where an email's "_" matches any character.
const emailIn = (emails: string[]) => ({
  in: emails,
  mode: "insensitive" as const,
});

async function connectMember(where: Prisma.CircleWhereUniqueInput, id: string) {
  return prismaClient.$transaction(async (tx) => {
    const updated = await tx.circle.update({
      where,
      data: { members: { connect: { id } } },
      select: MEMBER_CHANGE_SELECT,
    });

    // A topic with no read-state row never shows as unread, so seed every topic they can now see.
    const topics = await tx.topic.findMany({
      where: { circleId: updated.id },
      select: { id: true },
    });
    await tx.topicReadState.createMany({
      data: topics.map((topic) => ({ topicId: topic.id, userId: id })),
      skipDuplicates: true,
    });

    return updated;
  });
}

// Former members keep no read state for a circle they can no longer see.
async function disconnectMember(
  circleId: string,
  memberId: string,
  circleData: Prisma.CircleUpdateInput = {},
) {
  const [data] = await prismaClient.$transaction([
    prismaClient.circle.update({
      where: { id: circleId },
      data: {
        ...circleData,
        members: { disconnect: { id: memberId } },
      },
      select: MEMBER_CHANGE_SELECT,
    }),
    prismaClient.topicReadState.deleteMany({
      where: { topic: { circleId }, userId: memberId },
    }),
  ]);

  return data;
}

export const circleModel = {
  async getForUser({
    userId,
    select,
    orderBy,
  }: {
    userId?: string;
    select: Prisma.CircleSelect;
    orderBy?: Prisma.CircleOrderByWithRelationInput;
  }) {
    if (!userId) return undefined;

    return prismaClient.circle.findMany({
      orderBy,
      select,
      where: {
        members: {
          some: {
            id: userId,
          },
        },
      },
    });
  },

  async getByIdForUser({
    userId,
    circleId,
    select,
  }: {
    userId?: string;
    circleId?: string;
    select: Prisma.CircleSelect;
  }) {
    if (!userId) return undefined;

    return await prismaClient.circle.findUnique({
      where: {
        id: circleId,
        members: {
          some: {
            id: userId,
          },
        },
      },
      select,
    });
  },

  // Duplicates the membership check in apps/realtime-server/src/db/circles.ts's isUserInCircle -- if circle-membership semantics change in schema.prisma, update both.
  async isUserInCircle({
    circleId,
    userId,
  }: {
    circleId?: string;
    userId?: string;
  }) {
    if (!userId || !circleId) return false;

    const foundCircle = await prismaClient.circle.findUnique({
      where: {
        id: circleId,
        members: {
          some: {
            id: userId,
          },
        },
      },
      select: { id: true },
    });

    return Boolean(foundCircle);
  },

  // Members are only set on create; after that they change through addMemberByEmail and removeMember, so saving a stale settings form can't drop anyone.
  async upsertForUser({
    userId,
    circleId,
    name,
    description,
    imageUrl,
    memberEmails,
    defaultTopicName,
  }: {
    userId?: string;
    circleId: string | null;
    name: string;
    description: string | null;
    imageUrl: string | null;
    memberEmails: string | null;
    defaultTopicName: string | null;
  }) {
    if (!userId) return false;

    const existingCircle = circleId
      ? await prismaClient.circle.findUnique({
          where: {
            id: circleId,
          },
          select: {
            id: true,
            userId: true,
            defaultTopicId: true,
          },
        })
      : undefined;

    if (existingCircle && existingCircle.userId !== userId) return false;

    const emails = existingCircle
      ? []
      : (memberEmails ?? "")
          .split(",")
          .map((email) => email.trim())
          .filter(Boolean);
    const members = emails.length
      ? await prismaClient.user.findMany({
          where: { email: emailIn(emails) },
          select: { id: true, email: true },
        })
      : [];
    const foundEmails = new Set(
      members.map(({ email }) => email?.toLowerCase()),
    );
    const unknownEmails = emails.filter(
      (email) => !foundEmails.has(email.toLowerCase()),
    );

    let newCircle: Partial<CircleWithRelations> = {};
    let defaultTopic: Partial<Topic> = {};

    try {
      await prismaClient.$transaction(async (tx) => {
        const data = {
          userId,
          name,
          description,
          imageUrl,
        };

        if (existingCircle) {
          newCircle = await tx.circle.update({
            where: { id: existingCircle.id },
            data,
            select: CIRCLE_SELECT,
          });
        } else {
          newCircle = await tx.circle.create({
            data: {
              ...data,
              members: {
                connect: [{ id: userId }, ...members.map(({ id }) => ({ id }))],
              },
            },
            select: CIRCLE_SELECT,
          });
        }

        if (!existingCircle && newCircle.id) {
          defaultTopic = await tx.topic.create({
            data: {
              userId,
              name: defaultTopicName ?? "General",
              circleId: newCircle.id,
              defaultForCircle: {
                connect: { id: newCircle.id },
              },
            },
            select: { id: true },
          });

          // Same as a topic created later, so the default topic can show as unread before anyone has visited it.
          await prismaClient.topicReadState.createManyForUsers({
            topicId: defaultTopic.id!,
            userIds: (newCircle.members ?? []).map(({ id }) => id),
            client: tx,
          });
        }
      });
    } catch (err) {
      return false;
    }

    return {
      data: {
        ...newCircle,
        defaultTopicId: defaultTopic?.id ?? existingCircle?.defaultTopicId,
      },
      unknownEmails,
    };
  },

  async addMemberByEmail({
    userId,
    circleId,
    email,
  }: {
    userId?: string;
    circleId: string;
    email: string;
  }): Promise<
    MemberChangeResult<"forbidden" | "no-account" | "already-member">
  > {
    if (!userId) return { error: "forbidden" };

    const circle = await prismaClient.circle.findUnique({
      where: { id: circleId, userId },
      select: { members: { select: { id: true } } },
    });
    if (!circle) return { error: "forbidden" };

    const user = await prismaClient.user.findFirst({
      where: { email: emailIn([email]) },
      select: { id: true, displayName: true },
    });
    if (!user) return { error: "no-account" };

    if (circle.members.some(({ id }) => id === user.id)) {
      return { error: "already-member" };
    }

    const data = await connectMember({ id: circleId }, user.id);

    return { data, changedMember: user };
  },

  async getByInviteToken({
    userId,
    token,
  }: {
    userId?: string;
    token: string;
  }) {
    if (!userId) return null;

    const circle = await prismaClient.circle.findUnique({
      where: { inviteToken: token },
      select: {
        id: true,
        name: true,
        imageUrl: true,
        members: { where: { id: userId }, select: { id: true } },
        _count: { select: { members: true } },
      },
    });
    if (!circle) return null;

    const { members, _count, ...rest } = circle;
    return {
      ...rest,
      isMember: members.length > 0,
      memberCount: _count.members,
    };
  },

  async joinByInviteToken({
    userId,
    token,
  }: {
    userId?: string;
    token: string;
  }): Promise<
    MemberChangeResult<"forbidden" | "invalid-invite" | "already-member">
  > {
    const user = userId
      ? await prismaClient.user.findUnique({
          where: { id: userId },
          select: { id: true, displayName: true },
        })
      : null;
    if (!user) return { error: "forbidden" };

    const circle = await circleModel.getByInviteToken({ userId, token });
    if (!circle) return { error: "invalid-invite" };
    if (circle.isMember) return { error: "already-member" };

    try {
      const data = await connectMember({ inviteToken: token }, user.id);
      return { data, changedMember: user };
    } catch (err) {
      // P2016, not P2025, when the circle is missing from a nested connect: the link was reset since the check above.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2016"
      ) {
        return { error: "invalid-invite" };
      }
      throw err;
    }
  },

  async removeMember({
    userId,
    circleId,
    memberId,
  }: {
    userId?: string;
    circleId: string;
    memberId: string;
  }): Promise<MemberChangeResult<"forbidden" | "not-member">> {
    // The creator always stays a member.
    if (!userId || memberId === userId) return { error: "forbidden" };

    const circle = await prismaClient.circle.findUnique({
      where: { id: circleId, userId },
      select: {
        members: {
          where: { id: memberId },
          select: { id: true, displayName: true },
        },
      },
    });
    if (!circle) return { error: "forbidden" };

    const [member] = circle.members;
    if (!member) return { error: "not-member" };

    // A new invite link, or they could rejoin with the old one.
    const data = await disconnectMember(circleId, memberId, {
      inviteToken: randomUUID(),
    });
    return { data, changedMember: member };
  },

  async leave({
    userId,
    circleId,
  }: {
    userId?: string;
    circleId: string;
  }): Promise<MemberChangeResult<"forbidden" | "not-member">> {
    if (!userId) return { error: "forbidden" };

    const circle = await prismaClient.circle.findUnique({
      where: { id: circleId },
      select: {
        userId: true,
        members: {
          where: { id: userId },
          select: { id: true, displayName: true },
        },
      },
    });

    const [member] = circle?.members ?? [];
    if (!circle || !member) return { error: "not-member" };
    // The creator always stays a member.
    if (circle.userId === userId) return { error: "forbidden" };

    const data = await disconnectMember(circleId, userId);
    return { data, changedMember: member };
  },

  async deleteByIdForUser({
    userId,
    circleId,
  }: {
    userId?: string;
    circleId: string;
  }) {
    if (!userId || !circleId) return false;

    const circle = await prismaClient.circle.findUnique({
      where: {
        id: circleId,
        userId,
      },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!circle || circle.userId !== userId) return false;

    const data = await prismaClient.circle.delete({
      where: {
        id: circleId,
      },
      select: {
        id: true,
        name: true,
        members: {
          select: {
            id: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
            displayName: true,
          },
        },
      },
    });

    return { data };
  },
};
