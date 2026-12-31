-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "gameEvent" JSONB;

-- Casino sit-down invites used to be stored as a slash command whose mediaUrl was the table's path.
UPDATE "messages"
SET "gameEvent" = jsonb_build_object(
      'type', 'sat',
      'game', split_part("mediaUrl", '/', 5),
      'circleId', split_part("mediaUrl", '/', 3)
    ),
    "mediaUrl" = NULL,
    "command" = NULL
WHERE "command" IN ('blackjack', 'holdem')
  AND "mediaUrl" ~ '^/circles/[^/]+/casino/(blackjack|texas-holdem)$';
