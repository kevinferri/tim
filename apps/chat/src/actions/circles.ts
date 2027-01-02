"use server";

import { z } from "zod";

import { prismaClient } from "@/lib/prisma/client";
import { getLoggedInUserId } from "@/lib/session";

const upsertCircleSchema = z.object({
  name: z
    .string({
      invalid_type_error: "Circle name required",
    })
    .min(1),
  circleId: z.string().nullable(),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
  defaultTopicName: z.string().nullable(),
});

export async function upsertCircle(formData: FormData) {
  const userId = await getLoggedInUserId();

  const validatedFields = upsertCircleSchema.safeParse({
    name: formData.get("name"),
    circleId: formData.get("circleId"),
    description: formData.get("description"),
    imageUrl: formData.get("imageUrl"),
    defaultTopicName: formData.get("defaultTopicName"),
  });

  if (!validatedFields.success) return false;

  return await prismaClient.circle.upsertForUser({
    userId,
    circleId: validatedFields.data.circleId,
    name: validatedFields.data.name,
    description: validatedFields.data.description,
    imageUrl: validatedFields.data.imageUrl,
    defaultTopicName: validatedFields.data.defaultTopicName,
  });
}

export async function deleteCircle({ circleId }: { circleId: string }) {
  const userId = await getLoggedInUserId();

  return await prismaClient.circle.deleteByIdForUser({ userId, circleId });
}

const addCircleMemberSchema = z.object({
  circleId: z.string().min(1),
  email: z.string().trim().email(),
});

export async function addCircleMember(
  input: z.input<typeof addCircleMemberSchema>,
) {
  const userId = await getLoggedInUserId();
  const validated = addCircleMemberSchema.safeParse(input);

  if (!validated.success) return { error: "invalid-email" as const };

  return await prismaClient.circle.addMemberByEmail({
    userId,
    ...validated.data,
  });
}

const removeCircleMemberSchema = z.object({
  circleId: z.string().min(1),
  memberId: z.string().min(1),
});

export async function removeCircleMember(
  input: z.input<typeof removeCircleMemberSchema>,
) {
  const userId = await getLoggedInUserId();
  const validated = removeCircleMemberSchema.safeParse(input);

  if (!validated.success) return { error: "forbidden" as const };

  return await prismaClient.circle.removeMember({ userId, ...validated.data });
}

const createCircleInviteSchema = z.object({ circleId: z.string().min(1) });

export async function createCircleInvite(
  input: z.input<typeof createCircleInviteSchema>,
) {
  const userId = await getLoggedInUserId();
  const validated = createCircleInviteSchema.safeParse(input);

  if (!validated.success) return false;

  return await prismaClient.circle.createInvite({ userId, ...validated.data });
}

const joinCircleSchema = z.object({ token: z.string().uuid() });

export async function joinCircle(input: z.input<typeof joinCircleSchema>) {
  const userId = await getLoggedInUserId();
  const validated = joinCircleSchema.safeParse(input);

  if (!validated.success) return { error: "invalid-invite" as const };

  return await prismaClient.circle.joinByInviteToken({
    userId,
    ...validated.data,
  });
}

export async function leaveCircle({ circleId }: { circleId: string }) {
  const userId = await getLoggedInUserId();

  return await prismaClient.circle.leave({ userId, circleId });
}
