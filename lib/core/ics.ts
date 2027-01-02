import ICAL from "ical.js";

import type { Attendee, Reply } from "./types";
import type { EventFields, Override, StoreDoc, StoredEvent, StoredTask } from "./store";
import { shiftWall } from "./series";
import { deviceTimeZone, fakeFromWall, isValidTimeZone, offsetAt, utcToWall, wallFromFake } from "./tz";

export type ParsedEvent = Omit<StoredEvent, "id" | "calendarId">;
export type ParsedTask = Omit<StoredTask, "id" | "calendarId">;
type Comp = InstanceType<typeof ICAL.Component>;
type Prop = InstanceType<typeof ICAL.Property>;
type Time = InstanceType<typeof ICAL.Time>;

const PRODID = "-//Vanguard Arts SRL//Aether Calendar//EN";

/** Outlook writes Windows zone names instead of IANA ones. */
const WINDOWS_ZONES: Record<string, string> = {
  "Pacific Standard Time": "America/Los_Angeles",
  "Mountain Standard Time": "America/Denver",
  "Central Standard Time": "America/Chicago",
  "Eastern Standard Time": "America/New_York",
  "Atlantic Standard Time": "America/Halifax",
  "GMT Standard Time": "Europe/London",
  "Greenwich Standard Time": "Atlantic/Reykjavik",
  "W. Europe Standard Time": "Europe/Berlin",
  "Romance Standard Time": "Europe/Paris",
  "Central Europe Standard Time": "Europe/Budapest",
  "Central European Standard Time": "Europe/Warsaw",
  "GTB Standard Time": "Europe/Bucharest",
  "E. Europe Standard Time": "Europe/Chisinau",
  "FLE Standard Time": "Europe/Kiev",
  "Russian Standard Time": "Europe/Moscow",
  "Turkey Standard Time": "Europe/Istanbul",
  "Israel Standard Time": "Asia/Jerusalem",
  "Arabian Standard Time": "Asia/Dubai",
  "India Standard Time": "Asia/Kolkata",
  "China Standard Time": "Asia/Shanghai",
  "Tokyo Standard Time": "Asia/Tokyo",
  "AUS Eastern Standard Time": "Australia/Sydney",
  "New Zealand Standard Time": "Pacific/Auckland",
};

const wallOf = (t: Time): string => {
  const w = wallFromFake(Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second));
  return t.isDate ? w.slice(0, 10) : w;
};

/** Read a date property as wall time plus zone. */
function readTime(prop: Prop, root: Comp, value?: Time): { wall: string; tz: string | null } {
  const t = value ?? (prop.getFirstValue() as Time);
  const wall = wallOf(t);
  if (t.isDate) return { wall, tz: null };
  const tzid = prop.getParameter("tzid") as string | undefined;
  if (!tzid) return { wall, tz: t.zone === ICAL.Timezone.utcTimezone ? "UTC" : null };
  const vtz = root
    .getAllSubcomponents("vtimezone")
    .find((z) => z.getFirstPropertyValue("tzid") === tzid);
  const guesses = [tzid, WINDOWS_ZONES[tzid], vtz?.getFirstPropertyValue("x-lic-location") as string, tzid.split("/").slice(-2).join("/")];
  const iana = guesses.find((g) => g && isValidTimeZone(g));
  if (iana) return { wall, tz: iana };
  if (!vtz) return { wall, tz: null };
  const zoned = t.clone();
  zoned.zone = new ICAL.Timezone(vtz);
  return { wall: wallFromFake(zoned.toUnixTime() * 1000), tz: "UTC" };
}

const inZone = (r: { wall: string; tz: string | null }, tz: string | null): string =>
  r.wall.includes("T") && r.tz === "UTC" && tz && tz !== "UTC"
    ? utcToWall(fakeFromWall(r.wall), tz)
    : r.wall;

function readReminders(comp: Comp): number[] {
  return comp.getAllSubcomponents("valarm").flatMap((a) => {
    const trigger = a.getFirstProperty("trigger");
    const v = trigger?.getFirstValue() as { toSeconds?: () => number } | undefined;
    if (!v?.toSeconds || trigger?.getParameter("related") === "END") return [];
    return [Math.round(-v.toSeconds() / 60)];
  });
}

