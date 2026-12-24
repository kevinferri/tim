import { TableGame } from "@tim/casino";
import {
  HandRecord,
  PlayerStanding,
  loadStanding,
  recordHand,
} from "../db/casino-stats";

export type { HandRecord, PlayerStanding };

/** Where each player's all-time up/down in each game lives; written only when a round settles. */
export interface NetStore {
  load(
    circleId: string,
    userId: string,
    game: TableGame,
  ): Promise<PlayerStanding>;
  record(hand: HandRecord): Promise<void>;
}

export const dbNetStore: NetStore = {
  load: loadStanding,
  record: recordHand,
};

/** For unit tests. */
export class InMemoryNetStore implements NetStore {
  private nets = new Map<string, number>();
  private playedAt = new Map<string, number>();

  async load(
    circleId: string,
    userId: string,
    game: TableGame,
  ): Promise<PlayerStanding> {
    const playedAt = this.playedAt.get(`${circleId}:${userId}`);
    return {
      net: this.nets.get(`${circleId}:${userId}:${game}`) ?? 0,
      msSinceLastHand: playedAt === undefined ? null : Date.now() - playedAt,
    };
  }

  async record({ circleId, userId, game, net }: HandRecord) {
    const key = `${circleId}:${userId}:${game}`;
    this.nets.set(key, (this.nets.get(key) ?? 0) + net);
    this.playedAt.set(`${circleId}:${userId}`, Date.now());
  }
}
