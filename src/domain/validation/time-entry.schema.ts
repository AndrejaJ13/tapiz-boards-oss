import { z } from "zod";
import { todayIso } from "../../lib/date";

/** Data supplied by the user; author identity is resolved on the server. */
export const timeEntrySchema = z.object({
  storyId: z.string().uuid("Neispravan identifikator zadatka"),
  workDate: z.iso
    .date("Unesite ispravan datum u formatu GGGG-MM-DD")
    .refine((value) => value <= todayIso(), "Datum rada ne može biti u budućnosti"),
  durationMinutes: z
    .number()
    .int("Trajanje mora biti ceo broj minuta")
    .min(1, "Trajanje mora biti najmanje jedan minut")
    .max(1440, "Jedan radni unos ne može trajati duže od 24 sata"),
  description: z
    .string()
    .trim()
    .min(1, "Opis rada je obavezan")
    .max(1000, "Opis rada može imati najviše 1000 znakova"),
});

export type TimeEntryInput = z.infer<typeof timeEntrySchema>;

/** Inclusive work-date range; no project means all active projects. */
export const myTimeEntriesFilterSchema = z
  .object({
    fromDate: z.iso.date("Unesite ispravan početni datum"),
    toDate: z.iso.date("Unesite ispravan krajnji datum"),
    projectId: z.string().uuid("Neispravan identifikator projekta").nullable().default(null),
  })
  .refine((filters) => filters.fromDate <= filters.toDate, {
    message: "Početni datum ne može biti posle krajnjeg datuma",
    path: ["toDate"],
  });

export type MyTimeEntriesFilter = z.infer<typeof myTimeEntriesFilterSchema>;

/** The project is supplied separately; null author/story filters include all entries. */
export const projectTimeEntriesFilterSchema = z
  .object({
    fromDate: z.iso.date("Unesite ispravan početni datum"),
    toDate: z.iso.date("Unesite ispravan krajnji datum"),
    userId: z.string().uuid("Neispravan identifikator korisnika").nullable().default(null),
    storyId: z.string().uuid("Neispravan identifikator zadatka").nullable().default(null),
  })
  .refine((filters) => filters.fromDate <= filters.toDate, {
    message: "Početni datum ne može biti posle krajnjeg datuma",
    path: ["toDate"],
  });

export type ProjectTimeEntriesFilter = z.infer<typeof projectTimeEntriesFilterSchema>;
