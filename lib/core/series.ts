import type { EventDraft } from "./types";
import { deviceTimeZone, fakeFromWall, utcToWall, wallFromFake, wallToLocalDate, wallToUtc, localDay } from "./tz";
import { joinRule, ruleParts, sameRule, WEEKDAYS } from "./rrule";

/** The timing of a series, shared by private, CalDAV and device calendars. */
export interface SeriesTiming {
  start: string;
  end: string;
  allDay: boolean;
  timeZone: string | null;
  rrule: string | null;
}

export function toInstant(wall: string, tz: string | null): number {
  return wall.includes("T")
    ? wallToUtc(wall, tz ?? deviceTimeZone())
    : wallToLocalDate(wall).getTime(); // all-day events sit on local days
}

export function fromInstant(ms: number, allDay: boolean, tz: string | null): string {
  return allDay ? localDay(new Date(ms)) : utcToWall(ms, tz ?? deviceTimeZone());
}

export function shiftWall(wall: string, deltaMs: number): string {
  const out = wallFromFake(fakeFromWall(wall) + deltaMs);
  return wall.includes("T") ? out : out.slice(0, 10);
}

const DAY = 86400000;
const dayOf = (wall: string) => Math.floor(fakeFromWall(wall) / DAY);
const weekdayOf = (wall: string) => new Date(fakeFromWall(wall)).getUTCDay();

/** Keep a rule in step when its series moves to another day. */
export function shiftRule(rrule: string, from: string, to: string): string {
  const days = dayOf(to) - dayOf(from);
  if (!days) return rrule;
  const p = ruleParts(rrule);
  if (p.BYDAY && p.FREQ === "WEEKLY") {
    p.BYDAY = p.BYDAY.split(",")
      .map((d) => WEEKDAYS[(((WEEKDAYS.indexOf(d as "MO") + days) % 7) + 7) % 7])
      .join(",");
  } else if (p.BYDAY && p.FREQ === "MONTHLY" && !p.BYDAY.includes(",")) {
    p.BYDAY = nthWeekday(to, p.BYDAY.startsWith("-"));
  } else if (p.BYMONTHDAY && !p.BYMONTHDAY.includes(",")) {
    p.BYMONTHDAY = String(new Date(fakeFromWall(to)).getUTCDate());
    if (p.BYMONTH && !p.BYMONTH.includes(",")) p.BYMONTH = String(new Date(fakeFromWall(to)).getUTCMonth() + 1);
  }
  return joinRule(p);
}

/** "2TU" for the second Tuesday, or "-1FR" for the last Friday. */
export function nthWeekday(day: string, last = false): string {
  const d = new Date(fakeFromWall(day));
  const n = Math.ceil(d.getUTCDate() / 7);
  return `${last || n > 4 ? -1 : n}${WEEKDAYS[weekdayOf(day)]}`;
}

/** A weekly rule must include the day the series starts on. */
export function alignRule(rrule: string | null, start: string): string | null {
  if (!rrule) return null;
  const p = ruleParts(rrule);
  if (p.FREQ !== "WEEKLY" || !p.BYDAY) return rrule;
  const day = WEEKDAYS[weekdayOf(start)];
  const days = p.BYDAY.split(",");
  if (!days.includes(day)) p.BYDAY = [...days, day].join(",");
  return joinRule(p);
}

/**
 * Work out the new timing of a whole series after one of its occurrences was
 * edited: the series moves by as much as the occurrence did, and its first
 * date is never replaced by the date of the occurrence that was opened.
 */
export function planSeriesEdit(
  master: SeriesTiming,
  occurrenceStart: string,
  draft: EventDraft,
): SeriesTiming & { shift: (wall: string) => string } {
  const delta = fakeFromWall(draft.start) - fakeFromWall(occurrenceStart);
  const time = draft.allDay ? "" : draft.start.slice(10);
  const shift = (wall: string) => {
    if (draft.allDay !== master.allDay) {
      const dayDelta = (dayOf(draft.start) - dayOf(occurrenceStart)) * DAY;
      return shiftWall(wall.slice(0, 10), dayDelta) + time;
    }
    return shiftWall(wall, delta);
  };
  const start = shift(master.start);
  const duration = fakeFromWall(draft.end) - fakeFromWall(draft.start);
  const rrule =
    draft.rrule && sameRule(draft.rrule, master.rrule)
      ? shiftRule(master.rrule!, master.start, start)
      : alignRule(draft.rrule, start);
  return {
    start,
    end: shiftWall(start, duration),
    allDay: draft.allDay,
    timeZone: draft.allDay ? null : draft.timeZone,
    rrule,
    shift,
  };
}