const STATUS: Record<string, Reply> = { ACCEPTED: "accepted", DECLINED: "declined", TENTATIVE: "tentative" };
const PARTSTAT: Record<Reply, string> = { accepted: "ACCEPTED", declined: "DECLINED", tentative: "TENTATIVE", pending: "NEEDS-ACTION" };
const statusOf = (p: Prop): Reply => STATUS[String(p.getParameter("partstat")).toUpperCase()] ?? "pending";
const addressOf = (p: Prop) => String(p.getFirstValue()).replace(/^mailto:/i, "");

function readAttendees(comp: Comp): Attendee[] {
  return comp.getAllProperties("attendee").flatMap((p) => {
    const email = addressOf(p);
    if (!email.includes("@")) return [];
    const name = p.getParameter("cn") as string | undefined;
    return [{ email, ...(name ? { name } : {}), status: statusOf(p) }];
  });
}

const text = (c: Comp, name: string) => (c.getFirstPropertyValue(name) as string | null) || undefined;
const isCancelled = (c: Comp) => text(c, "status")?.toUpperCase() === "CANCELLED";

/** The video call or web page of an event. */
function readLink(c: Comp): string | undefined {
  return ["conference", "x-google-conference", "url"].map((n) => String(c.getFirstPropertyValue(n) ?? "")).find((v) => /^https?:\/\/\S+$/i.test(v));
}
const HEX = /^#[0-9a-f]{6}$/i;

function readFields(comp: Comp, root: Comp): EventFields | null {
  const dtstart = comp.getFirstProperty("dtstart");
  if (!dtstart) return null;
  const s = readTime(dtstart, root);
  const allDay = !s.wall.includes("T");
  let end: string;
  const dtend = comp.getFirstProperty("dtend");
  const duration = comp.getFirstPropertyValue("duration") as { toSeconds: () => number } | null;
  if (dtend) {
    const e = readTime(dtend, root);
    end = e.tz === s.tz || allDay
      ? e.wall
      : utcToWall(instant(e), s.tz ?? deviceTimeZone()); // rare: ends in another zone
  } else if (duration) end = shiftWall(s.wall, duration.toSeconds() * 1000);
  else end = allDay ? shiftWall(s.wall, 86400000) : s.wall;
  if (end < s.wall || (allDay && end === s.wall)) end = allDay ? shiftWall(s.wall, 86400000) : s.wall;
  const color = text(comp, "x-aether-color");
  const organizer = comp.getFirstProperty("organizer");
  const link = readLink(comp);
  return {
    title: text(comp, "summary") ?? "",
    notes: text(comp, "description"),
    location: text(comp, "location"),
    allDay,
    start: s.wall,
    end,
    timeZone: allDay ? null : s.tz,
    reminders: readReminders(comp),
    attendees: readAttendees(comp),
    color: color && HEX.test(color) ? color : null,
    ...(organizer ? { organizer: addressOf(organizer) } : {}),
    ...(link ? { link } : {}),
  };
}

function instant(r: { wall: string; tz: string | null }): number {
  const tz = r.tz ?? deviceTimeZone();
  const fake = fakeFromWall(r.wall);
  return fake - offsetAt(fake - offsetAt(fake, tz), tz);
}

function readDates(comp: Comp, name: string, root: Comp, tz: string | null, allDay: boolean): string[] {
  return comp.getAllProperties(name).flatMap((p) =>
    p.getValues().flatMap((v) => {
      if (!(v instanceof ICAL.Time)) return []; // PERIOD values
      const w = inZone(readTime(p, root, v), tz);
      return [allDay ? w.slice(0, 10) : w];
    }),
  );
}

