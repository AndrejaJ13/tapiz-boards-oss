/** A saved work entry returned by the server for display. */
export interface TimeEntryDto {
  id: string;
  storyId: string;
  /** Null if the author's account has been deleted. */
  userId: string | null;
  /** Author name snapshot retained after account deletion. */
  userName: string;
  /** Date the work took place, in YYYY-MM-DD format. */
  workDate: string;
  durationMinutes: number;
  description: string;
  /** Creation timestamp serialized as an ISO 8601 string. */
  createdAt: string;
  /** Last update timestamp serialized as an ISO 8601 string. */
  updatedAt: string;
}

/** A personal work-log entry with project and story context for display and links. */
export interface MyTimeEntryDto extends TimeEntryDto {
  projectId: string;
  projectName: string;
  storyTitle: string;
}
