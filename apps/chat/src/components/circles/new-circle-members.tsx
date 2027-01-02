"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useSelf } from "@/components/auth/self-provider";
import {
  CircleMembersPanel,
  CircleMemberSummary,
  membersQueryKey,
} from "@/components/circles/circle-members-panel";
import { SocketEvent, useSocketHandler } from "@/components/socket/use-socket";

async function fetchMembers(circleId: string) {
  const res = await fetch(`/api/circles/${circleId}/members`);
  if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
  return ((await res.json()) as { members: CircleMemberSummary[] }).members;
}

// A new circle isn't the page's circle, so the page refresh doesn't cover its members.
export function NewCircleMembers({ circleId }: { circleId: string }) {
  const self = useSelf();
  const queryClient = useQueryClient();
  const { data: members = [self] } = useQuery({
    queryKey: membersQueryKey(circleId),
    queryFn: () => fetchMembers(circleId),
  });

  // Someone may join by the link while this is open.
  useSocketHandler<{ id: string }>(SocketEvent.UpsertedCircle, ({ id }) => {
    if (id !== circleId) return;
    queryClient.invalidateQueries({ queryKey: membersQueryKey(circleId) });
  });

  return (
    <CircleMembersPanel
      circleId={circleId}
      creatorId={self.id}
      members={members}
      // The submitted form took focus with it, which would leave a ring around the whole dialog.
      autoFocusInvite
    />
  );
}
