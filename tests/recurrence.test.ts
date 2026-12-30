import { describe, expect, it } from "vitest";
import { expandRule, formatSimpleRule, parseSimpleRule, remainingRule, sameRule, truncateRule } from "@/lib/core/rrule";
import { nthWeekday, shiftRule } from "@/lib/core/series";
import { fakeFromWall, isValidTimeZone, utcToWall, wallToUtc } from "@/lib/core/tz";

const until = (d: string) => fakeFromWall(d);

describe("time zones", () => {
  it("round-trips across zones and seasons", () => {
    for (const tz of ["Europe/Bucharest", "America/New_York", "Asia/Kolkata", "Australia/Lord_Howe", "UTC"])
      for (const w of ["2027-01-15T09:30:00", "2027-07-15T23:59:59", "2027-12-31T00:00:00"])
        expect(utcToWall(wallToUtc(w, tz), tz)).toBe(w);
  });
  it("uses the right offsets", () => {
    expect(new Date(wallToUtc("2027-01-15T09:00:00", "Europe/Bucharest")).toISOString()).toBe("2027-01-15T07:00:00.000Z");
    expect(new Date(wallToUtc("2027-07-15T09:00:00", "Europe/Bucharest")).toISOString()).toBe("2027-07-15T06:00:00.000Z");
  });
  it("moves a time in the spring gap forward", () => {
    expect(utcToWall(wallToUtc("2027-03-14T02:30:00", "America/New_York"), "America/New_York")).toBe("2027-03-14T03:30:00");
  });
  it("rejects unknown zones", () => expect(isValidTimeZone("Nope/Nowhere")).toBe(false));
});

describe("rules", () => {
  it("expands every Monday and Wednesday", () => {
    expect(expandRule("FREQ=WEEKLY;BYDAY=MO,WE", "2027-01-04T09:00:00", "UTC", until("2027-01-14"))).toEqual([
      "2027-01-04T09:00:00", "2027-01-06T09:00:00", "2027-01-11T09:00:00", "2027-01-13T09:00:00",
    ]);
  });
  it("honours COUNT, INTERVAL and month ends", () => {
    expect(expandRule("FREQ=DAILY;INTERVAL=2;COUNT=3", "2027-01-01", null, until("2030-01-01"))).toEqual(["2027-01-01", "2027-01-03", "2027-01-05"]);
    expect(expandRule("FREQ=MONTHLY;COUNT=3", "2027-01-31", null, until("2030-01-01"))).toEqual(["2027-01-31", "2027-03-31", "2027-05-31"]);
  });
  it("reads UTC UNTIL in the event's zone", () => {
    // 21:30Z on the 5th is 23:30 in Bucharest, so the 23:00 event still happens.
    expect(expandRule("FREQ=DAILY;UNTIL=20270105T213000Z", "2027-01-03T23:00:00", "Europe/Bucharest", until("2028-01-01"))).toHaveLength(3);
  });
  it("round-trips rules the editor can show and refuses the others", () => {
    const s = { freq: "WEEKLY" as const, interval: 2, byDay: ["MO", "FR"], until: "2027-06-30", count: undefined };
    const text = formatSimpleRule(s, "2027-01-04T09:00:00", "Europe/Bucharest");
    expect(text).toBe("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;UNTIL=20270630T205959Z");
    expect(parseSimpleRule(text, "Europe/Bucharest")).toEqual(s);
    expect(parseSimpleRule("FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=1", null)).toBeNull();
  });
  it("splits without losing or repeating occurrences", () => {
    const start = "2027-01-01T09:00:00", rule = "FREQ=DAILY;COUNT=10", split = "2027-01-05T09:00:00";
    const head = expandRule(truncateRule(rule, split, "UTC"), start, "UTC", until("2028-01-01"));
    const tail = expandRule(remainingRule(rule, start, "UTC", split), split, "UTC", until("2028-01-01"));
    expect([...head, ...tail]).toEqual(expandRule(rule, start, "UTC", until("2028-01-01")));
  });
  it("moves BYDAY with the series", () => {
    expect(shiftRule("FREQ=WEEKLY;BYDAY=MO,WE", "2027-01-04", "2027-01-05")).toBe("FREQ=WEEKLY;BYDAY=TU,TH");
    expect(shiftRule("FREQ=MONTHLY;BYDAY=2TU", "2027-01-12", "2027-01-20")).toBe("FREQ=MONTHLY;BYDAY=3WE");
    expect(nthWeekday("2027-01-29")).toBe("-1FR");
  });
  it("compares rules by meaning", () => {
    expect(sameRule("FREQ=WEEKLY;WKST=SU;BYDAY=WE,MO", "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE")).toBe(true);
    expect(sameRule("FREQ=WEEKLY", null)).toBe(false);
  });
});
