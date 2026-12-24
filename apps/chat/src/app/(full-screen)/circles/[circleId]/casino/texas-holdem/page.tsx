import { cache } from "react";
import { prismaClient } from "@/lib/prisma/client";
import { getLoggedInUserId } from "@/lib/session";
import { NotFound } from "@/components/dashboard/not-found";
import { DEFAULT_TITLE } from "@/lib/constants";
import { TexasHoldemTable } from "@/games/texas-holdem";
import { getTexasHoldemState } from "@/games/texas-holdem/server";

type Props = {
  params: Promise<{ circleId: string }>;
};

const getCircle = cache(async (circleId: string) => {
  const userId = await getLoggedInUserId();
  const circle = await prismaClient.circle.getByIdForUser({
    userId,
    circleId,
    select: { id: true, name: true, imageUrl: true },
  });
  return circle && userId
    ? { ...circle, ...(await getTexasHoldemState(circle.id, userId)) }
    : null;
});

export async function generateMetadata({ params }: Props) {
  const { circleId } = await params;
  const circle = await getCircle(circleId);
  return { title: circle ? `${circle.name} - Texas Hold ’em` : DEFAULT_TITLE };
}

export default async function TexasHoldemPage({ params }: Props) {
  const { circleId } = await params;
  const circle = await getCircle(circleId);

  return circle ? (
    <TexasHoldemTable
      circleId={circle.id}
      circleName={circle.name}
      circleImageUrl={circle.imageUrl}
      enabled={circle.enabled}
      isAdmin={circle.isAdmin}
      // Remounts on turning it on, so the table watches afresh.
      key={String(circle.enabled)}
    />
  ) : (
    <div className="flex h-dvh w-full">
      <NotFound copy="Circle not found" />
    </div>
  );
}
