import type { Metadata } from "next";
import { projectsService } from "@/application/projects.service";
import { timeEntriesService } from "@/application/time-entries.service";
import type { MyTimeEntriesFilter } from "@/domain/validation/time-entry.schema";
import { MyTimeEntriesView } from "@/features/mywork/MyTimeEntriesView";
import { getDict } from "@/i18n/server";
import { todayIso } from "@/lib/date";
import { requirePageSession } from "@/lib/guards";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDict();
  return { title: dict.myTimeEntries.title };
}

/** Personal work log, initially showing the current month in the app's timezone. */
export default async function MyTimeEntriesPage() {
  const { user } = await requirePageSession();
  const today = todayIso();
  const [year, month] = today.split("-");
  const filters: MyTimeEntriesFilter = {
    fromDate: `${year}-${month}-01`,
    toDate: new Date(Date.UTC(Number(year), Number(month), 0)).toISOString().slice(0, 10),
    projectId: null,
  };

  const [result, projects] = await Promise.all([
    timeEntriesService.listForUser(user.id, filters),
    projectsService.listAll(),
  ]);

  return (
    <MyTimeEntriesView
      key={user.id}
      initialEntries={result.ok ? result.data : []}
      initialFilters={filters}
      projects={projects.map(({ id, name }) => ({ id, name }))}
      initialError={result.ok ? undefined : result.error}
    />
  );
}
