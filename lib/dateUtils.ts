import {
  addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format as dfFormat,
  isSameDay, isSameMonth, isToday, parseISO, setHours, setMinutes, startOfDay, startOfMonth,
  startOfWeek, type Locale,
} from "date-fns";

import type { AetherEvent } from "./core/types";

export type WeekStart = 0 | 1 | 6;
export type TimeFormat = "12h" | "24h";

let locale: Locale | undefined;
/** Set by the i18n provider so every date is written in the app's language. */
export function setDateLocale(l: Locale | undefined) {
  locale = l;
}
export function format(date: Date, pattern: string): string {
  return dfFormat(date, pattern, { locale });
}

/** Always six rows, so the grid does not jump between months. */
export function monthMatrix(month: Date, weekStartsOn: WeekStart): Date[][] {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn });
  return Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)),
  );
}

export function weekDays(date: Date, weekStartsOn: WeekStart): Date[] {
  return eachDayOfInterval({
    start: startOfWeek(date, { weekStartsOn }),
    end: endOfWeek(date, { weekStartsOn }),
  });
}

export function weekdayLabels(weekStartsOn: WeekStart, pattern = "EEEEE"): string[] {
  const base = startOfWeek(new Date(), { weekStartsOn });
  return Array.from({ length: 7 }, (_, i) => format(addDays(base, i), pattern));
}

export const startMs = (e: { startDate: string }) => Date.parse(e.startDate);
export const endMs = (e: { endDate: string }) => Date.parse(e.endDate);

/** Half-open overlap; zero-length events count on the day they start. */
export function overlaps(e: { startDate: string; endDate: string }, from: number, to: number): boolean {
  const s = startMs(e);
  const en = endMs(e);
  return en <= s ? s >= from && s < to : s < to && en > from;
}

export function compareEvents(a: AetherEvent, b: AetherEvent): number {
  return (
    Number(b.allDay) - Number(a.allDay) || startMs(a) - startMs(b) || a.title.localeCompare(b.title)
  );
}

export function eventsForDay(events: AetherEvent[], day: Date): AetherEvent[] {
  const from = startOfDay(day).getTime();
  const to = startOfDay(addDays(day, 1)).getTime();
  return events.filter((e) => overlaps(e, from, to)).sort(compareEvents);
}

export function formatTime(date: Date | string, timeFormat: TimeFormat): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, timeFormat === "12h" ? "h:mm a" : "HH:mm");
}

export function hourLabel(hour: number, timeFormat: TimeFormat): string {
  return format(setMinutes(setHours(new Date(2024, 0, 1), hour), 0), timeFormat === "12h" ? "h a" : "HH:mm");
}

export function nextHour(day: Date, now = new Date()): Date {
  const d = new Date(day);
  d.setHours(now.getHours() + 1, 0, 0, 0);
  return d;
}

export {
  addDays, addMonths, addWeeks, endOfMonth, isSameDay, isSameMonth, isToday, parseISO, setHours,
  setMinutes, startOfDay, startOfMonth, startOfWeek,
};
