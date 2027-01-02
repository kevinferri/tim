import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getLoggedInUserId: vi.fn() }));

import { getLoggedInUserId } from "@/lib/session";
import { prismaClient, resetDb } from "@/test/db";
import { GET } from "./route";

describe("GET /api/circles/[circleId]/invite", () => {
  it("gives a live link to the creator, and nobody else", async () => {
    await resetDb();
    const [owner, member, outsider] = await Promise.all(
      ["owner", "member", "outsider"].map((name) =>
        prismaClient.user.create({
          data: { googleId: name, name, displayName: name },
        }),
      ),
    );
    const circle = await prismaClient.circle.create({
      data: {
        name: "Circle",
        userId: owner.id,
        members: { connect: [{ id: owner.id }, { id: member.id }] },
      },
    });
    const getAs = async (userId?: string) => {
      vi.mocked(getLoggedInUserId).mockResolvedValue(userId);
      const res = await GET(new Request("http://localhost"), {
        params: Promise.resolve({ circleId: circle.id }),
      });
      return { status: res.status, body: await res.json() };
    };

    expect(await getAs(owner.id)).toEqual({
      status: 200,
      body: { invite: null },
    });

    const setInvite = (expiresAt: Date) =>
      prismaClient.circle.update({
        where: { id: circle.id },
        data: { inviteToken: "token", inviteExpiresAt: expiresAt },
      });
    await setInvite(new Date(Date.now() + 60_000));
    const { invite } = (await getAs(owner.id)).body;
    expect(invite.token).toBe("token");
    expect(invite.expiresInMs).toBeGreaterThan(50_000);
    expect(invite.expiresInMs).toBeLessThanOrEqual(60_000);
    for (const [id, expected] of [
      [member.id, 403],
      [outsider.id, 403],
      [undefined, 401],
    ] as const) {
      const { status, body } = await getAs(id);
      expect(status).toBe(expected);
      expect(body).not.toHaveProperty("invite");
    }

    await setInvite(new Date(Date.now() - 1));
    expect((await getAs(owner.id)).body).toEqual({ invite: null });
  });
});
