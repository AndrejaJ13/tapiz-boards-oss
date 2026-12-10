"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button, ConfirmDialog, FieldLabel, FormError, Input, Spinner, Textarea } from "@tapizlabs/ui";
import type { TimeEntryDto } from "@/domain/types/time-entry.types";
import { useI18n } from "@/i18n/I18nProvider";
import { fmt, INTL_LOCALES } from "@/i18n/config";
import { todayIso } from "@/lib/date";
import {
  createTimeEntryAction,
  deleteTimeEntryAction,
  getTimeEntriesAction,
  updateTimeEntryAction,
} from "@/lib/actions/time-entries.actions";

interface StoryTimeEntriesSectionProps {
  projectId: string;
  storyId: string;
  currentUserId: string;
  estimatedHours: number | null;
}

/** Remount the state when switching stories or accounts, including during pending requests. */
export function StoryTimeEntriesSection(props: StoryTimeEntriesSectionProps) {
  return <TimeEntriesContent key={`${props.projectId}:${props.storyId}:${props.currentUserId}`} {...props} />;
}

function TimeEntriesContent({ projectId, storyId, currentUserId, estimatedHours }: StoryTimeEntriesSectionProps) {
  const { dict, locale } = useI18n();
  const t = dict.timeEntries;
  const fieldId = useId();
  const [entries, setEntries] = useState<TimeEntryDto[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [workDate, setWorkDate] = useState(todayIso);
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("0");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const mutationInFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;
    startTransition(async () => {
      try {
        const result = await getTimeEntriesAction(projectId, storyId);
        if (cancelled) return;
        if (result.ok) {
          setEntries(result.data);
          setLoadFailed(false);
        } else {
          setLoadFailed(true);
        }
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    });
    return () => { cancelled = true; };
  }, [projectId, storyId, reload]);

  function duration(value: number): string {
    return fmt(t.durationFormat, { hours: Math.floor(value / 60), minutes: value % 60 });
  }

  function resetForm() {
    setFormOpen(false);
    setEditingId(null);
    setWorkDate(todayIso());
    setHours("0");
    setMinutes("0");
    setDescription("");
    setError("");
  }

  function beginEdit(entry: TimeEntryDto) {
    setEditingId(entry.id);
    setWorkDate(entry.workDate);
    setHours(String(Math.floor(entry.durationMinutes / 60)));
    setMinutes(String(entry.durationMinutes % 60));
    setDescription(entry.description);
    setError("");
    setFormOpen(true);
  }

  function refreshEntries() {
    setEntries(null);
    setLoadFailed(false);
    setReload((value) => value + 1);
  }

  async function saveEntry() {
    if (mutationInFlight.current) return;
    const h = Number(hours);
    const m = Number(minutes);
    const durationMinutes = h * 60 + m;
    if (!/^\d+$/.test(hours) || !/^\d+$/.test(minutes)
      || !Number.isSafeInteger(h) || !Number.isSafeInteger(m)
      || h < 0 || m < 0 || m > 59 || durationMinutes < 1 || durationMinutes > 1440) {
      setError(t.durationError);
      return;
    }
    mutationInFlight.current = true;
    setError("");
    try {
      const input = { workDate, durationMinutes, description };
      const result = editingId
        ? await updateTimeEntryAction(projectId, editingId, input)
        : await createTimeEntryAction(projectId, { ...input, storyId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      resetForm();
      refreshEntries();
    } catch {
      setError(dict.common.networkError);
    } finally {
      mutationInFlight.current = false;
    }
  }

  async function deleteEntry() {
    if (!deletingId || mutationInFlight.current) return;
    mutationInFlight.current = true;
    setError("");
    try {
      const result = await deleteTimeEntryAction(projectId, deletingId);
      setDeletingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (editingId === deletingId) resetForm();
      refreshEntries();
    } catch {
      setDeletingId(null);
      setError(dict.common.networkError);
    } finally {
      mutationInFlight.current = false;
    }
  }

  const totalMinutes = entries?.reduce((sum, entry) => sum + entry.durationMinutes, 0) ?? 0;
  const difference = estimatedHours === null ? null : totalMinutes - estimatedHours * 60;
  const dateFormatter = new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: "medium", timeZone: "UTC" });
  const updatedAtFormatter = new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Belgrade",
  });

  return (
    <section aria-labelledby={`${fieldId}-title`} className="space-y-3 border-t border-(--tapiz-border-subtle) pt-4">
      <h4 id={`${fieldId}-title`} className="text-sm font-semibold">{t.title}</h4>

      {loadFailed ? (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-warn">{t.loadError}</p>
          <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={refreshEntries}>{t.retry}</Button>
        </div>
      ) : entries === null ? (
        <div role="status" className="flex items-center gap-2 text-sm text-(--tapiz-text-muted)"><Spinner />{t.loading}</div>
      ) : (
        <>
          <div aria-live="polite" className="space-y-1 rounded-lg border border-(--tapiz-border-subtle) p-3 text-sm">
            <p>{t.totalTime}: <strong>{duration(totalMinutes)}</strong></p>
            <p>{t.estimatedTime}: {estimatedHours === null ? t.noEstimate : duration(estimatedHours * 60)}</p>
            {difference !== null && (
              <p className={difference > 0 ? "text-warn" : "text-(--tapiz-text-muted)"}>
                {difference === 0 ? t.matchesEstimate : fmt(difference > 0 ? t.overEstimate : t.belowEstimate, { duration: duration(Math.abs(difference)) })}
              </p>
            )}
          </div>
          {entries.length === 0 ? <p className="text-sm text-(--tapiz-text-muted)">{t.empty}</p> : (
            <ul className="space-y-3">
              {entries.map((entry) => (
                <li key={entry.id} className="space-y-2 rounded-lg border border-(--tapiz-border-subtle) p-3">
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="break-words font-medium">{entry.userName}</span>
                    <span>{duration(entry.durationMinutes)}</span>
                  </div>
                  <time dateTime={entry.workDate} className="text-xs text-(--tapiz-text-muted)">{dateFormatter.format(new Date(`${entry.workDate}T00:00:00Z`))}</time>
                  <p className="whitespace-pre-wrap break-words text-sm">{entry.description}</p>
                  {Date.parse(entry.updatedAt) > Date.parse(entry.createdAt) && (
                    <p className="text-xs text-(--tapiz-text-muted)">
                      {t.lastUpdated}: <time dateTime={entry.updatedAt}>{updatedAtFormatter.format(new Date(entry.updatedAt))}</time>
                    </p>
                  )}
                  {entry.userId === currentUserId && (
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => beginEdit(entry)}>{dict.common.edit}</Button>
                      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => { setError(""); setDeletingId(entry.id); }}>{dict.common.delete}</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!formOpen && <Button type="button" size="sm" disabled={pending} onClick={() => { resetForm(); setFormOpen(true); }}>{t.addEntry}</Button>}
        </>
      )}

      {formOpen && (
        <fieldset disabled={pending} className="space-y-3 rounded-lg border border-(--tapiz-border-subtle) p-3" onKeyDown={(event) => {
          // This section will be inside the story form; Enter must not save unrelated story edits.
          if (event.key === "Enter" && !(event.target instanceof HTMLTextAreaElement) && !(event.target instanceof HTMLButtonElement)) event.preventDefault();
        }}>
          <legend className="px-1 text-sm font-medium">{editingId ? t.editEntry : t.addEntry}</legend>
          <div>
            <FieldLabel htmlFor={`${fieldId}-date`}>{t.workDate}</FieldLabel>
            <Input id={`${fieldId}-date`} type="date" value={workDate} max={todayIso()} onChange={(event) => setWorkDate(event.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor={`${fieldId}-hours`}>{t.hours}</FieldLabel>
              <Input id={`${fieldId}-hours`} type="number" min={0} max={24} step={1} value={hours} onChange={(event) => setHours(event.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor={`${fieldId}-minutes`}>{t.minutes}</FieldLabel>
              <Input id={`${fieldId}-minutes`} type="number" min={0} max={59} step={1} value={minutes} onChange={(event) => setMinutes(event.target.value)} />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor={`${fieldId}-description`}>{t.description}</FieldLabel>
            <Textarea id={`${fieldId}-description`} rows={3} maxLength={1000} value={description} placeholder={t.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={pending} onClick={() => startTransition(saveEntry)}>{pending ? t.saving : t.saveEntry}</Button>
            <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={resetForm}>{dict.common.cancel}</Button>
          </div>
        </fieldset>
      )}
      <FormError message={error} />
      <ConfirmDialog
        open={deletingId !== null}
        title={t.deleteTitle}
        description={t.deleteDescription}
        confirmLabel={pending ? t.deleting : dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        loading={pending}
        onConfirm={() => startTransition(deleteEntry)}
        onCancel={() => { if (!pending) setDeletingId(null); }}
      />
    </section>
  );
}
