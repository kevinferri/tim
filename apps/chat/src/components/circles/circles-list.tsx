"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Circle } from "@prisma/client";
import { useSelf } from "@/components/auth/self-provider";
import { toast } from "@/components/ui/use-toast";
import {
  SocketEvent,
  useSocketEmit,
  useSocketHandler,
} from "@/components/socket/use-socket";
import { RoomType } from "@/components/socket/use-current-user-rooms";
import { ToastAction } from "@/components/ui/toast";
import { useParams, useRouter } from "next/navigation";
import { getInitials, UserAvatar } from "@/components/ui/user-avatar";
import { useActiveCircleMembers } from "@/components/dashboard/active-circle-members-store";
import { Routes } from "@/routes";
import { useCoalescedRefresh } from "@/lib/hooks/use-coalesced-refresh";
import { useUnreadCircles } from "@/components/dashboard/unread-topics-store";
import { MessageProps } from "@/components/topics/message";
import { useEffect } from "react";

type Props = {
  existingCircles?: Circle[];
  unreadCircleIds: Record<string, boolean>;
  mutedTopicIds: Record<string, boolean>;
};

type NewCircleHandlerProps = {
  id: string;
  defaultTopicId?: string;
  name: string;
  isEdit: boolean;
  hasJoined?: boolean;
  hasLeft?: boolean;
  prevMembers: string[];
  members: string[];
  createdBy: {
    displayName: string;
    id: string;
  };
};

type DeletedCircleHandlerProps = {
  id: string;
  name: string;
  members: string[];
  deletedBy: {
    displayName: string;
    id: string;
  };
};

export function CirclesList(props: Props) {
  const self = useSelf();
  const router = useRouter();
  const refresh = useCoalescedRefresh();
  const params = useParams();
  const joinRoom = useSocketEmit(SocketEvent.JoinRoom);
  const leaveRoom = useSocketEmit(SocketEvent.LeaveRoom);
  const { getActiveMembersInCircle } = useActiveCircleMembers();
  const { unreadCircles, hydrateUnreadCircles, setCircleUnread } =
    useUnreadCircles();

  useEffect(() => {
    hydrateUnreadCircles(
      props.unreadCircleIds,
      params.circleId as string | undefined,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.unreadCircleIds]);

  useSocketHandler<MessageProps & { circleId?: string }>(
    SocketEvent.SendMessage,
    (message) => {
      if (
        !message.circleId ||
        message.circleId === params.circleId ||
        message.sentBy?.id === self.id ||
        props.mutedTopicIds[message.topicId!]
      ) {
        return;
      }

      setCircleUnread(message.circleId, true);
    },
  );

  useSocketHandler<NewCircleHandlerProps>(
    SocketEvent.UpsertedCircle,
    (payload) => {
      refresh();

      const createdBySelf = payload.createdBy.id === self.id;
      const name = createdBySelf ? "You" : payload.createdBy.displayName;
      const isInCircle = payload.members.includes(self.id);
      const wasInCircle = payload.prevMembers.includes(self.id);
      const link = `/circles/${payload.id}/topics/${payload.defaultTopicId}`;

      if (payload.isEdit && createdBySelf) return;

      if (wasInCircle && !isInCircle) {
        leaveRoom.emit({ id: payload.id, roomType: RoomType.Circle });

        if (payload.id === params.circleId) {
          router.push(Routes.Home);

          if (!payload.hasLeft) {
            toast({
              title: `Removed from a circle`,
              description: `${name} removed you from "${payload.name}"`,
            });
          }
        }
        return;
      }

      if (!payload.isEdit || (isInCircle && !wasInCircle)) {
        joinRoom.emit({ id: payload.id, roomType: RoomType.Circle });

        // They joined by link themselves, in this tab or another.
        if (payload.hasJoined) return;

        toast({
          title: payload.isEdit ? `Added to a circle` : `New circle created`,
          description: payload.isEdit
            ? `${name} added you to "${payload.name}"`
            : `${name} created a new circle called "${payload.name}"`,
          action: (
            <ToastAction
              altText="Go there now"
              onClick={() => {
                router.push(link);
              }}
            >
              Go there now
            </ToastAction>
          ),
        });
      }
    },
  );

  useSocketHandler<DeletedCircleHandlerProps>(
    SocketEvent.DeletedCircle,
    (payload) => {
      leaveRoom.emit({ id: payload.id, roomType: RoomType.Circle });

      const deletedBySelf = payload.deletedBy.id === self.id;
      const name = deletedBySelf ? "You" : payload.deletedBy.displayName;

      toast({
        title: `Circle deleted`,
        description: `${name} deleted the circle called "${payload.name}"`,
      });

      if (payload.id === params.circleId) {
        router.push(Routes.Home);
      }

      refresh();
    },
  );

  return (
    <>
      {props.existingCircles?.map((circle) => {
        const activeUsers = getActiveMembersInCircle(circle.id);
        const isCurrentCircle = params.circleId === circle.id;
        const showUnread = unreadCircles[circle.id] && !isCurrentCircle;

        return (
          <TooltipProvider key={circle.id}>
            <Tooltip delayDuration={100}>
              <TooltipTrigger>
                <Link
                  href={`/circles/${circle.id}/topics/${circle.defaultTopicId}`}
                  // block: browsers disagree on where an inline link's corners are, which misplaces the badges.
                  className="relative block"
                >
                  <Avatar
                    className={`active:border ${
                      isCurrentCircle
                        ? "border shadow-glow"
                        : "shadow-lg hover:opacity-80"
                    }`}
                  >
                    <AvatarImage
                      src={circle.imageUrl ?? undefined}
                      alt={circle.name}
                    />
                    <AvatarFallback>
                      <div className="mt-[1.5px]">
                        {getInitials(circle.name)}
                      </div>
                    </AvatarFallback>
                  </Avatar>
                  {activeUsers.length > 0 && (
                    <div
                      style={{
                        position: "absolute",
                        top: "-4px",
                        right: "-4px",
                      }}
                      className="border w-[16px] h-[16px] text-[10px] rounded-full bg-purple-500 text-slate-100 flex items-center justify-center"
                    >
                      {activeUsers.length}
                    </div>
                  )}
                  {showUnread && (
                    <div
                      aria-label="Unread messages"
                      className="absolute right-0 bottom-0 inline-flex h-3 w-3 rounded-full border bg-mention"
                    />
                  )}
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right" className="p-2" sideOffset={8}>
                <div className="flex flex-col gap-2">
                  <div className="text-sm leading-none">{circle.name}</div>
                  {activeUsers.length > 0 && (
                    <div className="flex gap-1">
                      {activeUsers.map((user) => {
                        return (
                          <UserAvatar
                            size="xs"
                            showStatus={false}
                            key={user.id}
                            id={user.id}
                            name={user.name}
                            displayName={user.displayName}
                            imageUrl={user.imageUrl}
                            createdAt={user.createdAt}
                            status={user.status}
                            lastStatusUpdate={user.lastStatusUpdate}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      })}
    </>
  );
}
