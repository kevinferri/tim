"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { addCircleMember, removeCircleMember } from "@/actions/circles";
import { useSelf } from "@/components/auth/self-provider";
import { InviteLink, inviteQueryKey } from "@/components/circles/invite-link";
import {
  MemberChange,
  toMemberChangePayload,
} from "@/components/circles/member-change-payload";
import { SocketEvent, useSocketEmit } from "@/components/socket/use-socket";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";
import { useCoalescedRefresh } from "@/lib/hooks/use-coalesced-refresh";

export type CircleMemberSummary = {
  id: string;
  name: string | null;
  displayName: string;
  imageUrl: string | null;
};

type Props = {
  circleId: string;
  creatorId: string;
  members: CircleMemberSummary[];
  autoFocusInvite?: boolean;
  // For a list the page refresh doesn't cover.
  onChange?: (member: CircleMemberSummary, verb: "Added" | "Removed") => void;
};

const ERRORS: Record<NonNullable<MemberChange["error"]>, string> = {
  "invalid-email": "Enter a valid email address.",
  "no-account": "No account with that email. Send them an invite link instead.",
  "already-member": "They're already in this circle.",
  "not-member": "They're no longer in this circle.",
  forbidden: "Only the circle's creator can change its members.",
};

export function CircleMembersPanel({
  circleId,
  creatorId,
  members,
  autoFocusInvite,
  onChange,
}: Props) {
  const queryClient = useQueryClient();
  const self = useSelf();
  const refresh = useCoalescedRefresh();
  const upsertedCircle = useSocketEmit(SocketEvent.UpsertedCircle);
  const [email, setEmail] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  const isCreator = self.id === creatorId;
  const sortedMembers = [...members].sort(
    (a, b) =>
      Number(b.id === creatorId) - Number(a.id === creatorId) ||
      a.displayName.localeCompare(b.displayName),
  );

  async function change(
    request: () => Promise<MemberChange>,
    verb: "Added" | "Removed",
  ) {
    setPending(true);
    setResult(null);

    try {
      const resp = await request();

      if (resp.error !== undefined) {
        setResult({ text: ERRORS[resp.error], isError: true });
        if (resp.error !== "not-member") return false;
        refresh();
        return true;
      }

      upsertedCircle.emit(toMemberChangePayload(resp, verb));
      onChange?.(resp.changedMember, verb);
      // Removing someone cancels the link.
      if (verb === "Removed") {
        queryClient.invalidateQueries({ queryKey: inviteQueryKey(circleId) });
      }
      refresh();
      setResult({
        text: `${verb} ${resp.changedMember.displayName}.`,
        isError: false,
      });
      return true;
    } catch {
      setResult({
        text: "Something went wrong. Please try again.",
        isError: true,
      });
      return false;
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!isCreator && (
        <p className="text-sm text-muted-foreground">
          Only the circle&rsquo;s creator can add or remove members.
        </p>
      )}

      {isCreator && (
        <InviteLink circleId={circleId} autoFocus={autoFocusInvite} />
      )}

      {isCreator && (
        <form
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            setConfirmingId(null);
            const added = await change(
              () => addCircleMember({ circleId, email }),
              "Added",
            );
            if (added) setEmail("");
          }}
        >
          <Label htmlFor="member-email">Add by email</Label>
          <div className="flex gap-2">
            <Input
              id="member-email"
              type="email"
              autoComplete="off"
              placeholder="name@gmail.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setResult(null);
              }}
            />
            <Button
              variant="outline"
              type="submit"
              disabled={pending || !email.trim()}
            >
              Add
            </Button>
          </div>
          {/* Inside the form and unsized, so it takes no space while empty but stays mounted for screen readers. */}
          <p
            role="status"
            className={cn(
              "text-sm",
              result && "pt-2",
              result?.isError
                ? "text-red-600 dark:text-red-400"
                : "text-muted-foreground",
            )}
          >
            {result?.text}
          </p>
        </form>
      )}

      <ul className="flex flex-col gap-3">
        {sortedMembers.map((member) => (
          <li key={member.id} className="flex items-center gap-3">
            <UserAvatar
              {...member}
              size="sm"
              status={null}
              lastStatusUpdate={null}
              showStatus={false}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">
                {member.displayName}
                {member.id === self.id && " (you)"}
              </div>
              {member.name && member.name !== member.displayName && (
                <div className="truncate text-xs text-muted-foreground">
                  {member.name}
                </div>
              )}
            </div>

            {member.id === creatorId ? (
              <Badge variant="secondary">Admin</Badge>
            ) : !isCreator ? null : confirmingId === member.id ? (
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  // Not on Remove: a held Enter would confirm straight away.
                  autoFocus
                  onClick={() => setConfirmingId(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={pending}
                  aria-label={`Confirm removing ${member.displayName}`}
                  onClick={async (event) => {
                    // This sits where the first Remove button was, so a double-click there would land here.
                    if (event.detail > 1) return;
                    const removed = await change(
                      () =>
                        removeCircleMember({
                          circleId,
                          memberId: member.id,
                        }),
                      "Removed",
                    );
                    if (removed) setConfirmingId(null);
                  }}
                >
                  Remove
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove ${member.displayName}`}
                onClick={() => {
                  setConfirmingId(member.id);
                  setResult(null);
                }}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
