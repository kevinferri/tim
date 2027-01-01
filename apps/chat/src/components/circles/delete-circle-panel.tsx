"use client";

import { useState } from "react";
import { ExclamationTriangleIcon } from "@radix-ui/react-icons";

import { deleteCircle } from "@/actions/circles";
import { SocketEvent, useSocketEmit } from "@/components/socket/use-socket";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CircleDialogFooter } from "@/components/circles/circle-dialog-footer";

type Props = {
  circleId: string;
  circleName: string;
  onDeleted: () => void;
};

export function DeleteCirclePanel({ circleId, circleName, onDeleted }: Props) {
  const deletedCircle = useSocketEmit(SocketEvent.DeletedCircle);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleDelete() {
    setSubmitting(true);
    const resp = await deleteCircle({ circleId });
    setSubmitting(false);
    onDeleted();

    if (resp && resp.data) {
      deletedCircle.emit({
        id: resp.data.id,
        name: resp.data.name,
        deletedBy: resp.data.createdBy,
        members: resp.data.members.map(({ id }) => id),
      });
    }
  }

  if (!confirming) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="my-auto text-center">
          <div className="text-sm font-medium">Delete this circle</div>
          <p className="text-sm text-muted-foreground">
            This also deletes all of its topics, messages, and highlights, and
            can&rsquo;t be undone.
          </p>
        </div>
        <CircleDialogFooter>
          <Button
            // Keyed so React doesn't turn this button into Cancel, which flashes red and skips its autofocus.
            key="delete"
            variant="destructive"
            type="button"
            onClick={() => setConfirming(true)}
          >
            Delete circle
          </Button>
        </CircleDialogFooter>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <Alert variant="destructive" className="my-auto flex flex-col">
        <ExclamationTriangleIcon />
        <AlertTitle className="mb-0 leading-relaxed">
          Are you sure you want to delete{" "}
          <span className="font-pronounced">{circleName}</span>?
        </AlertTitle>
        <AlertDescription>
          This will also delete all the topics, messages, and highlights within
          the circle.
        </AlertDescription>
      </Alert>
      <CircleDialogFooter>
        <Button
          key="cancel"
          variant="ghost"
          type="button"
          // Not on Delete: a held Enter would confirm straight away.
          autoFocus
          onClick={() => setConfirming(false)}
        >
          Cancel
        </Button>
        <Button
          key="delete"
          variant="destructive"
          type="button"
          disabled={submitting}
          onClick={(event) => {
            // This sits where the first Delete button was, so a double-click there would land here.
            if (event.detail > 1) return;
            handleDelete();
          }}
        >
          Delete circle
        </Button>
      </CircleDialogFooter>
    </div>
  );
}
