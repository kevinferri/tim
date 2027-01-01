"use client";

import { useState } from "react";
import { ExclamationTriangleIcon } from "@radix-ui/react-icons";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CircleDialogFooter } from "@/components/circles/circle-dialog-footer";

type Props = {
  action: "Delete" | "Leave";
  circleName: string;
  title: string;
  description: string;
  confirmDescription: string;
  onConfirm: () => Promise<void>;
};

// A circle-ending action behind a confirm step.
export function CircleDangerPanel({
  action,
  circleName,
  title,
  description,
  confirmDescription,
  onConfirm,
}: Props) {
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleConfirm() {
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  }

  if (!confirming) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="my-auto text-center">
          <div className="text-sm font-medium">{title}</div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <CircleDialogFooter>
          <Button
            // Keyed so React doesn't turn this button into Cancel, which flashes red and skips its autofocus.
            key="action"
            variant="destructive"
            type="button"
            onClick={() => setConfirming(true)}
          >
            {action} circle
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
          Are you sure you want to {action.toLowerCase()}{" "}
          <span className="font-pronounced">{circleName}</span>?
        </AlertTitle>
        <AlertDescription>{confirmDescription}</AlertDescription>
      </Alert>
      <CircleDialogFooter>
        <Button
          key="cancel"
          variant="ghost"
          type="button"
          // Not on the action: a held Enter would confirm straight away.
          autoFocus
          onClick={() => setConfirming(false)}
        >
          Cancel
        </Button>
        <Button
          key="action"
          variant="destructive"
          type="button"
          disabled={submitting}
          onClick={(event) => {
            // This sits where the first button was, so a double-click there would land here.
            if (event.detail > 1) return;
            handleConfirm();
          }}
        >
          {action} circle
        </Button>
      </CircleDialogFooter>
    </div>
  );
}
