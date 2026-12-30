import { describe, expect, it } from "vitest";
import { docOccurrences, emptyDoc, mergeBackup, parseDoc, PRIVATE_CALENDAR, removeEvent, removeTask, saveEvent, saveTask, type StoreDoc } from "@/lib/core/store";
import type { AetherEvent, EventDraft } from "@/lib/core/types";

const TZ = "Europe/Bucharest";
const draft = (o: Partial<EventDraft> = {}): EventDraft => ({
  calendarId: PRIVATE_CALENDAR, title: "Standup", allDay: false, start: "2027-01-04T09:00:00", end: "2027-01-04T09:30:00",
  timeZone: TZ, rrule: "FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270201T215959Z", reminders: [10], attendees: [], ...o,
});
const FROM = Date.parse("2026-01-01"), TO = Date.parse("2029-01-01");
const all = (d: StoreDoc) => docOccurrences(d, FROM, TO).sort((a, b) => a.startDate.localeCompare(b.startDate));
const starts = (d: StoreDoc) => all(d).map((e) => e.startDate.slice(0, 16));
const at = (d: StoreDoc, day: string) => all(d).find((e) => e.startDate.startsWith(day))!;
const edit = (e: AetherEvent, o: Partial<EventDraft>): EventDraft => draft({ rrule: e.rrule, ...o });
const base = () => saveEvent(emptyDoc(), null, draft(), "all", "s1");

describe("editing a repeating event", () => {
  it("creates the expected dates", () => expect(starts(base())).toHaveLength(9));

  it("changing a later occurrence for all keeps the first date and the rule", () => {
    const d = base();
    const e = at(d, "2027-01-13");
    const n = saveEvent(d, e, edit(e, { title: "Sync", start: "2027-01-13T10:00:00", end: "2027-01-13T11:00:00" }), "all", "x");
    expect(starts(n)[0]).toBe("2027-01-04T08:00");
    expect(starts(n)).toHaveLength(9);
    expect(all(n).every((x) => x.title === "Sync" && x.reminders[0] === 10)).toBe(true);
    expect(n.events[0].rrule).toBe(d.events[0].rrule);
  });
  it("this: changes one occurrence only", () => {
    const d = base();
    const e = at(d, "2027-01-13");
    const n = saveEvent(d, e, edit(e, { title: "Moved", start: "2027-01-14T15:00:00", end: "2027-01-14T16:00:00" }), "this", "x");
    expect(starts(n)).toHaveLength(9);
    expect(starts(n)).toContain("2027-01-14T13:00");
    expect(starts(n)).not.toContain("2027-01-13T07:00");
    const again = saveEvent(n, at(n, "2027-01-14"), edit(e, { title: "Again", start: "2027-01-14T16:00:00", end: "2027-01-14T17:00:00" }), "this", "x");
    expect(again.events[0].overrides).toHaveLength(1);
  });
  it("future: splits the series", () => {
    const d = base();
    const e = at(d, "2027-01-13");
    const n = saveEvent(d, e, edit(e, { title: "New", start: "2027-01-13T12:00:00", end: "2027-01-13T12:30:00" }), "future", "s2");
    expect(all(n).filter((x) => x.title === "Standup").map((x) => x.startDate.slice(8, 10))).toEqual(["04", "06", "11"]);
    expect(all(n).filter((x) => x.title === "New")).toHaveLength(6);
  });
  it("future on the first occurrence changes everything in place", () => {
    const d = base();
    const e = at(d, "2027-01-04");
    expect(saveEvent(d, e, edit(e, { title: "Z" }), "future", "s2").events).toHaveLength(1);
  });
  it("can stop repeating", () => {
    const d = base();
    expect(starts(saveEvent(d, at(d, "2027-01-04"), draft({ rrule: null }), "all", "x"))).toEqual(["2027-01-04T07:00"]);
  });
  it("keeps overrides and removed dates when the series moves", () => {
    let d = base();
    d = removeEvent(d, at(d, "2027-01-06"), "this");
    const e = at(d, "2027-01-11");
    d = saveEvent(d, e, edit(e, { start: "2027-01-12T09:00:00", end: "2027-01-12T09:30:00" }), "all", "x");
    expect(starts(d)[0]).toBe("2027-01-05T07:00");
    expect(starts(d)).not.toContain("2027-01-07T07:00");
    expect(starts(d)).toContain("2027-01-14T07:00");
  });
});

