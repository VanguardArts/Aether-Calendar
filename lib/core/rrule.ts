import ICAL from "ical.js";

import { deviceTimeZone, fakeFromWall, utcToWall, wallFromFake, wallToUtc } from "./tz";

export type Freq = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
export const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

/** The part of RRULE the editor can show. Anything else is kept as is. */
export interface SimpleRule {
  freq: Freq;
  interval: number;
  /** "MO", or "2TU" / "-1FR" for monthly rules. */
  byDay: string[];
  until?: string; // "YYYY-MM-DD", inclusive
  count?: number;
}

export function ruleParts(rrule: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of rrule.replace(/^RRULE:/i, "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).toUpperCase()] = part.slice(i + 1);
  }
  return out;
}

export function joinRule(parts: Record<string, string>): string {
  const { FREQ, ...rest } = parts;
  return [`FREQ=${FREQ}`, ...Object.entries(rest).map(([k, v]) => `${k}=${v}`)].join(";");
}

/** Returns null when the rule uses features the editor cannot show. */
export function parseSimpleRule(rrule: string, tz: string | null): SimpleRule | null {
  const p = ruleParts(rrule);
  const known = ["FREQ", "INTERVAL", "BYDAY", "UNTIL", "COUNT", "WKST"];
  if (Object.keys(p).some((k) => !known.includes(k))) return null;
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(p.FREQ)) return null;
  const byDay = p.BYDAY ? p.BYDAY.split(",") : [];
  if (p.FREQ === "MONTHLY" && byDay.length > 1) return null;
  if (byDay.length && (p.FREQ === "DAILY" || p.FREQ === "YEARLY")) return null;
  return {
    freq: p.FREQ as Freq,
    interval: Number(p.INTERVAL ?? 1) || 1,
    byDay,
    until: p.UNTIL ? untilToDay(p.UNTIL, tz) : undefined,
    count: p.COUNT ? Number(p.COUNT) : undefined,
  };
}

export function formatSimpleRule(r: SimpleRule, start: string, tz: string | null): string {
  const p: Record<string, string> = { FREQ: r.freq };
  if (r.interval > 1) p.INTERVAL = String(r.interval);
  if (r.byDay.length) p.BYDAY = r.byDay.join(",");
  if (r.until) {
    p.UNTIL = start.includes("T")
      ? toUtcStamp(wallToUtc(`${r.until}T23:59:59`, tz ?? deviceTimeZone()))
      : r.until.replace(/-/g, "");
  } else if (r.count) p.COUNT = String(r.count);
  return joinRule(p);
}

export function toUtcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
}

export function stampToWall(s: string): string {
  const d = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return s.length > 8
    ? `${d}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15) || "00"}`
    : d;
}

function untilToDay(until: string, tz: string | null): string {
  const wall = stampToWall(until);
  if (!until.endsWith("Z")) return wall.slice(0, 10);
  return utcToWall(fakeFromWall(wall), tz ?? "UTC").slice(0, 10);
}

/** UNTIL as a wall time in the event's zone; date-only covers the whole day. */
function untilWall(until: string, tz: string | null): number {
  const wall = stampToWall(until);
  if (until.length <= 8) return fakeFromWall(wall) + 86399999;
  return until.endsWith("Z")
    ? fakeFromWall(utcToWall(fakeFromWall(wall), tz ?? deviceTimeZone()))
    : fakeFromWall(wall);
}

const MAX_STEPS = 50000;

/**
 * Walk a rule's starts as wall times, in order, from `start` up to `toWall`.
 * Working in wall time keeps "every day at 9" at 9 across clock changes.
 */
export function expandRule(
  rrule: string,
  start: string,
  tz: string | null,
  toWall: number,
): string[] {
  const { UNTIL, ...parts } = ruleParts(rrule);
  const limit = UNTIL ? Math.min(toWall, untilWall(UNTIL, tz)) : toWall;
  const allDay = !start.includes("T");
  const simple = expandSimple(parts, start, limit);
  if (simple) return simple;
  const out: string[] = [];
  const iter = ICAL.Recur.fromString(joinRule(parts)).iterator(ICAL.Time.fromString(start, undefined as never));
  for (let i = 0; i < MAX_STEPS; i++) {
    const next = iter.next();
    if (!next) break;
    const fake = Date.UTC(next.year, next.month - 1, next.day, next.hour, next.minute, next.second);
    if (fake > limit) break;
    const wall = wallFromFake(fake);
    out.push(allDay ? wall.slice(0, 10) : wall);
  }
  return out;
}

const DAY = 86400000;

/** Plain daily and weekly rules, which are most of them, by adding up days. Null for any other rule. */
function expandSimple(p: Record<string, string>, start: string, limit: number): string[] | null {
  if (Object.keys(p).some((k) => !["FREQ", "INTERVAL", "BYDAY", "COUNT", "WKST"].includes(k))) return null;
  const every = Number(p.INTERVAL ?? 1), count = Number(p.COUNT ?? MAX_STEPS);
  if (!(every >= 1) || !(count >= 1)) return null;
  const first = fakeFromWall(start), weekday = new Date(first).getUTCDay();
  // Days of the period on which it happens, counted from `base`.
  let base = first, step = every, days = [0];
  if (p.FREQ === "WEEKLY") {
    const week = WEEKDAYS.indexOf((p.WKST ?? "MO") as "MO");
    const wanted = (p.BYDAY ?? WEEKDAYS[weekday]).split(",").map((d) => WEEKDAYS.indexOf(d as "MO"));
    if (week < 0 || !wanted.includes(weekday) || wanted.includes(-1)) return null;
    const after = (d: number) => (d - week + 7) % 7;
    base = first - after(weekday) * DAY;
    days = [...new Set(wanted.map(after))].sort((a, b) => a - b);
    step = 7 * every;
  } else if (p.FREQ !== "DAILY" || p.BYDAY) return null;
  const length = start.includes("T") ? 19 : 10;
  const out: string[] = [];
  for (; ; base += step * DAY) {
    for (const d of days) {
      const at = base + d * DAY;
      if (at < first) continue;
      if (at > limit || out.length >= Math.min(count, MAX_STEPS)) return out;
      out.push(wallFromFake(at).slice(0, length));
    }
  }
}

/** End a series just before an occurrence (for "this and following"). */
export function truncateRule(rrule: string, beforeStart: string, tz: string | null): string {
  const { COUNT: _count, UNTIL: _until, ...p } = ruleParts(rrule);
  if (!beforeStart.includes("T")) {
    p.UNTIL = wallFromFake(fakeFromWall(beforeStart) - 86400000).slice(0, 10).replace(/-/g, "");
  } else {
    p.UNTIL = toUtcStamp(wallToUtc(beforeStart, tz ?? deviceTimeZone()) - 1000);
  }
  return joinRule(p);
}

/** The rule for the second half of a split, with any COUNT reduced. */
export function remainingRule(rrule: string, start: string, tz: string | null, splitAt: string): string {
  const p = ruleParts(rrule);
  if (!p.COUNT) return rrule;
  const used = expandRule(rrule, start, tz, fakeFromWall(splitAt) - 1).length;
  p.COUNT = String(Math.max(1, Number(p.COUNT) - used));
  return joinRule(p);
}

export function sameRule(a: string | null, b: string | null): boolean {
  const norm = (r: string | null) =>
    r
      ? Object.entries(ruleParts(r))
          .filter(([k, v]) => k !== "WKST" && !(k === "INTERVAL" && v === "1"))
          .map(([k, v]) => `${k}=${v.split(",").sort().join(",")}`)
          .sort()
          .join(";")
      : "";
  return norm(a) === norm(b);
}
