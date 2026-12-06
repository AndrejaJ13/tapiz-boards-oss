"use server";

import { z } from "zod";
import { timeEntriesService } from "@/application/time-entries.service";
import type { MyTimeEntryDto, TimeEntryDto } from "@/domain/types/time-entry.types";
import { fail, type ActionResult } from "@/lib/action-result";
import { requireProjectMember, requireUser } from "@/lib/guards";
import { revalidateBoard } from "@/lib/revalidate";
import { runAction } from "./helpers";

const projectIdSchema = z.string().uuid("Neispravan identifikator projekta");
const storyTargetSchema = z.object({
  projectId: projectIdSchema,
  storyId: z.string().uuid("Neispravan identifikator zadatka"),
});
const entryTargetSchema = z.object({
  projectId: projectIdSchema,
  entryId: z.string().uuid("Neispravan identifikator radnog unosa"),
});

/** The requester comes from the session; project ownership is checked by the service. */
export async function getProjectTimeEntriesAction(
  projectId: unknown,
  input: unknown,
): Promise<ActionResult<MyTimeEntryDto[]>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = projectIdSchema.safeParse(projectId);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    return timeEntriesService.listForProject(parsed.data, user.id, input);
  });
}

/** The caller supplies filters only; the author always comes from the session. */
export async function getMyTimeEntriesAction(
  input: unknown,
): Promise<ActionResult<MyTimeEntryDto[]>> {
  return runAction(async () => {
    const user = await requireUser();
    return timeEntriesService.listForUser(user.id, input);
  });
}

export async function getTimeEntriesAction(
  projectId: unknown,
  storyId: unknown,
): Promise<ActionResult<TimeEntryDto[]>> {
  return runAction(async () => {
    const parsed = storyTargetSchema.safeParse({ projectId, storyId });
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { user } = await requireProjectMember(parsed.data.projectId);
    return timeEntriesService.listByStory(parsed.data.projectId, user.id, parsed.data.storyId);
  });
}

export async function createTimeEntryAction(
  projectId: unknown,
  input: unknown,
): Promise<ActionResult<void>> {
  return runAction(async () => {
    const parsed = projectIdSchema.safeParse(projectId);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { user } = await requireProjectMember(parsed.data);
    const result = await timeEntriesService.create(parsed.data, user.id, input);
    if (result.ok) revalidateBoard(parsed.data);
    return result;
  });
}

export async function updateTimeEntryAction(
  projectId: unknown,
  entryId: unknown,
  input: unknown,
): Promise<ActionResult<void>> {
  return runAction(async () => {
    const parsed = entryTargetSchema.safeParse({ projectId, entryId });
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { user } = await requireProjectMember(parsed.data.projectId);
    const result = await timeEntriesService.updateOwn(
      parsed.data.projectId,
      user.id,
      parsed.data.entryId,
      input,
    );
    if (result.ok) revalidateBoard(parsed.data.projectId);
    return result;
  });
}

export async function deleteTimeEntryAction(
  projectId: unknown,
  entryId: unknown,
): Promise<ActionResult<void>> {
  return runAction(async () => {
    const parsed = entryTargetSchema.safeParse({ projectId, entryId });
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { user } = await requireProjectMember(parsed.data.projectId);
    const result = await timeEntriesService.deleteOwn(
      parsed.data.projectId,
      user.id,
      parsed.data.entryId,
    );
    if (result.ok) revalidateBoard(parsed.data.projectId);
    return result;
  });
}
