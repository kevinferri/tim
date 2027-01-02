import { NextResponse } from "next/server";
import { ApiError, apiRoute } from "@/lib/api";
import { prismaClient } from "@/lib/prisma/client";
import {
  requireCircleMember,
  type CircleRouteContext,
} from "@/games/game-room/server";

// The time left, not when it expires: the browser's clock may be wrong.
export type CircleInvite = { token: string; expiresInMs: number };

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
    const expiresInMs = (inviteExpiresAt?.getTime() ?? 0) - Date.now();
    const invite: CircleInvite | null =
      inviteToken && expiresInMs > 0
        ? { token: inviteToken, expiresInMs }
        : null;
    return NextResponse.json({ invite });
  },
);
