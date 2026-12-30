import { beforeEach, describe, expect, it } from "vitest";
import { DeviceCalendars } from "@/lib/data/device";
import type { AetherEvent, EventDraft } from "@/lib/core/types";
import type { AetherNative, NativeSeries } from "@/modules/aether-native";

/** Records calls; the real Android provider is covered by the emulator tests. */
let calls: [string, ...any[]][];
let rows: Record<string, NativeSeries>;
let exceptions: { id: string; time: number }[];
const native = new Proxy({}, {
  get: (_t, name: string) => async (...a: any[]) => {
    if (name === "getSeries") return rows[a[0]] ?? null;
    if (name === "getExceptions") return exceptions;
    calls.push([name, ...a]);
    return "new";
  },
}) as AetherNative;
const android = new DeviceCalendars(native, "android"), ios = new DeviceCalendars(native, "ios");
const TZ = "Europe/Bucharest", utc = (s: string) => Date.parse(`${s}Z`);
const RULE = "FREQ=WEEKLY;BYDAY=MO,WE";
const ref = (o: Partial<AetherEvent> = {}) => ({ id: "7", calendarId: "device:1", instance: utc("2027-01-13T07:00:00"), recurring: true, ...o });
const draft = (o: Partial<EventDraft> = {}): EventDraft => ({
  calendarId: "device:1", title: "T", allDay: false, start: "2027-01-13T09:00:00", end: "2027-01-13T09:30:00", timeZone: TZ, rrule: RULE,
  reminders: [10], attendees: [{ email: "a@x.com" }], ...o });
const names = () => calls.map((c) => c[0]);

beforeEach(() => {
  calls = [];
  exceptions = [];
  rows = { 7: { start: utc("2027-01-04T07:00:00"), end: utc("2027-01-04T07:30:00"), allDay: false, timeZone: TZ, rrule: RULE, calendarId: "1", reminders: [10],
    guests: [{ email: "me@x.com", name: null, status: "accepted", organizer: true }, { email: "A@x.com", name: null, status: "accepted", organizer: false }] } };
});

describe("the bugs from the review", () => {
  it("a single edit sends no null rule and leaves reminders and guests alone", async () => {
    rows[7].rrule = null;
    await android.save(ref({ recurring: false, instance: rows[7].start }), draft({ rrule: null, title: "New" }), "all");
    const [name, , input] = calls[0];
    expect(name).toBe("updateEvent");
    for (const k of ["rrule", "reminders", "guests"]) expect(input).not.toHaveProperty(k);
  });
  it("editing a later occurrence for all keeps the series' first date and rule", async () => {
    await android.save(ref(), draft({ title: "New" }), "all");
    expect(calls).toEqual([["updateEvent", "7", expect.objectContaining({ start: rows[7].start, end: rows[7].end, rrule: RULE })]]);
  });
  it("deleting one occurrence cancels just that one", async () => {
    await android.remove(ref(), "this");
    expect(calls).toEqual([["cancelInstance", "7", utc("2027-01-13T07:00:00")]]);
    calls = [];
    await ios.remove(ref(), "this");
    expect(calls).toEqual([["removeSpan", "7", utc("2027-01-13T07:00:00"), false]]);
  });
  it("all-day events are written at midnight UTC on Android and local midnight on iOS", async () => {
    const d = draft({ allDay: true, start: "2027-01-15", end: "2027-01-18", rrule: null });
    await android.save(null, d, "all");
    expect(calls[0][2]).toMatchObject({ start: utc("2027-01-15T00:00:00"), end: utc("2027-01-18T00:00:00"), timeZone: "UTC" });
    await ios.save(null, d, "all");
    expect(calls[1][2].start).toBe(new Date(2027, 0, 15).getTime());
  });
  it("moving to another calendar copies first, then removes", async () => {
    await android.save(ref(), draft({ calendarId: "device:2" }), "all");
    expect(names()).toEqual(["insertEvent", "deleteEvent"]);
    expect(calls[0][1]).toBe("2");
  });
});

it("reads all-day events on the right local days", async () => {
  const n = { getInstances: async () => [{ id: "1", begin: utc("2027-01-15T00:00:00"), end: utc("2027-01-16T00:00:00"), allDay: true, calendarId: "1", title: "Day", repeats: false, reminders: [], writable: true }] };
  const [e] = await new DeviceCalendars(n as never, "android").events(new Date(2027, 0, 15).getTime(), new Date(2027, 0, 16).getTime(), {}, new Map());
  expect([new Date(e.startDate).getDate(), new Date(e.startDate).getHours(), new Date(e.endDate).getDate()]).toEqual([15, 0, 16]);
});

it("this and following: adds the new series before shortening the old", async () => {
  exceptions = [{ id: "8", time: utc("2027-01-11T07:00:00") }, { id: "9", time: utc("2027-01-18T07:00:00") }];
  await android.save(ref(), draft({ title: "New", start: "2027-01-13T10:00:00", end: "2027-01-13T11:00:00" }), "future");
  expect(names()).toEqual(["insertEvent", "setRule", "deleteEvent"]);
  expect(calls[1][2]).toBe("FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270113T065959Z");
  expect(calls[2][1]).toBe("9");
});

it("moving a series takes its exceptions along", async () => {
  exceptions = [{ id: "8", time: utc("2027-01-11T07:00:00") }];
  await android.save(ref(), draft({ start: "2027-01-13T10:00:00", end: "2027-01-13T10:30:00" }), "all");
  // Android redraws the series on update, so its exceptions must be in place by then.
  expect(names()).toEqual(["moveException", "updateEvent"]);
  expect(calls[0]).toEqual(["moveException", "8", utc("2027-01-11T08:00:00")]);
});

it("a changed occurrence keeps using its own row", async () => {
  rows[8] = { ...rows[7], rrule: null };
  await android.save(ref({ rowId: "8" }), draft(), "this");
  await android.remove(ref({ rowId: "8" }), "this");
  expect(calls.map((c) => c.slice(0, 2))).toEqual([["updateEvent", "8"], ["cancelRow", "8"]]);
});
