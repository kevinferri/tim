import { TopicReadState } from "@tim/db-types";
import { pgClient } from "./client";

type TopicReadStateArgs = Pick<TopicReadState, "userId" | "topicId">;

const FOREIGN_KEY_VIOLATION = "23503";

// Returns false when there's nothing to mark: the topic is gone, or the user isn't in its circle (a removed member's closing tab must not bring back the read state removal deleted). lastReadAt comes from the DB clock so it compares cleanly against messages.createdAt (also DB-assigned).
export async function markTopicRead({
  userId,
  topicId,
}: TopicReadStateArgs): Promise<boolean> {
  try {
    // The lock makes a removal in progress finish first, so this can't write a row it just missed.
    const { rowCount } = await pgClient.raw(
      `INSERT INTO "topic_read_states" ("topicId", "userId", "lastReadAt")
       SELECT t."id", m."B", now()
       FROM "topics" t
       JOIN "_circleMembershipsForUser" m ON m."A" = t."circleId"
       WHERE t."id" = ? AND m."B" = ?
       FOR KEY SHARE OF m
       ON CONFLICT ("userId", "topicId") DO UPDATE SET "lastReadAt" = now()`,
      [topicId, userId],
    );

    return rowCount > 0;
  } catch (err) {
    if ((err as { code?: string }).code === FOREIGN_KEY_VIOLATION) {
      return false;
    }

    throw err;
  }
}
