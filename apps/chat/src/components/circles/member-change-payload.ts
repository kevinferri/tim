import type {
  addCircleMember,
  leaveCircle,
  removeCircleMember,
} from "@/actions/circles";

export type MemberChange = Awaited<
  ReturnType<
    typeof addCircleMember | typeof removeCircleMember | typeof leaveCircle
  >
>;

type SuccessfulChange = Extract<MemberChange, { error?: undefined }>;

// Everyone in either list is told; whoever is in only one of them joins or leaves the circle's room.
export function toMemberChangePayload(
  { data, changedMember }: Pick<SuccessfulChange, "data" | "changedMember">,
  verb: "Added" | "Removed" | "Joined" | "Left",
) {
  const members = data.members.map(({ id }) => id);

  return {
    id: data.id,
    name: data.name,
    createdBy: data.createdBy,
    prevMembers:
      verb === "Added" || verb === "Joined"
        ? members.filter((id) => id !== changedMember.id)
        : [...members, changedMember.id],
    members,
    defaultTopicId: data.defaultTopicId,
    isEdit: true,
    hasJoined: verb === "Joined",
    hasLeft: verb === "Left",
  };
}
