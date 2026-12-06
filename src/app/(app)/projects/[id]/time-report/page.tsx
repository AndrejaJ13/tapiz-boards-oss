import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { timeEntriesService } from "@/application/time-entries.service";
import type { ProjectTimeEntriesFilter } from "@/domain/validation/time-entry.schema";
import { ProjectTimeReportView } from "@/features/board/report/ProjectTimeReportView";
import { getDict } from "@/i18n/server";
import { todayIso } from "@/lib/date";
import { requireProjectPageAccess } from "@/lib/team-access";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDict();
  return { title: dict.projectTimeEntries.title };
}

/** Owner-only project work report. Filter choices cover logged work across all dates. */
export default async function ProjectTimeReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { user, project, canManage } = await requireProjectPageAccess(id);
  if (!canManage) notFound();

  const [year, month] = todayIso().split("-");
  const filters: ProjectTimeEntriesFilter = {
    fromDate: `${year}-${month}-01`,
    toDate: new Date(Date.UTC(Number(year), Number(month), 0)).toISOString().slice(0, 10),
    userId: null,
    storyId: null,
  };

  // Include historical authors and tasks even when the current month is empty.
  // Only the current month's rows and minimal filter choices are sent to the client.
  const result = await timeEntriesService.listForProject(id, user.id, {
    fromDate: "0001-01-01",
    toDate: "9999-12-31",
    userId: null,
    storyId: null,
  });
  const allEntries = result.ok ? result.data : [];
  const authors = new Map<string, { id: string; name: string }>();
  const tasks = new Map<string, { id: string; title: string }>();
  for (const entry of allEntries) {
    if (entry.userId !== null && !authors.has(entry.userId)) {
      authors.set(entry.userId, { id: entry.userId, name: entry.userName });
    }
    tasks.set(entry.storyId, { id: entry.storyId, title: entry.storyTitle });
  }

  return (
    <ProjectTimeReportView
      key={`${user.id}:${project.id}`}
      project={{ id: project.id, name: project.name }}
      initialEntries={allEntries.filter((entry) => entry.workDate >= filters.fromDate && entry.workDate <= filters.toDate)}
      initialFilters={filters}
      authors={[...authors.values()]}
      tasks={[...tasks.values()]}
      initialError={result.ok ? undefined : result.error}
    />
  );
}
