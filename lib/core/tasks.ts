import { expandRule, remainingRule } from "./rrule";
import { alignRule } from "./series";
import type { AetherTask, TaskDraft } from "./types";
import { fakeFromWall, localDateToWall, localDay } from "./tz";

const YEAR = 366 * 86400000;

/**
 * The next date of a repeating task, or null when that was the last one.
 * Dates that have already gone by are skipped: nobody wants to tick off
 * three forgotten weeks one by one.
 */
export function nextDue(t: Pick<AetherTask, "due" | "rrule" | "exdates">, now = new Date()): string | null {
  const { due, rrule } = t;
  if (!due || !rrule) return null;
  const timed = due.includes("T");
  const today = timed ? localDateToWall(now) : localDay(now);
  const skip = new Set(t.exdates);
  const from = fakeFromWall(due > today ? due : today);
  for (const years of [1, 12, 120]) {
    const next = expandRule(rrule, due, null, from + years * YEAR).find((d) => d > due && (timed ? d > today : d >= today) && !skip.has(d));
    if (next) return next;
  }
  return null;
}

/** Tick a task off. A repeating one moves to its next date instead, on every device. */
export function completeTask<T extends TaskDraft>(t: T, now = new Date()): T {
  const next = nextDue(t, now);
  if (!next) return { ...t, completedAt: now.toISOString() };
  return { ...t, due: next, rrule: remainingRule(t.rrule!, t.due!, null, next), completedAt: undefined };
}

/** A rule needs a date to repeat from, and a weekly one must include its day. */
export const cleanTask = <T extends TaskDraft>(t: T): T => ({ ...t, rrule: t.due ? alignRule(t.rrule ?? null, t.due) : null });
