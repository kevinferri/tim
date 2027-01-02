import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/api";
import { prismaClient } from "@/lib/prisma/client";
import {
  requireCircleMember,
  type CircleRouteContext,
} from "@/games/game-room/server";

export const GET = apiRoute(
  async (_request: Request, context: CircleRouteContext) => {
    const { circleId } = await requireCircleMember(context);
    const { members } = await prismaClient.circle.findUniqueOrThrow({
      where: { id: circleId },
      select: {
        members: {
          select: { id: true, name: true, displayName: true, imageUrl: true },
        },
      },
    });
    return NextResponse.json({ members });
  },
);
