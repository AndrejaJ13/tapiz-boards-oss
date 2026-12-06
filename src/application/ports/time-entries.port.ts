import type { MyTimeEntryDto, TimeEntryDto } from "@/domain/types/time-entry.types";
import type { MyTimeEntriesFilter, ProjectTimeEntriesFilter, TimeEntryInput } from "@/domain/validation/time-entry.schema";

/** Author identity is supplied by the server, never by the form. */
export interface NewTimeEntry extends TimeEntryInput {
  userId: string;
  userName: string;
}

/** Editing an entry cannot change its author or move it to another story. */
export type TimeEntryChanges = Pick<
  TimeEntryInput,
  "workDate" | "durationMinutes" | "description"
>;

export interface TimeEntriesRepo {
  listByStory(projectId: string, storyId: string): Promise<TimeEntryDto[]>;
  findById(projectId: string, entryId: string): Promise<TimeEntryDto | null>;
  create(projectId: string, input: NewTimeEntry): Promise<void>;
  /** Match project and author in the write; false means no editable entry exists. */
  updateOwn(
    projectId: string,
    entryId: string,
    userId: string,
    changes: TimeEntryChanges,
  ): Promise<boolean>;
  /** Match project and author in the write; false means nothing was deleted. */
  deleteOwn(projectId: string, entryId: string, userId: string): Promise<boolean>;
}

/** Personal reporting adds a user-scoped read to the existing work-entry operations. */
export interface PersonalTimeEntriesRepo extends TimeEntriesRepo {
  /** Only this author's entries in active projects, with inclusive work-date bounds. */
  listForUser(userId: string, filters: MyTimeEntriesFilter): Promise<MyTimeEntryDto[]>;
}

/** Project reporting adds a project-scoped read to the existing operations. */
export interface ProjectTimeEntriesRepo extends PersonalTimeEntriesRepo {
  /** Active project entries, filtered by work date, author and story. Caller must authorize the owner. */
  listForProject(projectId: string, filters: ProjectTimeEntriesFilter): Promise<MyTimeEntryDto[]>;
}
