"use client";

import keyBy from "lodash.keyby";
import { GearIcon } from "@radix-ui/react-icons";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSelf } from "@/components/auth/self-provider";
import { useCircleSettings } from "@/components/circles/circle-settings-store";
import {
  CircleMember,
  useTopicMetaContext,
} from "@/components/topics/current-topic-provider";
import { useActiveCircleMembers } from "@/components/dashboard/active-circle-members-store";
import { useUserStatus } from "@/components/dashboard/user-status-store";
import { formatStatus } from "@/lib/status";

type MemberProps = {
  id: string;
  name: string;
  displayName: string;
  isOnline: boolean;
  imageUrl: string;
  isAdmin: boolean;
  createdAt?: Date;
  status: string | null;
  lastStatusUpdate: Date | null;
};

function Member(props: MemberProps) {
  const { topicId } = useTopicMetaContext();
  const { status } = useUserStatus(props.id, {
    status: props.status,
    lastStatusUpdate: props.lastStatusUpdate,
  });

  return (
    <div
      className={`flex gap-3 items-center ${
        props.isOnline ? "" : "text-muted-foreground"
      }`}
    >
      {/* flex drops the inline button's line-box gap so the avatar centers on the text. */}
      <div className="relative flex shrink-0">
        <UserAvatar
          id={props.id}
          topicId={topicId}
          name={props.name}
          displayName={props.displayName}
          imageUrl={props.imageUrl}
          variant={props.isOnline ? "default" : "idle"}
          status={props.status}
          lastStatusUpdate={props.lastStatusUpdate}
          createdAt={props.createdAt}
          isOnline={props.isOnline}
        />
      </div>
      <div className="min-w-0">
        <div>{props.displayName}</div>
        {status && (
          <div className="truncate text-xs text-muted-foreground">
            {formatStatus(status)}
          </div>
        )}
      </div>
      {props.isAdmin && (
        <div className="ml-auto">
          <Badge variant="secondary">Admin</Badge>
        </div>
      )}
    </div>
  );
}

type MembersWithStatus = (CircleMember & { isCreator: boolean })[];

export function CircleMembersHeader() {
  const { circleMembers, circleId } = useTopicMetaContext();
  const self = useSelf();
  const setSettingsTab = useCircleSettings((state) => state.setTab);
  const isCreator = circleMembers.some(
    (member) =>
      member.id === self.id &&
      member.createdCircles.some(({ id }) => id === circleId),
  );

  return (
    <div className="flex items-center justify-center gap-1">
      <span>Circle members</span>
      {isCreator && (
        <Button
          variant="ghost"
          size="iconSm"
          aria-label="Manage members"
          onClick={() => setSettingsTab("members")}
        >
          <GearIcon />
        </Button>
      )}
    </div>
  );
}

export function CircleMembersList() {
  const { circleMembers, circleId } = useTopicMetaContext();
  const { getActiveMembersInCircle } = useActiveCircleMembers();
  const allActiveMembers = keyBy(getActiveMembersInCircle(circleId), "id");

  const onlineMembers: MembersWithStatus = [];
  const offlineMembers: MembersWithStatus = [];

  circleMembers.forEach((u) => {
    const isCreator = u.createdCircles.some(({ id }) => id === circleId);
    const isOnline = Boolean(allActiveMembers[u.id]);

    const user = {
      ...u,
      isCreator,
    };

    if (isOnline) {
      onlineMembers.push(user);
    } else {
      offlineMembers.push(user);
    }
  });

  const sortedOnlineMembers = [...onlineMembers].sort((user) => {
    if (user.isCreator) return -1;

    return 1;
  });

  return (
    <div className="p-3 flex flex-col gap-3">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Online ({sortedOnlineMembers.length})
      </div>
      {sortedOnlineMembers.map((user) => {
        return (
          <Member
            key={user.id}
            id={user.id}
            name={user.name ?? ""}
            displayName={user.displayName}
            imageUrl={user.imageUrl ?? ""}
            isOnline
            isAdmin={user.isCreator}
            createdAt={user.createdAt}
            status={user.status}
            lastStatusUpdate={user.lastStatusUpdate}
          />
        );
      })}

      <div className="mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Offline ({offlineMembers.length})
      </div>
      {offlineMembers.map((user) => {
        return (
          <Member
            key={user.id}
            id={user.id}
            name={user.name ?? ""}
            displayName={user.displayName}
            imageUrl={user.imageUrl ?? ""}
            isOnline={false}
            isAdmin={user.isCreator}
            createdAt={user.createdAt}
            status={user.status}
            lastStatusUpdate={user.lastStatusUpdate}
          />
        );
      })}
    </div>
  );
}
