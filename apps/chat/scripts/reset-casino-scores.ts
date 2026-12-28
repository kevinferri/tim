// Resets casino up/down by deleting players' stats rows. Only previews unless given --yes.
//
//   pnpm casino:reset                                      # preview every circle and game
//   pnpm casino:reset --circle <id> --game texas-holdem    # narrow it to a circle and/or game
//   pnpm casino:reset --yes                                # delete them
//
// Needs DATABASE_URL (locally: prefix with `npx dotenv -e .env.local --`).
// Seated players keep their old number on screen until they leave and sit again.
import { parseArgs } from "node:util";
import { PrismaClient } from "@prisma/client";
import type { TableGame } from "@tim/casino";

const GAMES: Record<TableGame, true> = {
  blackjack: true,
  "texas-holdem": true,
};
const prisma = new PrismaClient();

async function main() {
  // Strict: a mistyped flag throws instead of silently widening the reset.
  const { values } = parseArgs({
    options: {
      circle: { type: "string" },
      game: { type: "string" },
      yes: { type: "boolean", default: false },
    },
  });
  const { circle: circleId, game, yes } = values;

  if (game !== undefined && !Object.hasOwn(GAMES, game)) {
    throw new Error(
      `Unknown game "${game}". Use ${Object.keys(GAMES).join(" or ")}.`,
    );
  }
  if (
    circleId !== undefined &&
    !(await prisma.circle.findUnique({ where: { id: circleId } }))
  ) {
    throw new Error(`No circle with id "${circleId}".`);
  }

  const { host, pathname } = new URL(process.env.DATABASE_URL!);
  console.log(`Database: ${host}${pathname}`);

  const where = { circleId, game };
  const rows = await prisma.casinoPlayerStats.findMany({
    where,
    include: {
      circle: { select: { name: true } },
      user: { select: { name: true, displayName: true } },
    },
    orderBy: [{ circleId: "asc" }, { game: "asc" }, { net: "desc" }],
  });
  console.table(
    rows.map((row) => ({
      circle: row.circle.name,
      circleId: row.circleId,
      game: row.game,
      player: row.user.displayName || row.user.name,
      net: row.net,
      wagered: row.wagered,
      hands: row.handsPlayed,
    })),
  );

  if (!yes) {
    console.log(
      `Preview: ${rows.length} score(s) would be reset. Add --yes to do it.`,
    );
    return;
  }
  const { count } = await prisma.casinoPlayerStats.deleteMany({ where });
  console.log(`Reset ${count} score(s).`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
