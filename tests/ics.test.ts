import { describe, expect, it } from "vitest";
import { buildVTimezone, eventResource, exportIcs, parseIcs, taskResource } from "@/lib/core/ics";
import { newEvent, type StoredEvent } from "@/lib/core/store";
import { utcToWall } from "@/lib/core/tz";

const wrap = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\n${body}\r\nEND:VCALENDAR`;
const ev = (o: Partial<StoredEvent> = {}): StoredEvent => ({
  ...newEvent({ calendarId: "c", title: "Review; a, b\nline", notes: "ünïcode 🎉", location: "Room 5", allDay: false, start: "2027-01-04T09:00:00", end: "2027-01-04T10:00:00",
    timeZone: "Europe/Bucharest", rrule: "FREQ=WEEKLY;BYDAY=MO,WE", reminders: [10, 1440], attendees: [{ email: "a@example.com", name: "Ann", status: "pending" }], color: "#F5A65B" }, "u1"), ...o,
});

describe("round trip", () => {
  it("keeps every field, exceptions and overrides", () => {
    const e = ev({ exdates: ["2027-01-06T09:00:00"], rdates: ["2027-01-08T09:00:00"] });
    e.overrides = [{ ...e, title: "Moved", start: "2027-01-11T12:00:00", end: "2027-01-11T13:00:00", recurrence: "2027-01-11T09:00:00" }];
    const [r] = parseIcs(exportIcs([e])).events;
    for (const k of ["uid", "title", "notes", "location", "start", "end", "timeZone", "rrule", "exdates", "rdates", "reminders", "attendees", "color"] as const)
      expect(r[k], k).toEqual(e[k]);
    expect(r.overrides[0]).toMatchObject({ title: "Moved", recurrence: "2027-01-11T09:00:00", start: "2027-01-11T12:00:00" });
  });
  it("keeps several all-day days", () => {
    const [r] = parseIcs(exportIcs([ev({ allDay: true, start: "2027-01-04", end: "2027-01-07", timeZone: null, rrule: null })])).events;
    expect(r).toMatchObject({ allDay: true, start: "2027-01-04", end: "2027-01-07" });
  });
  it("keeps tasks", () => {
    const t = { id: "t", uid: "t", calendarId: "c", title: "Milk", due: "2027-01-05", priority: 3 as const, completedAt: "2027-01-05T10:00:00.000Z" };
    expect(parseIcs(taskResource(t)).tasks[0]).toMatchObject({ title: "Milk", due: "2027-01-05", priority: 3, completedAt: t.completedAt });
  });
});

describe("other apps' files", () => {
  it("maps Windows zones, and falls back to the file's own definition", () => {
    const [a] = parseIcs(wrap("BEGIN:VEVENT\r\nUID:1\r\nDTSTART;TZID=GTB Standard Time:20270104T090000\r\nDURATION:PT45M\r\nSUMMARY:A\r\nEND:VEVENT")).events;
    expect(a).toMatchObject({ timeZone: "Europe/Bucharest", end: "2027-01-04T09:45:00" });
    const vtz = "BEGIN:VTIMEZONE\r\nTZID:Custom\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:+0300\r\nTZOFFSETTO:+0300\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\n";
    const [b] = parseIcs(wrap(`${vtz}BEGIN:VEVENT\r\nUID:1\r\nDTSTART;TZID=Custom:20270104T090000\r\nSUMMARY:B\r\nEND:VEVENT`)).events;
    expect(b).toMatchObject({ start: "2027-01-04T06:00:00", timeZone: "UTC" });
  });
  it("turns a cancelled occurrence into a removed date", () => {
    const [e] = parseIcs(wrap("BEGIN:VEVENT\r\nUID:1\r\nDTSTART:20270104T090000Z\r\nRRULE:FREQ=DAILY\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:1\r\nRECURRENCE-ID:20270105T090000Z\r\nDTSTART:20270105T090000Z\r\nSTATUS:CANCELLED\r\nEND:VEVENT")).events;
    expect(e.exdates).toEqual(["2027-01-05T09:00:00"]);
  });
  it("skips a broken entry and rejects other files", () => {
    const r = parseIcs(wrap("BEGIN:VEVENT\r\nUID:1\r\nSUMMARY:no start\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:2\r\nDTSTART:20270104T090000Z\r\nEND:VEVENT"));
    expect([r.events.length, r.skipped]).toEqual([1, 1]);
    expect(() => parseIcs("<html></html>")).toThrow();
  });
});

it("editing keeps properties Aether does not understand", () => {
  const raw = wrap("BEGIN:VEVENT\r\nUID:u1\r\nDTSTART:20270104T090000Z\r\nDTEND:20270104T100000Z\r\nSUMMARY:Old\r\nX-CONFERENCE:https://meet.example/1\r\nCATEGORIES:WORK\r\nATTENDEE;PARTSTAT=ACCEPTED;ROLE=CHAIR:mailto:b@example.com\r\nBEGIN:VALARM\r\nACTION:EMAIL\r\nTRIGGER:-PT15M\r\nX-KEEP:1\r\nEND:VALARM\r\nEND:VEVENT");
  const e = { ...parseIcs(raw, true).events[0], id: "1", calendarId: "c", title: "New" };
  const out = eventResource(e);
  for (const s of ["SUMMARY:New", "X-CONFERENCE:https://meet.example/1", "CATEGORIES:WORK", "ROLE=CHAIR", "X-KEEP:1", "ACTION:EMAIL"]) expect(out).toContain(s);
  expect(out).not.toContain("SUMMARY:Old");
});

it("writes zone rules that match the real clock changes", () => {
  const text = buildVTimezone("Europe/Bucharest", 2027).toString();
  expect(text).toContain("RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU");
  expect(text).toContain("RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU");
  expect(buildVTimezone("America/New_York", 2027).toString()).toContain("BYMONTH=3;BYDAY=2SU");
  expect(buildVTimezone("Asia/Kolkata", 2027).toString()).toContain("TZOFFSETTO:+0530");
  expect(utcToWall(Date.parse("2027-03-28T01:00:00Z"), "Europe/Bucharest")).toBe("2027-03-28T04:00:00");
});
