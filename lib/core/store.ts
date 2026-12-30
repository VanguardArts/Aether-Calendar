/**
 * The private store: events and tasks that live only in Aether, plus copies of
 * CalDAV calendars. Everything here is pure; encryption and files live in
 * lib/data/privateStore.ts.
 */
import type { AetherEvent, AetherTask, Attendee, EventDraft, EventRef, Scope, TaskDraft } from "./types";
import { expandRule, remainingRule, sameRule, truncateRule } from "./rrule";
import { alignRule, fromInstant, planSeriesEdit, shiftRule, toInstant } from "./series";
import { fakeFromWall } from "./tz";

export interface EventFields {
  title: string;
  notes?: string;
  location?: string;
  allDay: boolean;
  start: string;
  end: string;
  timeZone: string | null;
  reminders: number[];
  attendees: Attendee[];
  color?: string | null;
}
export interface Override extends EventFields {
  /** The start the rule generated, in the series' own zone. */
  recurrence: string;
}
interface Synced {
  href?: string;
  etag?: string;
  dirty?: boolean;
  /** Last version seen on the server; keeps properties Aether does not know. */
  raw?: string;
}
export interface StoredEvent extends EventFields, Synced {
  id: string;
  uid: string;
  calendarId: string;
  rrule: string | null;
  exdates: string[];
  rdates: string[];
  overrides: Override[];
  sequence: number;
}
export interface StoredTask extends AetherTask, Synced {
  uid: string;
}
export interface StoredCalendar {
  id: string;
  title: string;
  color: string;
  accountId?: string;
  url?: string;
  ctag?: string;
  readOnly?: boolean;
  events: boolean;
  tasks: boolean;
}
export interface CalDavAccount {
  id: string;
  name: string;
  serverUrl: string;
  username: string;
  lastSync?: number;
  lastError?: string;
}
export interface StoreDoc {
  version: 1;
  calendars: StoredCalendar[];
  events: StoredEvent[];
  tasks: StoredTask[];
  /** Deleted here, still to be deleted on the server. */
  tombstones: { calendarId: string; href: string; etag?: string }[];
  accounts: CalDavAccount[];
}

export const PRIVATE_CALENDAR = "private:aether";

export function emptyDoc(title = "Private"): StoreDoc {
  return {
    version: 1,
    calendars: [{ id: PRIVATE_CALENDAR, title, color: "#8B7CF6", events: true, tasks: true }],
    events: [],
    tasks: [],
    tombstones: [],
    accounts: [],
  };
}

const fieldsOf = (d: EventDraft): EventFields => ({
  title: d.title,
  notes: d.notes,
  location: d.location,
  allDay: d.allDay,
  start: d.start,
  end: d.end,
  timeZone: d.allDay ? null : d.timeZone,
  reminders: d.reminders,
  attendees: d.attendees,
  color: d.color ?? null,
});

function toOccurrence(e: StoredEvent, f: EventFields, original: string, cal: StoredCalendar): AetherEvent {
  const instance = toInstant(original, e.timeZone);
  return {
    key: `${e.id}@${instance}`,
    id: e.id,
    calendarId: e.calendarId,
    title: f.title,
    notes: f.notes,
    location: f.location,
    startDate: new Date(toInstant(f.start, f.timeZone)).toISOString(),
    endDate: new Date(toInstant(f.end, f.timeZone)).toISOString(),
    allDay: f.allDay,
    color: f.color || cal.color,
    customColor: f.color || undefined,
    rrule: e.rrule,
    recurring: !!e.rrule || e.rdates.length > 0,
    timeZone: f.timeZone,
    instance,
    reminders: f.reminders,
    attendees: f.attendees,
    readOnly: !!cal.readOnly,
  };
}

/** Every occurrence that overlaps [from, to). */
export function occurrences(e: StoredEvent, cal: StoredCalendar, from: number, to: number): AetherEvent[] {
  const out: AetherEvent[] = [];
  const push = (f: EventFields, original: string) => {
    const s = toInstant(f.start, f.timeZone);
    const en = toInstant(f.end, f.timeZone);
    if (en <= s ? s >= from && s < to : s < to && en > from) out.push(toOccurrence(e, f, original, cal));
  };
  if (!e.rrule && !e.rdates.length) {
    push(e, e.start);
    return out;
  }
  const duration = fakeFromWall(e.end) - fakeFromWall(e.start);
  // A day of slack covers every possible zone offset.
  const starts = new Set(e.rrule ? expandRule(e.rrule, e.start, e.timeZone, to + 86400000) : [e.start]);
  for (const r of e.rdates) starts.add(r);
  const skip = new Set([...e.exdates, ...e.overrides.map((o) => o.recurrence)]);
  for (const start of starts) {
    if (skip.has(start)) continue;
    if (fakeFromWall(start) + duration < from - 86400000) continue;
    const end = new Date(fakeFromWall(start) + duration).toISOString().slice(0, e.allDay ? 10 : 19);
    push({ ...e, start, end }, start);
  }
  for (const o of e.overrides) push(o, o.recurrence);
  return out;
}

