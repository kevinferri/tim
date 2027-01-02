"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LockClosedIcon, PlusIcon } from "@radix-ui/react-icons";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { upsertCircle } from "@/actions/circles";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Circle } from "@prisma/client";
import { useSelf } from "@/components/auth/self-provider";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { SocketEvent, useSocketEmit } from "@/components/socket/use-socket";
import { getInitials } from "@/components/ui/user-avatar";
import { uploadMedia } from "@/actions/media";
import { cn, toBase64 } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CircleMembersPanel,
  CircleMemberSummary,
} from "@/components/circles/circle-members-panel";
import { CircleDialogFooter } from "@/components/circles/circle-dialog-footer";
import { DeleteCirclePanel } from "@/components/circles/delete-circle-panel";
import { LeaveCirclePanel } from "@/components/circles/leave-circle-panel";
import {
  CircleSettingsTab,
  useCircleSettings,
} from "@/components/circles/circle-settings-store";

// One height for every tab, so switching doesn't resize the dialog. The negative margin leaves room for focus rings inside the scroll area.
const PANEL =
  "-mx-2 flex h-[min(24rem,60dvh)] flex-col overflow-y-auto px-2 themed-scrollbar";
const TAB_CONTENT = cn(PANEL, "pt-4 data-[state=inactive]:hidden");

type Props = {
  trigger?: React.ReactNode;
  existingCircle?: Pick<
    Circle,
    "id" | "name" | "description" | "userId" | "imageUrl"
  > & {
    members: CircleMemberSummary[];
  };
};

