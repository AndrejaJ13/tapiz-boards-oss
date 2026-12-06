import { fullName, type UserDto } from "@/domain/types/user.types";
import type { MyTimeEntryDto, TimeEntryDto } from "@/domain/types/time-entry.types";
import { myTimeEntriesFilterSchema, projectTimeEntriesFilterSchema, timeEntrySchema } from "@/domain/validation/time-entry.schema";
import { boardRepo } from "@/infrastructure/repositories/board.repo";
import { projectsRepo } from "@/infrastructure/repositories/projects.repo";
import { timeEntriesRepo } from "@/infrastructure/repositories/time-entries.repo";
import { usersRepo } from "@/infrastructure/repositories/users.repo";
import { fail, ok, type ActionResult } from "@/lib/action-result";

const timeEntryChangesSchema = timeEntrySchema.pick({
  workDate: true,
  durationMinutes: true,
  description: true,
});

/** Match the app's open-access model: an active account can work on any active project. */
async function checkAccess(projectId: string, userId: string): Promise<ActionResult<UserDto>> {
  const [project, user] = await Promise.all([
    projectsRepo.findById(projectId),
    usersRepo.findById(userId),
  ]);
  if (!user || !user.isActive) return fail("Korisnički nalog nije aktivan");
  if (!project) return fail("Projekat ne postoji ili je u korpi");
  return ok(user);
}

/** Internal service: callers must obtain userId from the authenticated server session. */
export const timeEntriesService = {
  async listForProject(
    projectId: string,
    requesterId: string,
    input: unknown,
  ): Promise<ActionResult<MyTimeEntryDto[]>> {
    const [project, requester] = await Promise.all([
      projectsRepo.findById(projectId),
      usersRepo.findById(requesterId),
    ]);
    if (!requester || !requester.isActive) return fail("Korisnički nalog nije aktivan");
    if (!project) return fail("Projekat ne postoji ili je u korpi");
    if (project.ownerId !== requester.id) return fail("Samo vlasnik projekta može da vidi izveštaj o radu");

    const parsed = projectTimeEntriesFilterSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    if (parsed.data.storyId !== null) {
      const story = await boardRepo.storyById(parsed.data.storyId);
      if (!story || story.projectId !== projectId) return fail("Zadatak ne postoji u ovom projektu");
    }

    return ok(await timeEntriesRepo.listForProject(projectId, parsed.data));
  },

  async listForUser(userId: string, input: unknown): Promise<ActionResult<MyTimeEntryDto[]>> {
    const user = await usersRepo.findById(userId);
    if (!user || !user.isActive) return fail("Korisnički nalog nije aktivan");

    const parsed = myTimeEntriesFilterSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    if (parsed.data.projectId !== null) {
      const project = await projectsRepo.findById(parsed.data.projectId);
      if (!project) return fail("Projekat ne postoji ili je u korpi");
    }

    return ok(await timeEntriesRepo.listForUser(user.id, parsed.data));
  },

  async listByStory(
    projectId: string,
    userId: string,
    storyId: string,
  ): Promise<ActionResult<TimeEntryDto[]>> {
    const access = await checkAccess(projectId, userId);
    if (!access.ok) return fail(access.error);
    const story = await boardRepo.storyById(storyId);
    if (!story || story.projectId !== projectId) return fail("Zadatak ne postoji u ovom projektu");
    return ok(await timeEntriesRepo.listByStory(projectId, storyId));
  },

  async create(projectId: string, userId: string, input: unknown): Promise<ActionResult<void>> {
    const access = await checkAccess(projectId, userId);
    if (!access.ok) return fail(access.error);
    const parsed = timeEntrySchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);

    await timeEntriesRepo.create(projectId, {
      ...parsed.data,
      userId: access.data.id,
      userName: fullName(access.data),
    });
    return ok(undefined);
  },

  async updateOwn(
    projectId: string,
    userId: string,
    entryId: string,
    input: unknown,
  ): Promise<ActionResult<void>> {
    const access = await checkAccess(projectId, userId);
    if (!access.ok) return fail(access.error);
    const parsed = timeEntryChangesSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);

    const updated = await timeEntriesRepo.updateOwn(projectId, entryId, userId, parsed.data);
    if (!updated) return fail("Radni unos ne postoji ili nemate pravo da ga menjate");
    return ok(undefined);
  },

  async deleteOwn(
    projectId: string,
    userId: string,
    entryId: string,
  ): Promise<ActionResult<void>> {
    const access = await checkAccess(projectId, userId);
    if (!access.ok) return fail(access.error);

    const deleted = await timeEntriesRepo.deleteOwn(projectId, entryId, userId);
    if (!deleted) return fail("Radni unos ne postoji ili nemate pravo da ga obrišete");
    return ok(undefined);
  },
};