export function docOccurrences(doc: StoreDoc, from: number, to: number, query?: string): AetherEvent[] {
  const cals = new Map(doc.calendars.map((c) => [c.id, c]));
  const q = query?.toLocaleLowerCase();
  const hit = (f: EventFields) =>
    !q || [f.title, f.notes, f.location].some((s) => s?.toLocaleLowerCase().includes(q));
  return doc.events.flatMap((e) => {
    const cal = cals.get(e.calendarId);
    if (!cal || !(hit(e) || e.overrides.some(hit))) return [];
    const all = occurrences(e, cal, from, to);
    return q ? all.filter((o) => hit({ ...e, ...o } as EventFields)) : all;
  });
}

const touch = (e: StoredEvent): StoredEvent => ({ ...e, dirty: true, sequence: e.sequence + 1 });

function writable(doc: StoreDoc, calendarId: string) {
  const cal = doc.calendars.find((c) => c.id === calendarId);
  if (!cal) throw new Error("Calendar not found");
  if (cal.readOnly) throw new Error("Calendar is read-only");
}

function find(doc: StoreDoc, id: string): StoredEvent {
  const e = doc.events.find((x) => x.id === id);
  if (!e) throw new Error("Event not found");
  return e;
}

const put = (doc: StoreDoc, e: StoredEvent): StoreDoc => ({
  ...doc,
  events: doc.events.some((x) => x.id === e.id)
    ? doc.events.map((x) => (x.id === e.id ? e : x))
    : [...doc.events, e],
});

function bury(doc: StoreDoc, e: Synced & { calendarId: string }): StoreDoc {
  return e.href
    ? { ...doc, tombstones: [...doc.tombstones, { calendarId: e.calendarId, href: e.href, etag: e.etag }] }
    : doc;
}

export function newEvent(draft: EventDraft, id: string): StoredEvent {
  return {
    ...fieldsOf(draft),
    id,
    uid: id,
    calendarId: draft.calendarId,
    rrule: alignRule(draft.rrule, draft.start),
    exdates: [],
    rdates: [],
    overrides: [],
    sequence: 0,
    dirty: true,
  };
}

const isFirst = (e: StoredEvent, original: string) => original <= e.start;

export function saveEvent(
  doc: StoreDoc,
  ref: EventRef | null,
  draft: EventDraft,
  scope: Scope,
  newId: string,
): StoreDoc {
  writable(doc, draft.calendarId);
  if (!ref) return put(doc, newEvent(draft, newId));
  const e = find(doc, ref.id);
  writable(doc, e.calendarId);
  const original = fromInstant(ref.instance, e.allDay, e.timeZone);
  const repeating = !!e.rrule || e.rdates.length > 0;

  if (repeating && scope === "this") {
    const o: Override = { ...fieldsOf(draft), recurrence: original };
    return put(doc, touch({ ...e, overrides: [...e.overrides.filter((x) => x.recurrence !== original), o] }));
  }

  if (repeating && scope === "future" && !isFirst(e, original)) {
    const head = headOf(e, original);
    const current = e.overrides.find((o) => o.recurrence === original)?.start ?? original;
    const plan = planSeriesEdit({ ...e, start: original }, current, draft);
    const tail = newEvent(draft, newId);
    tail.rrule =
      draft.rrule && e.rrule && sameRule(draft.rrule, e.rrule)
        ? shiftRule(remainingRule(e.rrule, e.start, e.timeZone, original), original, draft.start)
        : tail.rrule;
    if (tail.rrule) {
      tail.exdates = e.exdates.filter((x) => x > original).map(plan.shift);
      tail.overrides = e.overrides
        .filter((o) => o.recurrence > original)
        .map((o) => ({ ...o, recurrence: plan.shift(o.recurrence) }));
    }
    return put(put(doc, touch(head)), tail);
  }

  // The whole series, or a one-off event.
  const current = e.overrides.find((o) => o.recurrence === original)?.start ?? original;
  const plan = planSeriesEdit(e, current, draft);
  const keep = sameRule(e.rrule, draft.rrule);
  const next = touch({
    ...e,
    ...fieldsOf(draft),
    calendarId: draft.calendarId,
    start: plan.start,
    end: plan.end,
    rrule: plan.rrule,
    exdates: keep ? e.exdates.map(plan.shift) : [],
    rdates: keep ? e.rdates.map(plan.shift) : [],
    overrides: keep
      ? e.overrides.filter((o) => o.recurrence !== original).map((o) => ({ ...o, recurrence: plan.shift(o.recurrence) }))
      : [],
  });
  if (next.calendarId === e.calendarId) return put(doc, next);
  // Moving to another calendar: remove it from the old server, add to the new.
  return put(bury(doc, e), { ...next, href: undefined, etag: undefined });
}