export const UpsertCircleForm = ({ trigger, existingCircle }: Props) => {
  const self = useSelf();
  const upsertedCircle = useSocketEmit(SocketEvent.UpsertedCircle);
  const [createOpen, setCreateOpen] = useState(false);
  // Set once the circle exists, which moves the dialog on to adding people.
  const [created, setCreated] = useState<{
    id: string;
    name: string;
    members: CircleMemberSummary[];
  } | null>(null);
  const { tab, setTab } = useCircleSettings();
  const [nameCheck, setNameCheck] = useState(existingCircle?.name ?? "");
  const [submitting, setSubmitting] = useState(false);
  const avatarRef = useRef<HTMLInputElement>(null);
  const [avatar, setAvatar] = useState<File | string | undefined>(
    existingCircle?.imageUrl ?? undefined,
  );
  const avatarBlobUrl = useMemo(() => {
    if (typeof avatar === "string") return avatar;
    if (avatar) return URL.createObjectURL(avatar);
  }, [avatar]);

  const isEdit = !!existingCircle;
  const isCreator = !existingCircle || existingCircle.userId === self.id;
  const open = isEdit ? tab !== null : createOpen;
  const setOpen = (next: boolean) => {
    if (isEdit) return setTab(next ? "general" : null);
    // On opening, not closing: clearing it then would flash the form as the dialog fades out.
    if (next) setCreated(null);
    setCreateOpen(next);
  };

  // Otherwise leaving the circle with settings open would reopen them in the next one.
  useEffect(() => {
    if (isEdit) return () => setTab(null);
  }, [isEdit, setTab]);

  // Only the settings tabs scroll; without a scroll area, a sticky footer floats over the fields.
  const Footer = existingCircle ? CircleDialogFooter : DialogFooter;

  const detailsForm = (
    <form
      className="flex flex-1 flex-col"
      onSubmit={async (event) => {
        event.preventDefault();
        setSubmitting(true);

        const formData = new FormData(event.currentTarget);

        if (typeof avatar === "string") {
          formData.append("imageUrl", avatar);
        }

        if (typeof avatar === "object") {
          const file = (await toBase64(avatar)) as string;
          const resp = await uploadMedia({ file });

          if (resp && typeof resp.mediaUrl === "string") {
            formData.append("imageUrl", resp.mediaUrl);
          }
        }

        const resp = await upsertCircle(formData);

        setSubmitting(false);
        if (!isEdit && resp && resp.data.id) {
          setCreated({
            id: resp.data.id,
            name: resp.data.name ?? "",
            members: [self],
          });
        } else {
          setOpen(false);
        }

        if (resp) {
          const memberIds = (resp.data.members ?? []).map(({ id }) => id);

          upsertedCircle.emit({
            id: resp.data.id,
            name: resp.data.name,
            createdBy: resp.data.createdBy,
            // Saving settings never changes members.
            prevMembers: isEdit ? memberIds : [],
            members: memberIds,
            defaultTopicId: resp.data.defaultTopicId,
            isEdit,
          });
        }
      }}
    >
      <Input
        id="circleId"
        name="circleId"
        value={existingCircle?.id}
        type="hidden"
      />
      <div className="grid gap-4 pb-4">
        <div>
          <Label htmlFor="name">Name</Label>
          <Input
            disabled={!isCreator}
            id="name"
            name="name"
            onChange={(e) => setNameCheck(e.target.value)}
            defaultValue={existingCircle?.name}
          />
        </div>
        <div>
          <Label htmlFor="description">Description</Label>
          <Input
            disabled={!isCreator}
            id="description"
            name="description"
            defaultValue={existingCircle?.description ?? undefined}
          />
        </div>
        {!isEdit && (
          <div>
            <Label htmlFor="defaultTopicName">
              The name for your circle&rsquo;s default topic (will default to
              General)
            </Label>
            <Input
              disabled={!isCreator}
              id="defaultTopicName"
              name="defaultTopicName"
              defaultValue="General"
            />
          </div>
        )}

        <div>
          <Label htmlFor="avatar">Avatar</Label>
          <div className="flex gap-2 items-center">
            <Input
              ref={avatarRef}
              className="hidden"
              disabled={!isCreator}
              type="file"
              accept="image/*"
              onChange={({ target }) => {
                if (target.files) {
                  setAvatar(target.files[0]);
                }
              }}
            />
            <Avatar>
              <AvatarImage src={avatarBlobUrl} alt={""} />
              <AvatarFallback>
                <div className="mt-[1.5px]">{getInitials(nameCheck)}</div>
              </AvatarFallback>
            </Avatar>
            {isCreator && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => {
                  if (avatar) {
                    setAvatar(undefined);
                    return;
                  }

                  avatarRef.current?.click();
                }}
              >
                {avatar ? "Clear" : "Upload custom"}
              </Button>
            )}
          </div>
        </div>
      </div>
      <Footer>
        <DialogClose asChild>
          <Button variant="ghost" type="button">
            {isCreator ? "Cancel" : "Close"}
          </Button>
        </DialogClose>
        {isCreator && (
          <Button
            disabled={submitting || !nameCheck.trim()}
            autoFocus
            type="submit"
          >
            {existingCircle ? "Save circle" : "Create circle"}
          </Button>
        )}
      </Footer>
    </form>
  );

  return (
    <>
      {trigger ? (
        <div className="w-full" onClick={() => setOpen(true)}>
          {trigger}
        </div>
      ) : (
        <TooltipProvider>
          <Tooltip delayDuration={100}>
            <TooltipTrigger>
              <Button
                asChild
                variant="secondary"
                size="icon"
                className="rounded-full"
                onClick={() => setOpen(true)}
              >
                <div>
                  <PlusIcon />
                </div>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Create a circle</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        {/* There's no description; undefined tells Radix that's on purpose. */}
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>
              {isEdit ? (
                <>
                  Settings for{" "}
                  <span className="font-pronounced">{existingCircle.name}</span>
                </>
              ) : created ? (
                <>
                  Add people to{" "}
                  <span className="font-pronounced">{created.name}</span>
                </>
              ) : (
                "Create a new circle"
              )}
            </DialogTitle>
          </DialogHeader>
          {existingCircle ? (
            <Tabs
              value={tab ?? "general"}
              onValueChange={(next) => setTab(next as CircleSettingsTab)}
            >
              <TabsList className="w-full">
                <TabsTrigger value="general" className="flex-1">
                  General
                </TabsTrigger>
                <TabsTrigger value="members" className="flex-1">
                  Members ({existingCircle.members.length})
                </TabsTrigger>
                <TabsTrigger value="danger" className="flex-1">
                  Danger zone
                </TabsTrigger>
              </TabsList>
              {/* Stays mounted so unsaved edits survive a look at another tab. */}
              <TabsContent value="general" forceMount className={TAB_CONTENT}>
                {!isCreator && (
                  <Alert variant="secondary" className="mb-4 flex flex-col">
                    <LockClosedIcon />
                    <AlertTitle className="mb-0 leading-relaxed">
                      Only the creator of the circle can modify the settings
                    </AlertTitle>
                  </Alert>
                )}
                {detailsForm}
              </TabsContent>
              <TabsContent value="members" className={TAB_CONTENT}>
                <CircleMembersPanel
                  circleId={existingCircle.id}
                  creatorId={existingCircle.userId}
                  members={existingCircle.members}
                />
              </TabsContent>
              <TabsContent value="danger" className={TAB_CONTENT}>
                {isCreator ? (
                  <DeleteCirclePanel
                    circleId={existingCircle.id}
                    circleName={existingCircle.name}
                    onDeleted={() => setOpen(false)}
                  />
                ) : (
                  <LeaveCirclePanel
                    circleId={existingCircle.id}
                    circleName={existingCircle.name}
                    onLeft={() => setOpen(false)}
                  />
                )}
              </TabsContent>
            </Tabs>
          ) : created ? (
            <div className={PANEL}>
              <CircleMembersPanel
                circleId={created.id}
                creatorId={self.id}
                members={created.members}
                // The submitted form took focus with it, which would leave a ring around the whole dialog.
                autoFocusInvite
                onChange={(member, verb) =>
                  setCreated({
                    ...created,
                    members:
                      verb === "Added"
                        ? [...created.members, member]
                        : created.members.filter(({ id }) => id !== member.id),
                  })
                }
              />
              <CircleDialogFooter>
                <Button type="button" onClick={() => setOpen(false)}>
                  Done
                </Button>
              </CircleDialogFooter>
            </div>
          ) : (
            detailsForm
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
