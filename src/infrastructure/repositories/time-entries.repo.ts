import { and, desc, eq, getTableColumns, gte, inArray, isNull, lte } from "drizzle-orm";
import { DomainError } from "@/application/errors";
import type { ProjectTimeEntriesRepo } from "@/application/ports/time-entries.port";
import type { TimeEntryDto } from "@/domain/types/time-entry.types";
import { db } from "@/infrastructure/db/client";
import { projects, stories, timeEntries } from "@/infrastructure/db/schema";

type MySqlTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type TimeEntryRow = typeof timeEntries.$inferSelect;

function toDto(row: TimeEntryRow): TimeEntryDto {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** SQL subquery: limit every operation to stories of an active project. */
function projectStoryIds(projectId: string) {
  return db
    .select({ id: stories.id })
    .from(stories)
    .innerJoin(projects, eq(projects.id, stories.projectId))
    .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)));
}

/** Project lock is acquired first, matching the existing board write order. */
async function lockActiveProject(tx: MySqlTx, projectId: string): Promise<boolean> {
  const [project] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
    .for("update");
  return project !== undefined;
}

export const timeEntriesRepo: ProjectTimeEntriesRepo = {
  async listForProject(projectId, filters) {
    const rows = await db
      .select({
        ...getTableColumns(timeEntries),
        projectId: projects.id,
        projectName: projects.name,
        storyTitle: stories.title,
      })
      .from(timeEntries)
      .innerJoin(stories, eq(stories.id, timeEntries.storyId))
      .innerJoin(projects, eq(projects.id, stories.projectId))
      .where(and(
        eq(projects.id, projectId),
        isNull(projects.deletedAt),
        gte(timeEntries.workDate, filters.fromDate),
        lte(timeEntries.workDate, filters.toDate),
        filters.userId === null ? undefined : eq(timeEntries.userId, filters.userId),
        filters.storyId === null ? undefined : eq(timeEntries.storyId, filters.storyId),
      ))
      .orderBy(desc(timeEntries.workDate), desc(timeEntries.createdAt), desc(timeEntries.id));

    return rows.map((row) => ({
      ...toDto(row),
      projectId: row.projectId,
      projectName: row.projectName,
      storyTitle: row.storyTitle,
    }));
  },

  async listForUser(userId, filters) {
    const rows = await db
      .select({
        ...getTableColumns(timeEntries),
        projectId: projects.id,
        projectName: projects.name,
        storyTitle: stories.title,
      })
      .from(timeEntries)
      .innerJoin(stories, eq(stories.id, timeEntries.storyId))
      .innerJoin(projects, eq(projects.id, stories.projectId))
      .where(and(
        eq(timeEntries.userId, userId),
        gte(timeEntries.workDate, filters.fromDate),
        lte(timeEntries.workDate, filters.toDate),
        isNull(projects.deletedAt),
        filters.projectId === null ? undefined : eq(projects.id, filters.projectId),
      ))
      .orderBy(desc(timeEntries.workDate), desc(timeEntries.createdAt), desc(timeEntries.id));

    return rows.map((row) => ({
      ...toDto(row),
      projectId: row.projectId,
      projectName: row.projectName,
      storyTitle: row.storyTitle,
    }));
  },

  async listByStory(projectId, storyId) {
    const rows = await db
      .select()
      .from(timeEntries)
      .where(and(
        eq(timeEntries.storyId, storyId),
        inArray(timeEntries.storyId, projectStoryIds(projectId)),
      ))
      .orderBy(desc(timeEntries.workDate), desc(timeEntries.createdAt), desc(timeEntries.id));
    return rows.map(toDto);
  },

  async findById(projectId, entryId) {
    const [row] = await db
      .select()
      .from(timeEntries)
      .where(and(
        eq(timeEntries.id, entryId),
        inArray(timeEntries.storyId, projectStoryIds(projectId)),
      ))
      .limit(1);
    return row ? toDto(row) : null;
  },

  async create(projectId, input) {
    await db.transaction(async (tx) => {
      if (!(await lockActiveProject(tx, projectId))) {
        throw new DomainError("Projekat ne postoji ili je u korpi");
      }
      const [story] = await tx
        .select({ id: stories.id })
        .from(stories)
        .where(and(eq(stories.id, input.storyId), eq(stories.projectId, projectId)))
        .for("update");
      if (!story) throw new DomainError("Zadatak ne pripada ovom projektu");

      await tx.insert(timeEntries).values({
        storyId: input.storyId,
        userId: input.userId,
        userName: input.userName,
        workDate: input.workDate,
        durationMinutes: input.durationMinutes,
        description: input.description,
      });
    });
  },

  async updateOwn(projectId, entryId, userId, changes) {
    return db.transaction(async (tx) => {
      if (!(await lockActiveProject(tx, projectId))) return false;
      const condition = and(
        eq(timeEntries.id, entryId),
        eq(timeEntries.userId, userId),
        inArray(timeEntries.storyId, projectStoryIds(projectId)),
      );
      const [entry] = await tx
        .select({ id: timeEntries.id })
        .from(timeEntries)
        .where(condition)
        .for("update");
      if (!entry) return false;

      await tx.update(timeEntries).set({
        workDate: changes.workDate,
        durationMinutes: changes.durationMinutes,
        description: changes.description,
      }).where(condition);
      // Saving unchanged values is also successful, regardless of affectedRows.
      return true;
    });
  },

  async deleteOwn(projectId, entryId, userId) {
    return db.transaction(async (tx) => {
      if (!(await lockActiveProject(tx, projectId))) return false;
      const [result] = await tx.delete(timeEntries).where(and(
        eq(timeEntries.id, entryId),
        eq(timeEntries.userId, userId),
        inArray(timeEntries.storyId, projectStoryIds(projectId)),
      ));
      return result.affectedRows > 0;
    });
  },
};
