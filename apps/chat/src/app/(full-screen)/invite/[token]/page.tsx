import { cache } from "react";
import { z } from "zod";
import { redirect } from "next/navigation";
import { prismaClient } from "@/lib/prisma/client";
import { getLoggedInUserId } from "@/lib/session";
import { DEFAULT_TITLE } from "@/lib/constants";
import { NotFound } from "@/components/dashboard/not-found";
import { JoinCircle } from "@/components/circles/join-circle";

type Props = {
  params: Promise<{ token: string }>;
};

const getInvite = cache(async (token: string) => {
  // Postgres throws on some garbled URLs, such as /invite/%00.
  if (!z.string().uuid().safeParse(token).success) return null;

  return prismaClient.circle.getByInviteToken({
    userId: await getLoggedInUserId(),
    token,
  });
});

export async function generateMetadata({ params }: Props) {
  const circle = await getInvite((await params).token);
  return { title: circle ? `Join ${circle.name}` : DEFAULT_TITLE };
}

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  const circle = await getInvite(token);

  if (circle?.isMember) redirect(`/circles/${circle.id}`);

  if (!circle) {
    return (
      <div className="flex h-dvh w-full">
        <NotFound copy="This invite link doesn’t work anymore" />
      </div>
    );
  }

  return (
    <JoinCircle
      token={token}
      name={circle.name}
      imageUrl={circle.imageUrl}
      memberCount={circle.memberCount}
    />
  );
}
