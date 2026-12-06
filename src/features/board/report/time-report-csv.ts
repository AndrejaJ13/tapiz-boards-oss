import type { MyTimeEntryDto } from "@/domain/types/time-entry.types";
import type { Dict } from "@/i18n/dictionaries";

type TimeReportCsvLabels = Pick<
  Dict["projectTimeEntries"],
  "date" | "author" | "task" | "workDescription" | "csvDurationMinutes" | "deletedAccount"
> & { project: string };

function csvCell(value: string | number): string {
  const text = String(value);
  // Keep user-supplied text from being interpreted as a spreadsheet formula.
  const safeText = typeof value === "string" && /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

/** Export exactly the supplied report rows; duration stays numeric in whole minutes. */
export function createTimeReportCsv(entries: readonly MyTimeEntryDto[], labels: TimeReportCsvLabels): string {
  const rows: (string | number)[][] = [
    [labels.date, labels.project, labels.author, labels.task, labels.workDescription, labels.csvDurationMinutes],
    ...entries.map((entry) => [
      entry.workDate,
      entry.projectName,
      entry.userId === null ? `${entry.userName} (${labels.deletedAccount})` : entry.userName,
      entry.storyTitle,
      entry.description,
      entry.durationMinutes,
    ]),
  ];

  // Match the existing project CSV format: UTF-8 BOM, semicolons and CRLF rows.
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}\r\n`;
}
