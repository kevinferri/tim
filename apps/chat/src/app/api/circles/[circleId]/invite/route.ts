import { NextResponse } from "next/server";
import { ApiError, apiRoute } from "@/lib/api";
import { prismaClient } from "@/lib/prisma/client";
import {
  requireCircleMember,
  type CircleRouteContext,
} from "@/games/game-room/server";

export type CircleInvite = { token: string; expiresAt: string };

// Only the creator can see the link.
export const GET = apiRoute(
  async (_request: Request, context: CircleRouteContext) => {
    const { circleId, userId } = await requireCircleMember(context);
    const circle = await prismaClient.circle.findUnique({
      where: { id: circleId, userId },
      select: { inviteToken: true, inviteExpiresAt: true },
    });
    if (!circle) throw new ApiError(403);

    const { inviteToken, inviteExpiresAt } = circle;
    const invite: CircleInvite | null =
      inviteToken && inviteExpiresAt && inviteExpiresAt > new Date()
        ? { token: inviteToken, expiresAt: inviteExpiresAt.toISOString() }
        : null;
    return NextResponse.json({ invite });
  },
);
