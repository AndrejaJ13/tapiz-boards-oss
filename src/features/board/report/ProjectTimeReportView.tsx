"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { Button, EmptyState, FieldLabel, FormError, Input, PageHeader, SectionCard, Select, Surface } from "@tapizlabs/ui";
import type { MyTimeEntryDto } from "@/domain/types/time-entry.types";
import type { ProjectTimeEntriesFilter } from "@/domain/validation/time-entry.schema";
import { useI18n } from "@/i18n/I18nProvider";
import { fmt, INTL_LOCALES } from "@/i18n/config";
import { getProjectTimeEntriesAction } from "@/lib/actions/time-entries.actions";
import { downloadBlob } from "../board/export/download";
import { createTimeReportCsv } from "./time-report-csv";
import { printTimeReport } from "./print-time-report";
import { REPORT_TEXT } from "./report-text";

interface ProjectTimeReportViewProps {
  project: { id: string; name: string };
  initialEntries: MyTimeEntryDto[];
  initialFilters: ProjectTimeEntriesFilter;
  authors: { id: string; name: string }[];
  tasks: { id: string; title: string }[];
  initialError?: string;
}

interface TimeGroup {
  id: string;
  name: string;
  minutes: number;
}

export function ProjectTimeReportView({
  project, initialEntries, initialFilters, authors, tasks, initialError = "",
}: ProjectTimeReportViewProps) {
  const { dict, locale } = useI18n();
  const t = dict.projectTimeEntries;
  const pdfText = REPORT_TEXT[locale];
  const reportRef = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  const [entries, setEntries] = useState(initialEntries);
  const [fromDate, setFromDate] = useState(initialFilters.fromDate);
  const [toDate, setToDate] = useState(initialFilters.toDate);
  const [userId, setUserId] = useState(initialFilters.userId ?? "");
  const [storyId, setStoryId] = useState(initialFilters.storyId ?? "");
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [error, setError] = useState(initialError);
  const [exportError, setExportError] = useState("");
  const [printing, setPrinting] = useState(false);
  const [pending, startTransition] = useTransition();
  const requestInFlight = useRef(false);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current || printing) return;
    requestInFlight.current = true;
    const filters: ProjectTimeEntriesFilter = { fromDate, toDate, userId: userId || null, storyId: storyId || null };
    startTransition(async () => {
      setError("");
      setExportError("");
      try {
        const result = await getProjectTimeEntriesAction(project.id, filters);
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

  function exportCsv() {
    if (pending || printing || error || entries.length === 0) return;
    setExportError("");
    try {
      const csv = createTimeReportCsv(entries, { ...t, project: dict.myTimeEntries.project });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const authorPart = appliedFilters.userId ? `-${appliedFilters.userId}` : "";
      const taskPart = appliedFilters.storyId ? `-${appliedFilters.storyId}` : "";
      downloadBlob(blob, `work-report-${project.id}-${appliedFilters.fromDate}-${appliedFilters.toDate}${authorPart}${taskPart}.csv`);
    } catch {
      setExportError(t.exportError);
    }
  }

  async function exportPdf() {
    if (!reportRef.current || pending || printing || error) return;
    setPrinting(true);
    setExportError("");
    try {
      await printTimeReport(
        reportRef.current,
        `${project.name} - ${t.title} - ${appliedFilters.fromDate} - ${appliedFilters.toDate}`,
      );
    } catch (printError) {
      console.error("Work report printing failed", printError);
      setExportError(`${pdfText.saveAsPdf}: ${dict.timeEntries.retry}`);
    } finally {
      setPrinting(false);
    }
  }

  function duration(value: number) {
    return fmt(dict.timeEntries.durationFormat, { hours: Math.floor(value / 60), minutes: value % 60 });
  }

  const dateFormatter = new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: "medium", timeZone: "UTC" });
  const displayDate = (value: string) => dateFormatter.format(new Date(`${value}T00:00:00Z`));
  const authorName = (entry: MyTimeEntryDto) => entry.userId === null
    ? `${entry.userName} (${t.deletedAccount})` : entry.userName;
  const totalMinutes = entries.reduce((sum, entry) => sum + entry.durationMinutes, 0);
  const userTotals = new Map<string, TimeGroup>();
  const taskTotals = new Map<string, TimeGroup>();
  for (const entry of entries) {
    // Deleted accounts no longer have a stable ID: do not merge people by name.
    const authorKey = entry.userId ?? `deleted-entry:${entry.id}`;
    const authorGroup = userTotals.get(authorKey);
    if (authorGroup) authorGroup.minutes += entry.durationMinutes;
    else userTotals.set(authorKey, { id: authorKey, name: authorName(entry), minutes: entry.durationMinutes });
    const taskGroup = taskTotals.get(entry.storyId);
    if (taskGroup) taskGroup.minutes += entry.durationMinutes;
    else taskTotals.set(entry.storyId, { id: entry.storyId, name: entry.storyTitle, minutes: entry.durationMinutes });
  }
  const sortGroups = (groups: Map<string, TimeGroup>) => [...groups.values()].sort((a, b) =>
    b.minutes - a.minutes || a.name.localeCompare(b.name, INTL_LOCALES[locale]) || a.id.localeCompare(b.id),
  );
  const selectedAuthor = authors.find((author) => author.id === appliedFilters.userId)?.name ?? t.allUsers;
  const selectedTask = tasks.find((task) => task.id === appliedFilters.storyId)?.title ?? t.allTasks;

  return (
    <div ref={reportRef} className="space-y-5">
      <PageHeader title={`${project.name} · ${t.title}`} subtitle={t.description} variant="enterprise" />
      <Surface variant="raised" padding="md">
        <form data-report-controls onSubmit={applyFilters}>
          <fieldset disabled={pending || printing} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <FieldLabel htmlFor={`${fieldId}-from`}>{t.fromDate}</FieldLabel>
              <Input id={`${fieldId}-from`} type="date" required value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor={`${fieldId}-to`}>{t.toDate}</FieldLabel>
              <Input id={`${fieldId}-to`} type="date" required min={fromDate || undefined} value={toDate} onChange={(event) => setToDate(event.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor={`${fieldId}-author`}>{t.author}</FieldLabel>
              <Select id={`${fieldId}-author`} value={userId} onChange={(event) => setUserId(event.target.value)}>
                <option value="">{t.allUsers}</option>
                {authors.map((author) => <option key={author.id} value={author.id}>{author.name}</option>)}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor={`${fieldId}-task`}>{t.task}</FieldLabel>
              <Select id={`${fieldId}-task`} value={storyId} onChange={(event) => setStoryId(event.target.value)}>
                <option value="">{t.allTasks}</option>
                {tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
              </Select>
            </div>
            <Button type="submit" disabled={pending} className="sm:col-span-2 lg:col-span-1">{pending ? t.applyingFilters : t.applyFilters}</Button>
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
              <p className="break-words text-sm text-(--tapiz-text-muted)">
                <time dateTime={appliedFilters.fromDate}>{displayDate(appliedFilters.fromDate)}</time>
                {" – "}<time dateTime={appliedFilters.toDate}>{displayDate(appliedFilters.toDate)}</time>
                {" · "}{selectedAuthor}{" · "}{selectedTask}
              </p>
            </div>
            <div data-report-controls className="mt-3 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" disabled={pending || printing || entries.length === 0} onClick={exportCsv}>
                {t.exportCsv}
              </Button>
              <Button type="button" variant="secondary" disabled={pending || printing} onClick={() => void exportPdf()}>
                {pdfText.saveAsPdf}
              </Button>
            </div>
            <div data-report-controls className="mt-2">
              <p className="text-xs text-(--tapiz-text-muted)">{pdfText.pdfHint}</p>
              <FormError message={exportError} />
            </div>
          </Surface>

          {entries.length === 0 ? <EmptyState title={t.emptyTitle} message={t.emptyDescription} /> : (
            <>
              <div className="grid gap-5 lg:grid-cols-2">
                {[{ title: t.byUser, groups: sortGroups(userTotals) }, { title: t.byTask, groups: sortGroups(taskTotals) }].map((section) => (
                  <SectionCard key={section.title} title={section.title}>
                    <ul className="divide-y divide-(--tapiz-border-subtle)">
                      {section.groups.map((group) => (
                        <li key={group.id} className="flex items-center justify-between gap-3 py-3">
                          <span className="min-w-0 break-words">{group.name}</span>
                          <strong className="shrink-0">{duration(group.minutes)}</strong>
                        </li>
                      ))}
                    </ul>
                  </SectionCard>
                ))}
              </div>
              <SectionCard title={t.entriesTitle}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-160 text-left text-sm">
                    <caption className="sr-only">{t.entriesTitle}</caption>
                    <thead className="border-b border-(--tapiz-border-subtle) text-(--tapiz-text-muted)">
                      <tr>
                        <th scope="col" className="p-3">{t.date}</th>
                        <th scope="col" className="p-3">{t.author}</th>
                        <th scope="col" className="p-3">{t.task}</th>
                        <th scope="col" className="p-3">{t.workDescription}</th>
                        <th scope="col" className="p-3 text-right">{t.duration}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-(--tapiz-border-subtle)">
                      {entries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="whitespace-nowrap p-3 align-top"><time dateTime={entry.workDate}>{displayDate(entry.workDate)}</time></td>
                          <td className="max-w-56 break-words p-3 align-top">{authorName(entry)}</td>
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
