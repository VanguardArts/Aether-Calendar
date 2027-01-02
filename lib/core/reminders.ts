import type { AetherEvent, AetherTask } from "./types";
import { wallToLocalDate } from "./tz";

export interface PlannedReminder {
  id: string;
  /** When to notify, in ms. */
  at: number;
  title: string;
  /** Start of the event, in ms; the text is written when it is scheduled. */
  start: number;
  allDay: boolean;
  location?: string;
  kind: "event" | "task";
}

/** iOS keeps at most 64 pending notifications, so plan the nearest ones. */
export const MAX_REMINDERS = 60;
const ALL_DAY_HOUR = 9;

/**
 * All-day reminders count from 09:00 rather than midnight, so "on the day"
 * does not ring in the middle of the night.
 */
export function planReminders(events: AetherEvent[], tasks: AetherTask[], now: number, max = MAX_REMINDERS): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const e of events) {
    if (e.reply === "declined") continue;
    const start = Date.parse(e.startDate);
    const base = e.allDay ? new Date(start).setHours(ALL_DAY_HOUR, 0, 0, 0) : start;
    for (const m of new Set(e.reminders)) {
      const at = base - m * 60000;
      if (at > now) out.push({ id: `${e.key}#${m}`, at, title: e.title, start, allDay: e.allDay, location: e.location, kind: "event" });
    }
  }
  for (const t of tasks) {
    if (!t.due || t.completedAt) continue;
    const due = wallToLocalDate(t.due);
    const timed = t.due.includes("T");
    if (!timed) due.setHours(ALL_DAY_HOUR, 0, 0, 0);
    if (due.getTime() > now) out.push({ id: `task:${t.id}`, at: due.getTime(), title: t.title, start: due.getTime(), allDay: !timed, kind: "task" });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, max);
}
