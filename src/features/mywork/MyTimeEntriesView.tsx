"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { Button, EmptyState, FieldLabel, FormError, Input, PageHeader, SectionCard, Select, Surface } from "@tapizlabs/ui";
import type { MyTimeEntryDto } from "@/domain/types/time-entry.types";
import type { MyTimeEntriesFilter } from "@/domain/validation/time-entry.schema";
import { useI18n } from "@/i18n/I18nProvider";
import { fmt, INTL_LOCALES } from "@/i18n/config";
import { getMyTimeEntriesAction } from "@/lib/actions/time-entries.actions";

interface MyTimeEntriesViewProps {
  initialEntries: MyTimeEntryDto[];
  initialFilters: MyTimeEntriesFilter;
  projects: { id: string; name: string }[];
  initialError?: string;
}

export function MyTimeEntriesView({ initialEntries, initialFilters, projects, initialError = "" }: MyTimeEntriesViewProps) {
  const { dict, locale } = useI18n();
  const t = dict.myTimeEntries;
  const fieldId = useId();
  const [entries, setEntries] = useState(initialEntries);
  const [fromDate, setFromDate] = useState(initialFilters.fromDate);
  const [toDate, setToDate] = useState(initialFilters.toDate);
  const [projectId, setProjectId] = useState(initialFilters.projectId ?? "");
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [error, setError] = useState(initialError);
  const [pending, startTransition] = useTransition();
  const requestInFlight = useRef(false);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    const filters: MyTimeEntriesFilter = { fromDate, toDate, projectId: projectId || null };
    startTransition(async () => {
      setError("");
      try {
        const result = await getMyTimeEntriesAction(filters);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setEntries(result.data);
        setAppliedFilters(filters);
      } catch {
        setError(t.loadError);
      } finally {
        requestInFlight.current = false;
      }
    });
  }

  function duration(value: number) {
    return fmt(dict.timeEntries.durationFormat, { hours: Math.floor(value / 60), minutes: value % 60 });
  }

  const dateFormatter = new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: "medium", timeZone: "UTC" });
  const displayDate = (value: string) => dateFormatter.format(new Date(`${value}T00:00:00Z`));
  const totalMinutes = entries.reduce((sum, entry) => sum + entry.durationMinutes, 0);
  const projectTotals = new Map<string, { id: string; name: string; minutes: number }>();
  for (const entry of entries) {
    const group = projectTotals.get(entry.projectId);
    if (group) group.minutes += entry.durationMinutes;
    else projectTotals.set(entry.projectId, { id: entry.projectId, name: entry.projectName, minutes: entry.durationMinutes });
  }
  const groups = [...projectTotals.values()].sort((a, b) =>
    b.minutes - a.minutes || a.name.localeCompare(b.name, INTL_LOCALES[locale]) || a.id.localeCompare(b.id),
  );
  const selectedProjectName = projects.find((project) => project.id === appliedFilters.projectId)?.name ?? t.allProjects;

  return (
    <div className="space-y-5">
      <PageHeader title={t.title} subtitle={t.description} variant="enterprise" />

      <Surface variant="raised" padding="md">
        <form onSubmit={applyFilters}>
          <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div>
              <FieldLabel htmlFor={`${fieldId}-from`}>{t.fromDate}</FieldLabel>
              <Input id={`${fieldId}-from`} type="date" required value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor={`${fieldId}-to`}>{t.toDate}</FieldLabel>
              <Input id={`${fieldId}-to`} type="date" required min={fromDate || undefined} value={toDate} onChange={(event) => setToDate(event.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor={`${fieldId}-project`}>{t.project}</FieldLabel>
              <Select id={`${fieldId}-project`} value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                <option value="">{t.allProjects}</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </Select>
            </div>
            <Button type="submit" disabled={pending}>{pending ? t.applyingFilters : t.applyFilters}</Button>
          </fieldset>
          <div className="mt-3"><FormError message={error} /></div>
        </form>
      </Surface>

      {!error && (
        <div aria-busy={pending} className={pending ? "space-y-5 opacity-60" : "space-y-5"}>
          <Surface variant="raised" padding="md">
            <div aria-live="polite" className="space-y-1">
              <h2 className="text-sm font-medium text-(--tapiz-text-muted)">{t.totalTime}</h2>
              <p className="text-2xl font-semibold">{duration(totalMinutes)}</p>
              <p className="text-sm text-(--tapiz-text-muted)">
                <time dateTime={appliedFilters.fromDate}>{displayDate(appliedFilters.fromDate)}</time>
                {" – "}
                <time dateTime={appliedFilters.toDate}>{displayDate(appliedFilters.toDate)}</time>
                {" · "}{selectedProjectName}
              </p>
            </div>
          </Surface>

          {entries.length === 0 ? (
            <EmptyState title={t.emptyTitle} message={t.emptyDescription} />
          ) : (
            <>
              <SectionCard title={t.byProject}>
                <ul className="divide-y divide-(--tapiz-border-subtle)">
                  {groups.map((group) => (
                    <li key={group.id} className="flex items-center justify-between gap-3 py-3">
                      <span className="min-w-0 break-words">{group.name}</span>
                      <strong className="shrink-0">{duration(group.minutes)}</strong>
                    </li>
                  ))}
                </ul>
              </SectionCard>

              <SectionCard title={t.entriesTitle}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-160 text-left text-sm">
                    <caption className="sr-only">{t.entriesTitle}</caption>
                    <thead className="border-b border-(--tapiz-border-subtle) text-(--tapiz-text-muted)">
                      <tr>
                        <th scope="col" className="p-3">{t.date}</th>
                        <th scope="col" className="p-3">{t.project}</th>
                        <th scope="col" className="p-3">{t.task}</th>
                        <th scope="col" className="p-3">{t.workDescription}</th>
                        <th scope="col" className="p-3 text-right">{t.duration}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-(--tapiz-border-subtle)">
                      {entries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="whitespace-nowrap p-3 align-top"><time dateTime={entry.workDate}>{displayDate(entry.workDate)}</time></td>
                          <td className="max-w-56 break-words p-3 align-top">
                            <Link href={`/projects/${entry.projectId}/board`} title={dict.myWork.openBoard} className="text-(--tapiz-accent) underline underline-offset-2">{entry.projectName}</Link>
                          </td>
                          <td className="max-w-64 break-words p-3 align-top">{entry.storyTitle}</td>
                          <td className="max-w-96 whitespace-pre-wrap break-words p-3 align-top">{entry.description}</td>
                          <td className="whitespace-nowrap p-3 text-right align-top">{duration(entry.durationMinutes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </>
          )}
        </div>
      )}
    </div>
  );
}
