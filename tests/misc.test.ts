import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createBackup, fromBase64, open, openBackup, seal, toBase64 } from "@/lib/core/crypto";
import { layoutOverlaps } from "@/lib/core/layout";
import { parseDateQuery, parseQuickAdd } from "@/lib/core/quickAdd";
import { planReminders } from "@/lib/core/reminders";
import type { AetherEvent } from "@/lib/core/types";
import { localDay } from "@/lib/core/tz";
import { eventsForDay, monthMatrix, nextHour } from "@/lib/dateUtils";

const rnd = (n: number) => new Uint8Array(randomBytes(n));

describe("encryption", () => {
  it("round-trips, hides the text and detects tampering", () => {
    const key = rnd(32), text = "Dentist 🎉 ünï";
    const box = seal(text, key, rnd);
    expect(open(box, key)).toBe(text);
    expect(box).not.toBe(seal(text, key, rnd));
    const bad = fromBase64(box);
    bad[30] ^= 1;
    expect(() => open(toBase64(bad), key)).toThrow();
    expect(() => open(box, rnd(32))).toThrow();
  });
  it("matches standard base64 at every length", () => {
    for (let n = 0; n < 20; n++) {
      const b = rnd(n);
      expect(toBase64(b)).toBe(Buffer.from(b).toString("base64"));
      expect([...fromBase64(toBase64(b))]).toEqual([...b]);
    }
  });
  it("backs up with a passphrase", async () => {
    const f = await createBackup("secret plans", "correct horse battery", rnd);
    expect(f).not.toContain("secret");
    expect(await openBackup(f, "correct horse battery")).toBe("secret plans");
    await expect(openBackup(f, "wrong passphrase")).rejects.toThrow();
    await expect(createBackup("x", "short", rnd)).rejects.toThrow();
    await expect(openBackup(JSON.stringify({ ...JSON.parse(f), N: 2 ** 30 }), "x")).rejects.toThrow("Unsupported");
  });
});

it("places overlapping events side by side", () => {
  const r = layoutOverlaps([[9, 11], [9, 11], [10, 12], [12, 13]] as [number, number][], (x) => x);
  expect(r.map((p) => [p.column, p.columns])).toEqual([[0, 3], [1, 3], [2, 3], [0, 1]]);
});

describe("quick add", () => {
  const now = new Date(2027, 0, 4, 10, 0); // a Monday
  it("English", () => {
    expect(parseQuickAdd("Lunch with Sam tomorrow 1pm at Cafe Lumen", "en", now)).toEqual({
      title: "Lunch with Sam", location: "Cafe Lumen", allDay: false, start: "2027-01-05T13:00:00", end: "2027-01-05T14:00:00", rrule: null });
    expect(parseQuickAdd("Yoga every monday 6pm", "en", now)).toMatchObject({ title: "Yoga", rrule: "FREQ=WEEKLY;BYDAY=MO" });
    expect(parseQuickAdd("Trip Jan 10 - Jan 12", "en", now)).toMatchObject({ allDay: true, start: "2027-01-10", end: "2027-01-13" });
    expect(parseQuickAdd("Water plants every day", "en", now)).toMatchObject({ title: "Water plants", rrule: "FREQ=DAILY" });
  });
  it("other languages", () => {
    expect(parseQuickAdd("Prânz cu Ana mâine la 13:00", "ro", now)).toMatchObject({ title: "Prânz cu Ana", start: "2027-01-05T13:00:00" });
    expect(parseQuickAdd("Dentist vineri ora 9", "ro", now)).toMatchObject({ title: "Dentist", start: "2027-01-08T09:00:00" });
    expect(parseQuickAdd("Mittagessen morgen um 13 Uhr", "de", now)).toMatchObject({ title: "Mittagessen", start: "2027-01-05T13:00:00" });
    expect(parseQuickAdd("Comida mañana a las 13:00", "es", now)).toMatchObject({ title: "Comida", start: "2027-01-05T13:00:00" });
    expect(parseQuickAdd("Déjeuner demain à 13h", "fr", now)).toMatchObject({ title: "Déjeuner", start: "2027-01-05T13:00:00" });
  });
  it("only jumps to real dates", () => {
    for (const q of ["Lunch 2", "Room 5", "Meeting 3", "9am", ""]) expect(parseDateQuery(q, "en", now), q).toBeNull();
    expect(localDay(parseDateQuery("Aug 12", "en", now)!)).toBe("2027-08-12");
    expect(localDay(parseDateQuery("2027-01-15", "en", now)!)).toBe("2027-01-15");
    expect(localDay(parseDateQuery("tomorrow", "en", now)!)).toBe("2027-01-05");
    expect(localDay(parseDateQuery("mâine", "ro", now)!)).toBe("2027-01-05");
  });
});

const occ = (o: Partial<AetherEvent>): AetherEvent => ({
  key: "k", id: "i", calendarId: "c", title: "T", startDate: new Date(2027, 0, 5, 9).toISOString(), endDate: new Date(2027, 0, 5, 10).toISOString(),
  allDay: false, color: "#fff", rrule: null, recurring: false, timeZone: null, instance: 0, reminders: [], attendees: [], readOnly: false, ...o });

it("plans the nearest reminders first and skips past or finished ones", () => {
  const now = new Date(2027, 0, 5, 8, 55).getTime();
  const r = planReminders(
    [occ({ reminders: [10, 0] }), occ({ key: "d", allDay: true, startDate: new Date(2027, 0, 6).toISOString(), reminders: [0] })],
    [{ id: "t", calendarId: "c", title: "Task", due: "2027-01-05T12:00:00", priority: 0 }, { id: "u", calendarId: "c", title: "Done", due: "2027-01-07", completedAt: "x", priority: 0 }], now);
  expect(r.map((x) => [x.title, new Date(x.at).getHours()])).toEqual([["T", 9], ["Task", 12], ["T", 9]]);
});

it("shows an event on every day it covers, and not on the day it ends at midnight", () => {
  const e = occ({ allDay: true, startDate: new Date(2027, 0, 5).toISOString(), endDate: new Date(2027, 0, 7).toISOString() });
  expect([4, 5, 6, 7].map((d) => eventsForDay([e], new Date(2027, 0, d)).length)).toEqual([0, 1, 1, 0]);
});

it("builds a steady grid and sensible new-event times", () => {
  expect(monthMatrix(new Date(2027, 1, 1), 1)).toHaveLength(6);
  expect(nextHour(new Date(2027, 0, 9), new Date(2027, 0, 4, 14, 20)).getHours()).toBe(15);
});

it("quick add: 'tomorrow' counts from today, a bare time from the day on screen", () => {
  const now = new Date(2026, 11, 30, 10), day = new Date(2027, 1, 5);
  expect(parseQuickAdd("Lunch tomorrow 13:00", "en", now, day)?.start).toBe("2026-12-31T13:00:00");
  expect(parseQuickAdd("Lunch 13:00-14:30", "en", now, day)).toMatchObject({ start: "2027-02-05T13:00:00", end: "2027-02-05T14:30:00" });
  expect(parseQuickAdd("Holiday", "en", now, day)).toMatchObject({ allDay: true, start: "2027-02-05", end: "2027-02-06" });
});
