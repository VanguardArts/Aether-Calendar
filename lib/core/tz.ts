/**
 * Time zone conversion on top of Intl. "Wall" values are what a clock on the
 * wall in a zone shows, written "YYYY-MM-DDTHH:mm:ss".
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(tz, f);
  }
  return f;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    formatter(tz);
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Format a "UTC-shaped" timestamp (wall fields stored as if UTC). */
export function wallFromFake(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** The wall fields as a timestamp, as if the wall clock were UTC. */
export function fakeFromWall(wall: string): number {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d))?)?/.exec(wall);
  if (!m) throw new Error(`Invalid wall time: ${wall}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
}

const DAY = 86400000;
/** Offsets at the start of each UTC day, per zone. */
const days = new Map<string, Map<number, number>>();

/**
 * Offset from UTC in ms at an instant. Asking Intl is slow, so it is asked
 * once per day, and for the exact moment only on days when the clocks change.
 */
export function offsetAt(ms: number, tz: string): number {
  if (tz === "UTC") return 0;
  let known = days.get(tz);
  if (!known) days.set(tz, (known = new Map()));
  const at = (day: number) => {
    let o = known.get(day);
    if (o === undefined) known.set(day, (o = exactOffset(day * DAY, tz)));
    return o;
  };
  const day = Math.floor(ms / DAY);
  const before = at(day);
  return before === at(day + 1) ? before : exactOffset(ms, tz);
}

function exactOffset(ms: number, tz: string): number {
  const p: Record<string, number> = {};
  for (const part of formatter(tz).formatToParts(new Date(ms))) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  const fake = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return fake - Math.floor(ms / 1000) * 1000;
}

export function utcToWall(ms: number, tz: string): string {
  return wallFromFake(ms + offsetAt(ms, tz));
}

/** In a spring-forward gap this moves later, as every calendar app does. */
export function wallToUtc(wall: string, tz: string): number {
  const fake = fakeFromWall(wall);
  const before = offsetAt(fake - 86400000, tz);
  const first = fake - before;
  if (offsetAt(first, tz) === before) return first;
  const after = offsetAt(fake + 86400000, tz);
  const second = fake - after;
  if (offsetAt(second, tz) === after) return second;
  return first;
}

/** A Date whose *local* fields are the wall time; used by date pickers. */
export function wallToLocalDate(wall: string): Date {
  const d = new Date(fakeFromWall(wall));
  return new Date(
    d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(),
    d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(),
  );
}
export function localDateToWall(d: Date): string {
  return `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
export function localDay(d: Date): string {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function addDaysToDay(day: string, n: number): string {
  return wallFromFake(fakeFromWall(day) + n * 86400000).slice(0, 10);
}
