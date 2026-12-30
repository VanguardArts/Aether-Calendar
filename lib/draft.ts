import type { AetherEvent, EventDraft } from "./core/types";
import { addDaysToDay, deviceTimeZone, localDateToWall, localDay, utcToWall, wallToLocalDate } from "./core/tz";

/** The editor's starting point for an existing occurrence. */
export function draftFromEvent(e: AetherEvent): EventDraft {
  const tz = e.allDay ? null : (e.timeZone ?? deviceTimeZone());
  const wall = (iso: string) => (tz ? utcToWall(Date.parse(iso), tz) : localDay(new Date(iso)));
  return {
    calendarId: e.calendarId,
    title: e.title,
    notes: e.notes,
    location: e.location,
    allDay: e.allDay,
    start: wall(e.startDate),
    end: wall(e.endDate),
    timeZone: tz,
    rrule: e.rrule,
    reminders: e.reminders,
    attendees: e.attendees,
    color: e.customColor ?? null,
  };
}

/** Switch between timed and all-day without losing the dates. */
export function setAllDay(d: EventDraft, allDay: boolean, hour: number): EventDraft {
  if (allDay === d.allDay) return d;
  if (allDay) {
    const start = d.start.slice(0, 10);
    const last = d.end.slice(11) === "00:00:00" && d.end.slice(0, 10) > start ? addDaysToDay(d.end.slice(0, 10), -1) : d.end.slice(0, 10);
    return { ...d, allDay, start, end: addDaysToDay(last, 1), timeZone: null };
  }
  const h = Math.min(hour, 22);
  const at = (n: number) => `T${String(n).padStart(2, "0")}:00:00`;
  return { ...d, allDay, start: d.start + at(h), end: addDaysToDay(d.end, -1) + at(h + 1), timeZone: deviceTimeZone() };
}

const asDate = (w: string) => wallToLocalDate(w);
const back = (d: Date, allDay: boolean) => (allDay ? localDay(d) : localDateToWall(d));

/** Moving the start keeps the length; the end never comes before the start. */
export function setStart(d: EventDraft, start: string): EventDraft {
  if (d.allDay) {
    const days = Math.round((asDate(d.end).getTime() - asDate(d.start).getTime()) / 86400000);
    return { ...d, start, end: addDaysToDay(start, Math.max(1, days)) };
  }
  const length = Date.parse(`${d.end}Z`) - Date.parse(`${d.start}Z`);
  return { ...d, start, end: new Date(Date.parse(`${start}Z`) + Math.max(0, length)).toISOString().slice(0, 19) };
}
export function setEnd(d: EventDraft, end: string): EventDraft {
  if (d.allDay) return { ...d, end: end <= d.start ? addDaysToDay(d.start, 1) : end };
  if (end >= d.start) return { ...d, end };
  return { ...d, end: new Date(Date.parse(`${d.start}Z`) + 3600000).toISOString().slice(0, 19) };
}

/** The same event, moved in time (for dragging). */
export function movedDraft(e: AetherEvent, deltaMs: number, rrule: string | null): EventDraft {
  return draftFromEvent({
    ...e,
    rrule,
    startDate: new Date(Date.parse(e.startDate) + deltaMs).toISOString(),
    endDate: new Date(Date.parse(e.endDate) + deltaMs).toISOString(),
  });
}

export { back as wallFromDate };
