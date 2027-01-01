"use client";

import { deleteCircle } from "@/actions/circles";
import { SocketEvent, useSocketEmit } from "@/components/socket/use-socket";
import { CircleDangerPanel } from "@/components/circles/circle-danger-panel";

type Props = {
  circleId: string;
  circleName: string;
  onDeleted: () => void;
};

export function DeleteCirclePanel({ circleId, circleName, onDeleted }: Props) {
  const deletedCircle = useSocketEmit(SocketEvent.DeletedCircle);

  async function handleDelete() {
    const resp = await deleteCircle({ circleId });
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

  return (
    <CircleDangerPanel
      action="Delete"
      circleName={circleName}
      title="Delete this circle"
      description="This also deletes all of its topics, messages, and highlights, and can’t be undone."
      confirmDescription="This will also delete all the topics, messages, and highlights within the circle."
      onConfirm={handleDelete}
    />
  );
}
