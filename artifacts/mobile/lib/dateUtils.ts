import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  setHours,
  setMinutes,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";

import type { AetherEvent } from "./calendar/types";

export type WeekStart = 0 | 1;
export type TimeFormat = "12h" | "24h";

export function monthMatrix(month: Date, weekStartsOn: WeekStart): Date[][] {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn });
  const days = eachDayOfInterval({ start, end });
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7));
  }
  return weeks;
}

export function weekDays(date: Date, weekStartsOn: WeekStart): Date[] {
  const start = startOfWeek(date, { weekStartsOn });
  return eachDayOfInterval({ start, end: endOfWeek(date, { weekStartsOn }) });
}

export function weekdayLabels(weekStartsOn: WeekStart): string[] {
  const base = startOfWeek(new Date(), { weekStartsOn });
  return Array.from({ length: 7 }, (_, i) => format(addDays(base, i), "EEEEE"));
}

export function eventsForDay(events: AetherEvent[], day: Date): AetherEvent[] {
  const dayStart = startOfDay(day);
  const dayEnd = startOfDay(addDays(day, 1)); // exclusive next-midnight
  return events
    .filter((e) => {
      const s = parseISO(e.startDate);
      const en = parseISO(e.endDate);
      // Half-open intersection [start, end): also treat zero/negative-length
      // events as occurring on their start day.
      if (en <= s) return isSameDay(s, day);
      return s < dayEnd && en > dayStart;
    })
    .sort(
      (a, b) =>
        parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime(),
    );
}

export function eventsInRange(
  events: AetherEvent[],
  start: Date,
  end: Date,
): AetherEvent[] {
  return events
    .filter((e) => {
      const s = parseISO(e.startDate);
      const en = parseISO(e.endDate);
      return en >= start && s <= end;
    })
    .sort(
      (a, b) =>
        parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime(),
    );
}

export function formatTime(iso: string, timeFormat: TimeFormat): string {
  return format(parseISO(iso), timeFormat === "12h" ? "h:mm a" : "HH:mm");
}

export function formatTimeDate(date: Date, timeFormat: TimeFormat): string {
  return format(date, timeFormat === "12h" ? "h:mm a" : "HH:mm");
}

export function hourLabel(hour: number, timeFormat: TimeFormat): string {
  const d = setMinutes(setHours(new Date(), hour), 0);
  return format(d, timeFormat === "12h" ? "h a" : "HH:mm");
}

export {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  setHours,
  setMinutes,
  startOfDay,
  startOfMonth,
  startOfWeek,
};
