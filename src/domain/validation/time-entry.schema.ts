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
