"use client";

import { useState } from "react";
import { CopyIcon } from "@radix-ui/react-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { createCircleInvite } from "@/actions/circles";
import { useSelf } from "@/components/auth/self-provider";
import type { CircleInvite } from "@/app/api/circles/[circleId]/invite/route";
import {
  SocketEvent,
  useSocketEmit,
  useSocketHandler,
} from "@/components/socket/use-socket";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useNow } from "@/lib/hooks/use-now";
import { PRESS } from "@/lib/press";
import { cn } from "@/lib/utils";

export const inviteQueryKey = (circleId: string) => ["circle-invite", circleId];

async function fetchInvite(circleId: string) {
  const res = await fetch(`/api/circles/${circleId}/invite`);
  if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
  return ((await res.json()) as { invite: CircleInvite | null }).invite;
}

type Props = {
  circleId: string;
  autoFocus?: boolean;
};

export function InviteLink({ circleId, autoFocus }: Props) {
  const queryClient = useQueryClient();
  const self = useSelf();
  const upsertedCircle = useSocketEmit(SocketEvent.UpsertedCircle);
  const now = useNow();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [justCreated, setJustCreated] = useState(false);
  const [result, setResult] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  const { data, dataUpdatedAt, isFetching, isError } = useQuery({
    queryKey: inviteQueryKey(circleId),
    queryFn: () => fetchInvite(circleId),
    refetchOnMount: "always",
    // In case this tab was offline for the event below.
    refetchOnWindowFocus: "always",
  });

  // Another tab or device may have replaced the link, or removed someone, which cancels it.
  useSocketHandler<{ id: string }>(SocketEvent.UpsertedCircle, ({ id }) => {
    if (id !== circleId) return;
    queryClient.invalidateQueries({ queryKey: inviteQueryKey(circleId) });
  });

  // useNow can be up to a minute behind the response.
  const elapsedMs = Math.max(0, (now ?? 0) - dataUpdatedAt);
  const minutesLeft = data
    ? Math.ceil((data.expiresInMs - elapsedMs) / 60_000)
    : 0;
  const isActive = minutesLeft > 0;
  // Blank while refetching, so a link that was just cancelled can't be copied.
  const link =
    data && isActive && !isFetching
      ? `${window.location.origin}/invite/${data.token}`
      : "";

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(link);
      setResult({ text: "Link copied.", isError: false });
    } catch {
      setResult({ text: "Couldn’t copy the link.", isError: true });
    }
  }

  async function handleCreate() {
    setPending(true);
    setResult(null);
    try {
      if (!(await createCircleInvite({ circleId }))) throw new Error();
      // Only to the creator's own tabs: nobody else can see the link.
      upsertedCircle.emit({
        id: circleId,
        createdBy: { id: self.id },
        prevMembers: [self.id],
        members: [self.id],
        isEdit: true,
      });
      await queryClient.invalidateQueries({
        queryKey: inviteQueryKey(circleId),
      });
      setJustCreated(true);
      setConfirming(false);
    } catch {
      setResult({
        text: "Something went wrong. Please try again.",
        isError: true,
      });
    } finally {
      setPending(false);
    }
  }

  const expiry = isActive
    ? `Expires in ${minutesLeft} ${minutesLeft === 1 ? "minute" : "minutes"}.`
    : "";
  const error = result?.isError
    ? result.text
    : isError
      ? "Couldn’t load the link."
      : null;
  const activeText = confirming
    ? "The current link will stop working."
    : [result?.text, expiry].filter(Boolean).join(" ");
  const status = error ?? (isActive ? activeText : "");

  return (
    <div>
      <Label htmlFor="invite-link">Invite link</Label>
      <div className="flex gap-2">
        {!isActive && !isFetching ? (
          <Button
            key="create"
            id="invite-link"
            variant="outline"
            type="button"
            autoFocus={autoFocus}
            disabled={pending}
            onClick={handleCreate}
          >
            Create invite link
          </Button>
        ) : (
          <div className="relative flex-1">
            <Input
              id="invite-link"
              readOnly
              autoFocus={autoFocus}
              value={link}
              className="pr-8"
              onFocus={(event) => event.target.select()}
            />
            {isActive && !confirming && (
              <button
                type="button"
                // The button that made the link is gone, and took focus with it.
                autoFocus={justCreated}
                disabled={!link}
                onClick={handleCopy}
                className={cn(
                  "absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground transition hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
                  PRESS,
                )}
              >
                <CopyIcon width={16} height={16} />
                <span className="sr-only">Copy</span>
              </button>
            )}
          </div>
        )}
        {isActive && confirming && (
          <>
            <Button
              key="cancel"
              variant="ghost"
              type="button"
              // Not on New link: a held Enter would confirm straight away.
              autoFocus
              onClick={() => {
                setConfirming(false);
                setResult(null);
              }}
            >
              Cancel
            </Button>
            <Button
              key="confirm"
              variant="destructive"
              type="button"
              disabled={pending}
              onClick={(event) => {
                // This sits where the first New link button was, so a double-click there would land here.
                if (event.detail > 1) return;
                handleCreate();
              }}
            >
              New link
            </Button>
          </>
        )}
        {isActive && !confirming && (
          <Button
            key="new"
            variant="outline"
            type="button"
            onClick={() => {
              setConfirming(true);
              setResult(null);
            }}
          >
            New link
          </Button>
        )}
      </div>
      <p
        role="status"
        className={cn(
          "text-sm",
          status && "pt-2",
          error ? "text-red-600 dark:text-red-400" : "text-muted-foreground",
        )}
      >
        {status}
      </p>
    </div>
  );
}
