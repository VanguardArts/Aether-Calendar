import { describe, expect, it } from "vitest";
import { weekLanes } from "@/lib/core/monthLayout";
import type { AetherEvent } from "@/lib/core/types";
import { draftFromEvent, movedDraft, setAllDay, setEnd, setStart } from "@/lib/draft";
import { de } from "@/lib/i18n/de";
import { en } from "@/lib/i18n/en";
import { es } from "@/lib/i18n/es";
import { fr } from "@/lib/i18n/fr";
import { ro } from "@/lib/i18n/ro";
import { applyPending, hide, shift, type Pending } from "@/lib/pending";
import { pickCalendar } from "@/lib/pickCalendar";
import { widgetRange } from "@/lib/widgets/range";

const DAY = 86400000;
const ev = (n: number, o: Partial<AetherEvent> = {}): AetherEvent => ({
  key: `a@${n}`, id: "a", calendarId: "c", title: "T", startDate: new Date(n).toISOString(), endDate: new Date(n + 3600000).toISOString(), allDay: false,
  color: "#fff", rrule: "FREQ=DAILY", recurring: true, timeZone: "Europe/Bucharest", instance: n, reminders: [5], attendees: [], readOnly: false, ...o });

describe("undo", () => {
  const list = [0, 1, 2].map((d) => ev(d * DAY)).concat(ev(0, { id: "b", key: "b" }));
  it.each([["this", 3], ["future", 2], ["all", 1]] as const)("hides %s", (scope, left) => {
    expect(hide(list[1], scope)(list)).toHaveLength(left);
  });
  it("moves only the chosen occurrence", () => {
    const moved = shift(list[1], "this", 60000)(list);
    expect(moved.map((e) => Date.parse(e.startDate))).toEqual([0, DAY + 60000, 2 * DAY, 0]);
  });
  it("is not applied twice to data that already contains it", () => {
    const op: Pending = { until: null, apply: shift(list[1], "all", 60000), commit: async () => {} };
    expect(applyPending(list, 4, [op])[0].startDate).not.toBe(list[0].startDate);
    op.until = 5;
    expect(applyPending(list, 4, [op])[0].startDate).not.toBe(list[0].startDate);
    expect(applyPending(list, 5, [op])).toEqual(list);
  });
});

describe("editor", () => {
  const d = draftFromEvent(ev(Date.parse("2027-01-15T12:00:00Z")));
  it("shows the event in its own zone", () => expect([d.start, d.end]).toEqual(["2027-01-15T14:00:00", "2027-01-15T15:00:00"]));
  it("keeps the length when the start moves, and the end after the start", () => {
    expect(setStart(d, "2027-02-01T23:30:00").end).toBe("2027-02-02T00:30:00");
    expect(setEnd(d, "2027-01-15T10:00:00").end).toBe("2027-01-15T15:00:00");
    const all = { ...d, allDay: true, start: "2027-03-27", end: "2027-03-30" };
    expect(setStart(all, "2027-03-28").end).toBe("2027-03-31");
    expect(setEnd(all, "2027-03-20").end).toBe("2027-03-28");
  });
  it("switches to all day and back", () => {
    const two = setAllDay({ ...d, end: "2027-01-17T00:00:00" }, true, 9);
    expect([two.start, two.end, two.timeZone]).toEqual(["2027-01-15", "2027-01-17", null]);
    const back = setAllDay(two, false, 23);
    expect([back.start, back.end]).toEqual(["2027-01-15T22:00:00", "2027-01-16T23:00:00"]);
  });
  it("dragging an all-day event keeps whole local days", () => {
    const s = new Date(2027, 2, 27), e = new Date(2027, 2, 29);
    const x = movedDraft(ev(s.getTime(), { allDay: true, timeZone: null, startDate: s.toISOString(), endDate: e.toISOString() }), 0, null);
    expect([x.start, x.end]).toEqual(["2027-03-27", "2027-03-29"]);
  });
});

it("month bars never share a line", () => {
  const lanes = weekLanes([[0, 0], [2, 9], [-3, 2], [2, 2], [3, 1]] as [number, number][], (x) => x);
  expect(lanes.map((l) => [l.from, l.to, l.lane])).toEqual([[0, 2, 0], [0, 0, 1], [2, 6, 1], [2, 2, 2]]);
});

it("new events never go to a read-only calendar", () => {
  const c = (id: string, allowsModifications: boolean, o = {}) => ({ id, title: id, color: "", allowsModifications, kind: "device" as const, ...o });
  expect(pickCalendar([c("ro", false, { isPrimary: true }), c("x", true)], "ro")).toBe("x");
  expect(pickCalendar([c("x", true), c("p", true, { isPrimary: true })])).toBe("p");
});

it("widget ranges follow the week start and any offset", () => {
  const now = new Date(2027, 0, 13, 15);
  const s = { monthOffset: 5, agendaMode: "week" as const, agendaOffset: -1, day: "" };
  const week = widgetRange("Agenda", s, 1, now);
  expect([week.from, week.to]).toEqual([new Date(2027, 0, 4), new Date(2027, 0, 11)]);
  const month = widgetRange("Month", s, 1, now);
  expect(month.month).toEqual(new Date(2027, 5, 1));
  expect(month.from).toEqual(new Date(2027, 4, 31));
});

it("translations keep every placeholder", () => {
  const slots = (x: string) => (x.match(/\{\w+\}/g) ?? []).sort();
  for (const lang of [ro, de, es, fr]) for (const k of Object.keys(en) as (keyof typeof en)[]) expect(slots(lang[k]), k).toEqual(slots(en[k]));
});
