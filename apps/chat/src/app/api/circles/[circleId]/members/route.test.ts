import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getLoggedInUserId: vi.fn() }));

import { getLoggedInUserId } from "@/lib/session";
import { prismaClient, resetDb } from "@/test/db";
import { GET } from "./route";

describe("GET /api/circles/[circleId]/members", () => {
  it("lists members to members only, without their emails", async () => {
    await resetDb();
    const [owner, outsider] = await Promise.all(
      ["owner", "outsider"].map((name) =>
        prismaClient.user.create({
          data: {
            googleId: name,
            name,
            displayName: name,
            email: `${name}@example.com`,
          },
        }),
      ),
    );
    const circle = await prismaClient.circle.create({
      data: {
        name: "Circle",
        userId: owner.id,
        members: { connect: [{ id: owner.id }] },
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
      body: {
        members: [
          { id: owner.id, name: "owner", displayName: "owner", imageUrl: null },
        ],
      },
    });
    expect((await getAs(outsider.id)).status).toBe(403);
    expect((await getAs(undefined)).status).toBe(401);
  });
});
