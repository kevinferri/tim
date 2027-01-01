-- AlterTable: the volatile default gives every existing circle its own token.
ALTER TABLE "circles" ADD COLUMN "inviteToken" TEXT NOT NULL DEFAULT (gen_random_uuid())::text;

-- CreateIndex
CREATE UNIQUE INDEX "circles_inviteToken_key" ON "circles"("inviteToken");
