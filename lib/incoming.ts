import type { NativeIncoming } from "@/modules/aether-native";

import type { ParsedEvent, ParsedTask } from "./core/ics";
import { ruleParts } from "./core/rrule";
import { toInstant } from "./core/series";
import type { EventDraft } from "./core/types";
import { addDaysToDay, deviceTimeZone, localDateToWall, localDay, utcToWall } from "./core/tz";

/** A rule from another app is only kept if it is one we can work with. */
function safeRule(rule?: string | null): string | null {
  if (!rule) return null;
  const { FREQ } = ruleParts(rule);
  return ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(FREQ) && /^[A-Z0-9=;,:+-]{1,500}$/i.test(rule) ? rule.replace(/^RRULE:/i, "") : null;
}

const DAY = 86400000;

/** The editor's starting point for "Add to calendar" in another app. */
export function draftFromIntent(x: Extract<NativeIncoming, { kind: "event" }>): Partial<EventDraft> {
  const draft: Partial<EventDraft> = {
    title: x.title ?? "", notes: x.notes || undefined, location: x.location || undefined, rrule: safeRule(x.rrule),
  };
  const valid = (n?: number | null): n is number => !!n && Math.abs(n) < 8e15;
  if (!valid(x.begin)) return draft;
  if (x.allDay) {
    // Apps disagree: some send midnight UTC, others midnight here.
    const day = (ms: number) => (ms % DAY === 0 ? new Date(ms).toISOString().slice(0, 10) : localDay(new Date(ms)));
    const start = day(x.begin);
    const end = valid(x.end) ? day(x.end) : start;
    return { ...draft, allDay: true, start, end: end > start ? end : addDaysToDay(start, 1), timeZone: null };
  }
  const end = valid(x.end) && x.end >= x.begin ? x.end : x.begin + 3600000;
  return { ...draft, allDay: false, start: localDateToWall(new Date(x.begin)), end: localDateToWall(new Date(end)), timeZone: deviceTimeZone() };
}

/**
 * A file with one ordinary event opens in the editor, where it can go into any
 * calendar. Null when it holds more than the editor could keep. Guests are
 * left out, because saving them would send invitations in your name.
 */
export function draftFromIcs(p: { events: ParsedEvent[]; tasks: ParsedTask[] }): Partial<EventDraft> | null {
  const [e] = p.events;
  if (p.events.length !== 1 || p.tasks.length || e.overrides.length || e.exdates.length || e.rdates.length) return null;
  let { start, end, timeZone } = e;
  if (!e.allDay && timeZone === "UTC" && !e.rrule) {
    const here = deviceTimeZone();
    [start, end] = [start, end].map((w) => utcToWall(toInstant(w, "UTC"), here));
    timeZone = here;
  }
  const notes = e.link && ![e.notes, e.location].some((s) => s?.includes(e.link!)) ? [e.notes, e.link].filter(Boolean).join("\n\n") : e.notes;
  return {
    title: e.title, notes, location: e.location, allDay: e.allDay, start, end, rrule: e.rrule, reminders: e.reminders,
    timeZone: e.allDay ? null : (timeZone ?? deviceTimeZone()),
  };
}
