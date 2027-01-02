-- AlterTable: links are now made on request, and last an hour.
ALTER TABLE "circles" ADD COLUMN "inviteExpiresAt" TIMESTAMP(3),
ALTER COLUMN "inviteToken" DROP NOT NULL,
ALTER COLUMN "inviteToken" DROP DEFAULT;

-- Turn off the permanent links.
UPDATE "circles" SET "inviteToken" = NULL;
