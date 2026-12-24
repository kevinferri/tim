import { NextResponse } from "next/server";
import type { TableGame } from "@tim/casino";
import {
  isCircleAdmin,
  requireCircleMember,
  setGameEnabled,
  type CircleRouteContext,
} from "@/games/game-room/server";
import { ApiError, apiRoute } from "@/lib/api";
import { getCasinoGameState } from "./model";
import { getUpDownStandings } from "./standings";

/** A casino game's API route: whether it's on, its standings, and the admin's switch. */
export function casinoGameRoute(game: TableGame) {
  const GET = apiRoute(
    async (request: Request, context: CircleRouteContext) => {
      const { userId, circleId } = await requireCircleMember(context);
      if (new URL(request.url).searchParams.get("view") === "standings") {
        return NextResponse.json({
          standings: await getUpDownStandings(circleId, game),
        });
      }
      return NextResponse.json(
        await getCasinoGameState(circleId, userId, game),
      );
    },
  );

  const POST = apiRoute(
    async (request: Request, context: CircleRouteContext) => {
      const { userId, circleId } = await requireCircleMember(context);
      const body = (await request.json().catch(() => null)) as {
        action?: string;
      } | null;

      if (body?.action === "enable" || body?.action === "disable") {
        if (!(await isCircleAdmin(circleId, userId))) throw new ApiError(403);
        // Turning it off doesn't kick anyone already at the table.
        await setGameEnabled(circleId, game, body.action === "enable");
        return NextResponse.json({ ok: true });
      }

      throw new ApiError(400);
    },
  );

  return { GET, POST };
}
