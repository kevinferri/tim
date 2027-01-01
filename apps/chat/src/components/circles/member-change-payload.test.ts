import { describe, expect, it } from "vitest";
import { toMemberChangePayload } from "./member-change-payload";

type Change = Parameters<typeof toMemberChangePayload>[0];

// `memberIds` is the list after the change, as the server returns it.
function change(memberIds: string[], changedId: string) {
  return {
    data: {
      id: "circle",
      name: "Sandbox",
      createdBy: { id: "owner" },
      members: memberIds.map((id) => ({ id })),
      defaultTopicId: "topic",
    },
    changedMember: { id: changedId, displayName: "Ada" },
  } as Change;
}

describe("toMemberChangePayload", () => {
  it("lists an added member only after the change", () => {
    const payload = toMemberChangePayload(
      change(["owner", "other", "ada"], "ada"),
      "Added",
    );

    expect(payload.prevMembers).toEqual(["owner", "other"]);
    expect(payload.members).toEqual(["owner", "other", "ada"]);
  });

  it("lists a removed member only before the change", () => {
    const payload = toMemberChangePayload(
      change(["owner", "other"], "ada"),
      "Removed",
    );

    expect(payload.prevMembers).toEqual(["owner", "other", "ada"]);
    expect(payload.members).toEqual(["owner", "other"]);
  });

  it("tells someone leaving apart from being removed", () => {
    const left = toMemberChangePayload(change(["owner"], "ada"), "Left");

    expect(left.prevMembers).toEqual(["owner", "ada"]);
    expect(left.hasLeft).toBe(true);
    expect(
      toMemberChangePayload(change(["owner"], "ada"), "Removed").hasLeft,
    ).toBe(false);
  });

  it("tells someone joining apart from being added", () => {
    const joined = toMemberChangePayload(
      change(["owner", "ada"], "ada"),
      "Joined",
    );

    expect(joined.prevMembers).toEqual(["owner"]);
    expect(joined.hasJoined).toBe(true);
    expect(
      toMemberChangePayload(change(["owner", "ada"], "ada"), "Added").hasJoined,
    ).toBe(false);
  });

  it("is marked as an edit and carries the circle's details", () => {
    expect(
      toMemberChangePayload(change(["owner", "ada"], "ada"), "Added"),
    ).toMatchObject({
      id: "circle",
      name: "Sandbox",
      createdBy: { id: "owner" },
      defaultTopicId: "topic",
      isEdit: true,
    });
  });
});
