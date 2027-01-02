"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { joinCircle } from "@/actions/circles";
import { toMemberChangePayload } from "@/components/circles/member-change-payload";
import {
  RoomType,
  useRoomManagement,
} from "@/components/socket/use-current-user-rooms";
import { SocketEvent, useSocketEmit } from "@/components/socket/use-socket";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { getInitials } from "@/components/ui/user-avatar";

type Props = {
  token: string;
  name: string;
  imageUrl: string | null;
  memberCount: number;
};

export function JoinCircle({ token, name, imageUrl, memberCount }: Props) {
  const router = useRouter();
  const { joinRoom } = useRoomManagement();
  const upsertedCircle = useSocketEmit(SocketEvent.UpsertedCircle);
  const [isJoining, setIsJoining] = useState(false);

  async function handleJoin() {
    setIsJoining(true);

    try {
      const resp = await joinCircle({ token });

      if (resp.error !== undefined) {
        // The page handles a dead link or an existing member. Not router.refresh(): only a full load joins the circle's live room.
        window.location.reload();
        return;
      }

      // CirclesList isn't on this page to join the room for us.
      joinRoom(resp.data.id, RoomType.Circle);
      upsertedCircle.emit(toMemberChangePayload(resp, "Joined"));
      router.push(`/circles/${resp.data.id}`);
    } catch {
      setIsJoining(false);
      toast({
        title: "Couldn’t join the circle",
        description: "Something went wrong. Please try again.",
      });
    }
  }

  return (
    <div className="flex h-dvh w-full flex-col items-center justify-center gap-3 p-3 text-center">
      <Avatar className="size-24 border shadow-sm">
        <AvatarImage src={imageUrl ?? undefined} alt="" />
        <AvatarFallback className="text-3xl">
          {getInitials(name)}
        </AvatarFallback>
      </Avatar>

      <div>
        <div className="max-w-full break-words text-xl">{name}</div>
        <div className="text-sm text-muted-foreground">
          {memberCount} {memberCount === 1 ? "member" : "members"}
        </div>
      </div>

      <Button onClick={handleJoin} disabled={isJoining}>
        Join circle
      </Button>
    </div>
  );
}
