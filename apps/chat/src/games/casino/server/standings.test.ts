import { beforeEach, describe, expect, it } from "vitest";
import { prismaClient, resetDb } from "@/test/db";
import { getUpDownStandings } from "./standings";

beforeEach(resetDb);

async function createUser(name: string) {
  return prismaClient.user.create({
    data: {
      googleId: `google-${crypto.randomUUID()}`,
      name,
      displayName: name,
      email: `${crypto.randomUUID()}@example.com`,
    },
  });
}

async function createCircle(ownerId: string) {
  return prismaClient.circle.create({
    data: { name: "Casino Circle", userId: ownerId },
  });
}

type Stats = {
  circleId: string;
  userId: string;
  game: string;
  net: number;
  wagered?: number;
  handsPlayed?: number;
};

const record = (rows: Stats[]) =>
  prismaClient.casinoPlayerStats.createMany({
    data: rows.map((r) => ({ wagered: 100, handsPlayed: 5, ...r })),
  });

const nets = (rows: Awaited<ReturnType<typeof getUpDownStandings>>) =>
  rows.map((r) => [r.user.displayName, r.net]);

describe("getUpDownStandings", () => {
  it("ranks each game on its own hands, sorted by net", async () => {
    const [ada, bo, cy] = await Promise.all(
      ["Ada", "Bo", "Cy"].map(createUser),
    );
    const circle = await createCircle(ada.id);
    const circleId = circle.id;
    await record([
      { circleId, userId: ada.id, game: "blackjack", net: -300 },
      { circleId, userId: ada.id, game: "texas-holdem", net: 900 },
      { circleId, userId: bo.id, game: "blackjack", net: 450 },
      { circleId, userId: bo.id, game: "texas-holdem", net: -50 },
      // Cy has only ever played hold 'em.
      { circleId, userId: cy.id, game: "texas-holdem", net: 120 },
    ]);

    expect(nets(await getUpDownStandings(circleId, "blackjack"))).toEqual([
      ["Bo", 450],
      ["Ada", -300],
    ]);
    expect(nets(await getUpDownStandings(circleId, "texas-holdem"))).toEqual([
      ["Ada", 900],
      ["Cy", 120],
      ["Bo", -50],
    ]);
  });

  it("returns hands and amount wagered, and breaks a tie by hands played", async () => {
    const [ada, bo] = await Promise.all(["Ada", "Bo"].map(createUser));
    const { id: circleId } = await createCircle(ada.id);
    const game = "blackjack";
    await record([
      { circleId, userId: ada.id, game, net: 10, wagered: 40, handsPlayed: 2 },
      { circleId, userId: bo.id, game, net: 10, wagered: 350, handsPlayed: 7 },
    ]);

    const rows = await getUpDownStandings(circleId, game);

    expect(
      rows.map((r) => [r.user.displayName, r.wagered, r.handsPlayed]),
    ).toEqual([
      ["Bo", 350, 7],
      ["Ada", 40, 2],
    ]);
  });

  it("leaves out other circles and players with no hands", async () => {
    const [ada, bo] = await Promise.all(["Ada", "Bo"].map(createUser));
    const circle = await createCircle(ada.id);
    const other = await createCircle(ada.id);
    const game = "blackjack";
    await record([
      { circleId: other.id, userId: ada.id, game, net: 9_000 },
      { circleId: circle.id, userId: bo.id, game, net: 0, handsPlayed: 0 },
    ]);

    await expect(getUpDownStandings(circle.id, game)).resolves.toEqual([]);
  });
});