/** Parse a file. One broken entry is skipped rather than failing the import. */
export function parseIcs(source: string, keepRaw = false): { events: ParsedEvent[]; tasks: ParsedTask[]; skipped: number } {
  const jcal = ICAL.parse(source.replace(/^\uFEFF/, "").trim());
  const roots = (Array.isArray(jcal[0]) ? jcal : [jcal]) as never[];
  const events: ParsedEvent[] = [];
  const tasks: ParsedTask[] = [];
  let skipped = 0;
  for (const j of roots) {
    const root = new ICAL.Component(j);
    if (root.name !== "vcalendar") throw new Error("Not an iCalendar file");
    const byUid = new Map<string, Comp[]>();
    for (const [i, c] of root.getAllSubcomponents("vevent").entries()) {
      const uid = text(c, "uid") ?? `imported-${i}-${text(c, "dtstamp") ?? ""}`;
      byUid.set(uid, [...(byUid.get(uid) ?? []), c]);
    }
    const raw = keepRaw ? source : undefined;
    for (const [uid, comps] of byUid) {
      try {
        const master = comps.find((c) => !c.hasProperty("recurrence-id")) ?? comps[0];
        const f = readFields(master, root);
        if (!f) throw new Error("no start");
        const rule = master.getFirstPropertyValue("rrule");
        const overrides: Override[] = [];
        const exdates = readDates(master, "exdate", root, f.timeZone, f.allDay);
        for (const c of comps) {
          if (c === master) continue;
          const rid = c.getFirstProperty("recurrence-id");
          const of = readFields(c, root);
          if (!rid || !of) continue;
          const recurrence = inZone(readTime(rid, root), f.timeZone).slice(0, f.allDay ? 10 : 19);
          if (isCancelled(c)) exdates.push(recurrence);
          else overrides.push({ ...of, recurrence });
        }
        events.push({
          ...f,
          uid,
          rrule: rule ? rule.toString() : null,
          exdates,
          rdates: readDates(master, "rdate", root, f.timeZone, f.allDay),
          overrides,
          sequence: Number(master.getFirstPropertyValue("sequence") ?? 0) || 0,
          ...(isCancelled(master) ? { cancelled: true } : {}),
          raw,
        });
      } catch {
        skipped++;
      }
    }
    const todos = root.getAllSubcomponents("vtodo");
    for (const [i, c] of todos.entries()) {
      // A changed date of a series belongs to that series; it is not a task of its own.
      if (c.hasProperty("recurrence-id") && todos.some((x) => isSeries(x) && text(x, "uid") === text(c, "uid"))) continue;
      try {
        const rule = c.getFirstPropertyValue("rrule");
        const due = dueProp(c);
        const done = c.getFirstProperty("completed");
        const p = Number(c.getFirstPropertyValue("priority") ?? 0);
        const finished = text(c, "status")?.toUpperCase() === "COMPLETED";
        const d = due ? readTime(due, root) : null;
        tasks.push({
          uid: text(c, "uid") ?? `imported-task-${i}`,
          title: text(c, "summary") ?? "",
          notes: text(c, "description"),
          due: d ? (d.wall.includes("T") ? utcToWall(instant(d), deviceTimeZone()) : d.wall) : undefined,
          ...(d && rule ? { rrule: rule.toString(), exdates: readDates(c, "exdate", root, deviceTimeZone(), !d.wall.includes("T")) } : {}),
          completedAt: done
            ? new Date(instant(readTime(done, root))).toISOString()
            : finished ? new Date(0).toISOString() : undefined,
          priority: p === 0 ? 0 : p < 5 ? 3 : p === 5 ? 2 : 1,
          raw,
        });
      } catch {
        skipped++;
      }
    }
  }
  return { events, tasks, skipped };
}

const isSeries = (c: Comp) => !c.hasProperty("recurrence-id");
/** A repeating task without a due date counts from its start. */
const dueProp = (c: Comp) => c.getFirstProperty("due") ?? (c.hasProperty("rrule") ? c.getFirstProperty("dtstart") : null);

/**
 * Versions before 1.1.0 left out that a synced task repeats or that an event
 * was called off. Both are still in the copy of what the server sent.
 */
export function upgradeDoc(doc: StoreDoc): StoreDoc {
  const read = <T extends { raw?: string }, R>(x: T, pick: (p: ReturnType<typeof parseIcs>) => R | undefined): T => {
    try {
      return { ...x, ...pick(parseIcs(x.raw!)) };
    } catch {
      return x;
    }
  };
  return {
    ...doc,
    events: doc.events.map((e) =>
      e.raw && e.cancelled === undefined && /^STATUS:CANCELLED/im.test(e.raw) ? read(e, (p) => ({ cancelled: !!p.events[0]?.cancelled })) : e),
    tasks: doc.tasks.map((t) =>
      t.raw && t.rrule === undefined && /^RRULE/im.test(t.raw.replace(/BEGIN:VTIMEZONE[\s\S]*?END:VTIMEZONE/g, ""))
        ? read(t, (p) => ({ rrule: p.tasks[0]?.rrule ?? null, exdates: p.tasks[0]?.exdates }))
        : t),
  };
}

