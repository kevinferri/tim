"use client";

import { leaveCircle } from "@/actions/circles";
import { SocketEvent, useSocketEmit } from "@/components/socket/use-socket";
import { CircleDangerPanel } from "@/components/circles/circle-danger-panel";
import { toMemberChangePayload } from "@/components/circles/member-change-payload";
import { toast } from "@/components/ui/use-toast";

type Props = {
  circleId: string;
  circleName: string;
  onLeft: () => void;
};

export function LeaveCirclePanel({ circleId, circleName, onLeft }: Props) {
  const upsertedCircle = useSocketEmit(SocketEvent.UpsertedCircle);

  async function handleLeave() {
    try {
      const resp = await leaveCircle({ circleId });
      if (resp.error !== undefined) throw new Error(resp.error);

      onLeft();
      // CirclesList handles this in every tab, this one included, and goes home from there.
      upsertedCircle.emit(toMemberChangePayload(resp, "Left"));
    } catch {
      toast({
        title: "Couldn’t leave the circle",
        description: "Something went wrong. Please try again.",
      });
    }
  }

  return (
    <CircleDangerPanel
      action="Leave"
      circleName={circleName}
      title="Leave this circle"
      description="You’ll lose access to its topics, messages, and highlights. Your messages stay."
      confirmDescription="You’ll need the invite link, or to be added again, to come back."
      onConfirm={handleLeave}
    />
  );
}