function headOf(e: StoredEvent, original: string): StoredEvent {
  return {
    ...e,
    rrule: e.rrule ? truncateRule(e.rrule, original, e.timeZone) : null,
    exdates: e.exdates.filter((x) => x < original),
    rdates: e.rdates.filter((x) => x < original),
    overrides: e.overrides.filter((o) => o.recurrence < original),
  };
}

export function removeEvent(doc: StoreDoc, ref: EventRef, scope: Scope): StoreDoc {
  const e = find(doc, ref.id);
  writable(doc, e.calendarId);
  const original = fromInstant(ref.instance, e.allDay, e.timeZone);
  const repeating = !!e.rrule || e.rdates.length > 0;
  if (repeating && scope === "this") {
    return put(doc, touch({
      ...e,
      exdates: [...e.exdates, original],
      overrides: e.overrides.filter((o) => o.recurrence !== original),
    }));
  }
  if (repeating && scope === "future" && !isFirst(e, original)) return put(doc, touch(headOf(e, original)));
  return { ...bury(doc, e), events: doc.events.filter((x) => x.id !== e.id) };
}

export function saveTask(doc: StoreDoc, id: string | null, draft: TaskDraft, newId: string): StoreDoc {
  writable(doc, draft.calendarId);
  if (!id) return { ...doc, tasks: [...doc.tasks, { ...draft, id: newId, uid: newId, dirty: true }] };
  const t = doc.tasks.find((x) => x.id === id);
  if (!t) throw new Error("Task not found");
  const moved = t.calendarId !== draft.calendarId;
  const next: StoredTask = { ...t, ...draft, dirty: true, ...(moved ? { href: undefined, etag: undefined } : {}) };
  return { ...(moved ? bury(doc, t) : doc), tasks: doc.tasks.map((x) => (x.id === id ? next : x)) };
}

export function removeTask(doc: StoreDoc, id: string): StoreDoc {
  const t = doc.tasks.find((x) => x.id === id);
  return t ? { ...bury(doc, t), tasks: doc.tasks.filter((x) => x.id !== id) } : doc;
}

/** Check a decrypted backup before it replaces or joins real data. */
export function parseDoc(json: string): StoreDoc {
  const d = JSON.parse(json) as StoreDoc;
  const lists = [d?.calendars, d?.events, d?.tasks, d?.tombstones, d?.accounts];
  if (d?.version !== 1 || !lists.every(Array.isArray)) throw new Error("Unreadable calendar data");
  return d;
}

/** Add a backup's contents without touching anything already here. */
export function mergeBackup(doc: StoreDoc, backup: StoreDoc): StoreDoc {
  const cals = new Set(doc.calendars.map((c) => c.id));
  const uids = new Set(doc.events.map((e) => `${e.calendarId}|${e.uid}`));
  const taskUids = new Set(doc.tasks.map((t) => `${t.calendarId}|${t.uid}`));
  // CalDAV copies come back from their server once the account is added again.
  const own = new Set(backup.calendars.filter((c) => !c.accountId).map((c) => c.id));
  return {
    ...doc,
    calendars: [...doc.calendars, ...backup.calendars.filter((c) => own.has(c.id) && !cals.has(c.id))],
    events: [...doc.events, ...backup.events.filter((e) => own.has(e.calendarId) && !uids.has(`${e.calendarId}|${e.uid}`))],
    tasks: [...doc.tasks, ...backup.tasks.filter((t) => own.has(t.calendarId) && !taskUids.has(`${t.calendarId}|${t.uid}`))],
  };
}