// ---- Writing ---------------------------------------------------------------

function offsetText(ms: number): string {
  const m = Math.round(Math.abs(ms) / 60000);
  return `${ms < 0 ? "-" : "+"}${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Find the clock changes in a year by bisection. */
function transitions(year: number, tz: string): { at: number; from: number; to: number }[] {
  const out: { at: number; from: number; to: number }[] = [];
  for (let m = 0; m < 12; m++) {
    let lo = Date.UTC(year, m, 1);
    let hi = Date.UTC(year, m + 1, 1);
    const from = offsetAt(lo, tz);
    const to = offsetAt(hi, tz);
    if (from === to) continue;
    while (hi - lo > 60000) {
      const mid = Math.floor((lo + hi) / 120000) * 60000;
      if (offsetAt(mid, tz) === from) lo = mid;
      else hi = mid;
    }
    out.push({ at: hi, from, to });
  }
  return out;
}

/** Describe a zone's current rules, so other apps need no zone database. */
export function buildVTimezone(tz: string, year: number): Comp {
  const vtz = new ICAL.Component("vtimezone");
  vtz.addPropertyWithValue("tzid", tz);
  const add = (name: string, wall: string, from: number, to: number, rrule?: string) => {
    const c = new ICAL.Component(name);
    c.addPropertyWithValue("dtstart", ICAL.Time.fromDateTimeString(wall));
    c.addPropertyWithValue("tzoffsetfrom", ICAL.UtcOffset.fromString(offsetText(from)));
    c.addPropertyWithValue("tzoffsetto", ICAL.UtcOffset.fromString(offsetText(to)));
    if (rrule) c.addPropertyWithValue("rrule", ICAL.Recur.fromString(rrule));
    vtz.addSubcomponent(c);
  };
  const now = transitions(year, tz);
  const next = transitions(year + 1, tz);
  if (now.length !== 2 || next.length !== 2) {
    const o = offsetAt(Date.UTC(year, 0, 1), tz);
    add("standard", "1970-01-01T00:00:00", o, o);
    for (const t of now) add(t.to > t.from ? "daylight" : "standard", wallFromFake(t.at + t.from), t.from, t.to);
    return vtz;
  }
  now.forEach((t, i) => {
    const wall = wallFromFake(t.at + t.from);
    const d = new Date(fakeFromWall(wall));
    const d2 = new Date(next[i].at + next[i].from);
    const isLast = (x: Date) =>
      x.getUTCDate() + 7 > new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
    const n = isLast(d) && isLast(d2) ? -1 : Math.ceil(d.getUTCDate() / 7);
    const day = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][d.getUTCDay()];
    add(t.to > t.from ? "daylight" : "standard", wall, t.from, t.to,
      `FREQ=YEARLY;BYMONTH=${d.getUTCMonth() + 1};BYDAY=${n}${day}`);
  });
  return vtz;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function setText(c: Comp, name: string, value?: string | null) {
  if (value) c.updatePropertyWithValue(name, value);
  else c.removeAllProperties(name);
}

function timeProp(name: string, wall: string, tz: string | null): Prop {
  const p = new ICAL.Property(name);
  if (!wall.includes("T")) {
    p.resetType("date");
    p.setValue(ICAL.Time.fromDateString(wall));
  } else if (tz === "UTC") p.setValue(ICAL.Time.fromDateTimeString(`${wall}Z`));
  else {
    p.setValue(ICAL.Time.fromDateTimeString(wall));
    if (tz) p.setParameter("tzid", tz);
  }
  return p;
}

const setTime = (c: Comp, name: string, wall: string, tz: string | null) => {
  c.removeAllProperties(name);
  c.addProperty(timeProp(name, wall, tz));
};

const stampNow = () => ICAL.Time.fromJSDate(new Date(), true);

function writeFields(c: Comp, f: EventFields, root: Comp, organizer?: string) {
  const old = c.hasProperty("dtstart") ? readFields(c, root) : null;
  setText(c, "summary", f.title);
  setText(c, "description", f.notes);
  setText(c, "location", f.location);
  setText(c, "x-aether-color", f.color);
  if (!old || !same([old.start, old.end, old.timeZone], [f.start, f.end, f.timeZone])) {
    setTime(c, "dtstart", f.start, f.timeZone);
    c.removeAllProperties("duration");
    setTime(c, "dtend", f.end, f.timeZone);
  }
  if (!same(old?.reminders ?? [], f.reminders)) {
    c.removeAllSubcomponents("valarm");
    for (const m of f.reminders) {
      const a = new ICAL.Component("valarm");
      a.addPropertyWithValue("action", "DISPLAY");
      a.addPropertyWithValue("description", f.title || "Reminder");
      a.addPropertyWithValue("trigger", ICAL.Duration.fromSeconds(-m * 60));
      c.addSubcomponent(a);
    }
  }
  if (!same(old?.attendees ?? [], f.attendees)) {
    const kept = new Map(c.getAllProperties("attendee").map((p) => [addressOf(p).toLowerCase(), p]));
    c.removeAllProperties("attendee");
    for (const a of f.attendees) {
      const existing = kept.get(a.email.toLowerCase());
      if (existing) {
        if (a.status && a.status !== statusOf(existing)) existing.setParameter("partstat", PARTSTAT[a.status]);
        c.addProperty(existing);
        continue;
      }
      const p = new ICAL.Property("attendee");
      p.setValue(`mailto:${a.email}`);
      if (a.name) p.setParameter("cn", a.name);
      p.setParameter("partstat", PARTSTAT[a.status ?? "pending"]);
      p.setParameter("rsvp", "TRUE");
      c.addProperty(p);
    }
    // Servers only send invitations when the event has an organizer.
    if (f.attendees.length && organizer && !c.hasProperty("organizer")) {
      c.addPropertyWithValue("organizer", `mailto:${organizer}`);
    }
  }
  c.updatePropertyWithValue("dtstamp", stampNow());
  c.updatePropertyWithValue("last-modified", stampNow());
}

function setDates(c: Comp, name: string, walls: string[], tz: string | null) {
  c.removeAllProperties(name);
  for (const w of walls) c.addProperty(timeProp(name, w, tz));
}

function newRoot(): Comp {
  const root = new ICAL.Component("vcalendar");
  root.addPropertyWithValue("version", "2.0");
  root.addPropertyWithValue("prodid", PRODID);
  return root;
}

function addZones(root: Comp, events: EventFields[]) {
  const have = new Set(root.getAllSubcomponents("vtimezone").map((z) => z.getFirstPropertyValue("tzid")));
  for (const e of events) {
    if (!e.timeZone || e.timeZone === "UTC" || have.has(e.timeZone)) continue;
    have.add(e.timeZone);
    const zone = buildVTimezone(e.timeZone, Number(e.start.slice(0, 4)));
    root.addSubcomponent(zone);
  }
}

function writeEvent(root: Comp, e: StoredEvent, organizer?: string) {
  const all = root.getAllSubcomponents("vevent").filter((c) => text(c, "uid") === e.uid);
  let master = all.find((c) => !c.hasProperty("recurrence-id"));
  if (!master) {
    master = new ICAL.Component("vevent");
    master.addPropertyWithValue("uid", e.uid);
    root.addSubcomponent(master);
  }
  writeFields(master, e, root, organizer);
  master.updatePropertyWithValue("sequence", e.sequence);
  master.removeAllProperties("rrule");
  if (e.rrule) master.addPropertyWithValue("rrule", ICAL.Recur.fromString(e.rrule));
  setDates(master, "exdate", e.exdates, e.timeZone);
  setDates(master, "rdate", e.rdates, e.timeZone);
  const existing = new Map<string, Comp>();
  for (const c of all) {
    const rid = c.getFirstProperty("recurrence-id");
    if (rid) existing.set(inZone(readTime(rid, root), e.timeZone).slice(0, e.allDay ? 10 : 19), c);
  }
  const wanted = new Set(e.overrides.map((o) => o.recurrence));
  for (const [key, c] of existing) if (!wanted.has(key)) root.removeSubcomponent(c);
  for (const o of e.overrides) {
    let c = existing.get(o.recurrence);
    if (!c) {
      // Start from the series, so that the organizer and the guests' answers come along.
      c = new ICAL.Component(JSON.parse(JSON.stringify(master.toJSON())) as never);
      for (const name of ["rrule", "rdate", "exdate"]) c.removeAllProperties(name);
      root.addSubcomponent(c);
      setTime(c, "recurrence-id", o.recurrence, e.timeZone);
    }
    writeFields(c, o, root, organizer);
    c.updatePropertyWithValue("sequence", e.sequence);
  }
}

function writeDue(c: Comp, t: StoredTask, root: Comp) {
  const before = dueProp(c);
  const fromStart = before?.name === "dtstart";
  const old = before && readTime(before, root);
  const tz = t.due?.includes("T") ? deviceTimeZone() : null;
  const wasDue = old && (old.wall.includes("T") ? utcToWall(instant(old), deviceTimeZone()) : old.wall);
  if (t.due !== wasDue) {
    const start = fromStart ? null : c.getFirstProperty("dtstart");
    c.removeAllProperties("dtstart");
    if (fromStart && t.due) setTime(c, "dtstart", t.due, tz);
    else if (t.due) setTime(c, "due", t.due, tz);
    else c.removeAllProperties("due");
    // The start keeps its distance, or the series would begin in the past.
    if (start && old && t.due && old.wall.includes("T") === t.due.includes("T")) {
      const s = readTime(start, root);
      if (s.wall.includes("T") === t.due.includes("T")) {
        const gap = s.wall.includes("T") ? instant(s) - instant(old) : fakeFromWall(s.wall) - fakeFromWall(old.wall);
        setTime(c, "dtstart", shiftWall(t.due, gap), tz);
      }
    }
  }
  c.removeAllProperties("rrule");
  if (t.rrule) c.addPropertyWithValue("rrule", ICAL.Recur.fromString(t.rrule));
  else c.removeAllProperties("exdate");
}

function writeTask(root: Comp, t: StoredTask) {
  const same = root.getAllSubcomponents("vtodo").filter((x) => text(x, "uid") === t.uid);
  let c = same.find(isSeries) ?? same[0];
  if (!c) {
    c = new ICAL.Component("vtodo");
    c.addPropertyWithValue("uid", t.uid);
    root.addSubcomponent(c);
  }
  setText(c, "summary", t.title);
  setText(c, "description", t.notes);
  writeDue(c, t, root);
  c.updatePropertyWithValue("priority", [0, 9, 5, 1][t.priority]);
  c.updatePropertyWithValue("status", t.completedAt ? "COMPLETED" : "NEEDS-ACTION");
  c.removeAllProperties("completed");
  c.removeAllProperties("percent-complete");
  if (t.completedAt) {
    c.addPropertyWithValue("completed", ICAL.Time.fromJSDate(new Date(t.completedAt), true));
    c.addPropertyWithValue("percent-complete", 100);
  }
  c.updatePropertyWithValue("dtstamp", stampNow());
}

/** One CalDAV resource. Starts from the server's copy when there is one. */
export function eventResource(e: StoredEvent, organizer?: string): string {
  const root = e.raw ? new ICAL.Component(ICAL.parse(e.raw) as never) : newRoot();
  root.removeAllProperties("method");
  addZones(root, [e, ...e.overrides]);
  writeEvent(root, e, organizer);
  return root.toString();
}

export function taskResource(t: StoredTask): string {
  const root = t.raw ? new ICAL.Component(ICAL.parse(t.raw) as never) : newRoot();
  writeTask(root, t);
  if (t.due?.includes("T")) {
    addZones(root, [{ timeZone: deviceTimeZone(), start: t.due } as EventFields]);
  }
  return root.toString();
}

/** A file with many events, for sharing or moving to another app. */
export function exportIcs(events: StoredEvent[], tasks: StoredTask[] = []): string {
  const root = newRoot();
  addZones(root, events.flatMap((e) => [e, ...e.overrides]));
  for (const e of events) writeEvent(root, e);
  for (const t of tasks) writeTask(root, t);
  return root.toString() + "\r\n";
}