describe("deleting", () => {
  it("this, future and all", () => {
    const d = base();
    const e = at(d, "2027-01-13");
    expect(starts(removeEvent(d, e, "this"))).toHaveLength(8);
    expect(starts(removeEvent(d, e, "future"))).toHaveLength(3);
    expect(removeEvent(d, e, "all").events).toHaveLength(0);
    expect(removeEvent(d, at(d, "2027-01-04"), "future").events).toHaveLength(0);
  });
  it("remembers what must be deleted on the server", () => {
    const d = base();
    d.events[0].href = "https://x/1.ics";
    expect(removeEvent(d, at(d, "2027-01-04"), "all").tombstones).toHaveLength(1);
  });
});

describe("all-day and long events", () => {
  it("keeps several days, exclusive end, on local days", () => {
    const d = saveEvent(emptyDoc(), null, draft({ allDay: true, start: "2027-01-15", end: "2027-01-18", rrule: null }), "all", "a");
    const [e] = all(d);
    expect(new Date(e.startDate).getDate()).toBe(15);
    expect(new Date(e.startDate).getHours()).toBe(0);
    expect(new Date(e.endDate).getDate()).toBe(18);
  });
  it("finds an event that covers the whole window", () => {
    const d = saveEvent(emptyDoc(), null, draft({ start: "2027-01-01T00:00:00", end: "2027-02-01T00:00:00", rrule: null }), "all", "a");
    expect(docOccurrences(d, Date.parse("2027-01-10"), Date.parse("2027-01-11"))).toHaveLength(1);
  });
  it("finds repeats far in the future", () => {
    const d = saveEvent(emptyDoc(), null, draft({ rrule: "FREQ=YEARLY" }), "all", "a");
    expect(docOccurrences(d, Date.parse("2060-01-01"), Date.parse("2061-01-01"))).toHaveLength(1);
  });
  it("keeps the local hour across a clock change", () => {
    const d = saveEvent(emptyDoc(), null, draft({ start: "2027-03-27T09:00:00", end: "2027-03-27T10:00:00", rrule: "FREQ=DAILY;COUNT=2" }), "all", "a");
    expect(starts(d)).toEqual(["2027-03-27T07:00", "2027-03-28T06:00"]);
  });
});

it("refuses to write to a read-only calendar", () => {
  const d = emptyDoc();
  d.calendars[0].readOnly = true;
  expect(() => saveEvent(d, null, draft(), "all", "a")).toThrow();
});

it("searches titles, notes and changed occurrences", () => {
  const d = saveEvent(base(), null, draft({ title: "Dentist", notes: "Bring X-rays", rrule: null }), "all", "b");
  expect(docOccurrences(d, FROM, TO, "x-RAY")).toHaveLength(1);
});

it("saves, completes, moves and deletes tasks", () => {
  let d = saveTask(emptyDoc(), null, { calendarId: PRIVATE_CALENDAR, title: "Buy milk", priority: 2 }, "t1");
  d = saveTask(d, "t1", { ...d.tasks[0], completedAt: "2027-01-01T00:00:00Z" }, "");
  expect(d.tasks[0]).toMatchObject({ title: "Buy milk", completedAt: "2027-01-01T00:00:00Z", dirty: true });
  expect(removeTask(d, "t1").tasks).toHaveLength(0);
});

it("merges a backup twice without duplicates and rejects junk", () => {
  const once = mergeBackup(emptyDoc(), base());
  expect(mergeBackup(once, base()).events).toHaveLength(1);
  expect(() => parseDoc('{"version":1}')).toThrow();
});
