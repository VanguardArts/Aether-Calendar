import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CalDavClient, type Fetch } from "@/lib/caldav/client";
import { backupKey, openBackup, openBackupWithKey, sealBackup } from "@/lib/core/crypto";
import { callLink, linkify, plainText } from "@/lib/core/links";
import { draftFromIcs, draftFromIntent } from "@/lib/incoming";
import { eventResource, parseIcs, taskResource, upgradeDoc } from "@/lib/core/ics";
import { planReminders } from "@/lib/core/reminders";
import { docOccurrences, emptyDoc, saveEvent, saveTask, setReply, type StoreDoc } from "@/lib/core/store";
import type { TaskDraft } from "@/lib/core/types";
import { expandRule, ruleParts, WEEKDAYS } from "@/lib/core/rrule";
import { completeTask, nextDue } from "@/lib/core/tasks";
import { fakeFromWall, offsetAt } from "@/lib/core/tz";
import { draftFromEvent } from "@/lib/draft";

const wrap = (...lines: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:x", ...lines, "END:VCALENDAR"].join("\r\n");
const todo = (...l: string[]) => wrap("BEGIN:VTODO", "UID:t1", "SUMMARY:Water plants", ...l, "END:VTODO");

describe("repeating tasks", () => {
  const now = new Date(2027, 0, 4, 10);
  const task = (o: Partial<TaskDraft>): TaskDraft => ({ calendarId: "c", title: "T", priority: 0, ...o });
  it("move on to the next date instead of ending the series", () => {
    expect(completeTask(task({ due: "2027-01-04", rrule: "FREQ=WEEKLY;BYDAY=MO" }), now)).toMatchObject({ due: "2027-01-11", completedAt: undefined });
    expect(completeTask(task({ due: "2027-01-04T09:00:00", rrule: "FREQ=DAILY" }), now).due).toBe("2027-01-05T09:00:00");
    expect(completeTask(task({ due: "2027-01-31", rrule: "FREQ=MONTHLY" }), now).due).toBe("2027-03-31");
    expect(nextDue({ due: "2026-05-01", rrule: "FREQ=YEARLY;INTERVAL=5" }, now)).toBe("2031-05-01");
  });
  it("skip dates that have gone by, and deleted ones", () => {
    expect(nextDue({ due: "2026-12-07", rrule: "FREQ=WEEKLY" }, now)).toBe("2027-01-04");
    expect(nextDue({ due: "2027-01-04", rrule: "FREQ=WEEKLY", exdates: ["2027-01-11"] }, now)).toBe("2027-01-18");
  });
  it("count down and then finish", () => {
    const a = completeTask(task({ due: "2027-01-04", rrule: "FREQ=DAILY;COUNT=2" }), now);
    expect(a).toMatchObject({ due: "2027-01-05", rrule: "FREQ=DAILY;COUNT=1" });
    expect(completeTask(a, now).completedAt).toBeTruthy();
  });
  it("ordinary tasks are simply done", () => {
    expect(completeTask(task({ due: "2027-01-04" }), now)).toMatchObject({ due: "2027-01-04", completedAt: now.toISOString() });
  });

  const sync = (source: string, at = now) => {
    const [t] = parseIcs(source, true).tasks;
    return taskResource({ ...completeTask({ ...t, calendarId: "c" }, at), id: "1" } as never);
  };
  it("stay open on the server", () => {
    const out = sync(todo("DTSTART;VALUE=DATE:20270102", "DUE;VALUE=DATE:20270104", "RRULE:FREQ=WEEKLY", "X-KEEP:yes"));
    for (const line of ["DUE;VALUE=DATE:20270111", "DTSTART;VALUE=DATE:20270109", "RRULE:FREQ=WEEKLY", "STATUS:NEEDS-ACTION", "X-KEEP:yes"]) expect(out).toContain(line);
    expect(out).not.toContain("COMPLETED");
  });
  it("without a due date repeat from their start", () => {
    const out = sync(todo("DTSTART;VALUE=DATE:20270104", "RRULE:FREQ=WEEKLY"));
    expect(out).toContain("DTSTART;VALUE=DATE:20270111");
    expect(out).not.toContain("DUE");
  });
  it("leave a date that was not changed exactly as it was", () => {
    const [t] = parseIcs(todo("DUE:20270104T100000Z", "RRULE:FREQ=WEEKLY"), true).tasks;
    expect(taskResource({ ...t, title: "New", id: "1", calendarId: "c" })).toContain("DUE:20270104T100000Z");
  });
  it("show a series with a changed date once", () => {
    const both = wrap("BEGIN:VTODO", "UID:a", "RECURRENCE-ID;VALUE=DATE:20270111", "SUMMARY:Changed", "END:VTODO", "BEGIN:VTODO", "UID:a", "SUMMARY:Series", "DUE;VALUE=DATE:20270104", "RRULE:FREQ=WEEKLY", "END:VTODO");
    expect(parseIcs(both).tasks.map((t) => t.title)).toEqual(["Series"]);
  });
  it("lose the rule when the date is removed", () => {
    const doc = saveTask(emptyDoc(), null, { calendarId: "private:aether", title: "T", priority: 0, rrule: "FREQ=DAILY" }, "1");
    expect(doc.tasks[0].rrule).toBeNull();
  });
  it("are repaired in data from 1.0", () => {
    const raw = todo("DUE;VALUE=DATE:20270104", "RRULE:FREQ=WEEKLY");
    const doc = { ...emptyDoc(), tasks: [{ id: "1", uid: "t1", calendarId: "c", title: "Mine", priority: 0, due: "2027-01-04", raw }] } as StoreDoc;
    expect(upgradeDoc(doc).tasks[0]).toMatchObject({ title: "Mine", rrule: "FREQ=WEEKLY" });
  });
});

const invite = (...extra: string[]) => wrap("BEGIN:VEVENT", "UID:e1", "SUMMARY:Review", "DTSTART;TZID=Europe/Bucharest:20270105T100000", "DTEND;TZID=Europe/Bucharest:20270105T110000",
  "SEQUENCE:3", "ORGANIZER;CN=Boss:mailto:boss@x.com", "ATTENDEE;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:Me@x.com", "ATTENDEE;PARTSTAT=ACCEPTED;X-NUM=7:mailto:ana@x.com",
  "URL:https://meet.example.com/abc", ...extra, "END:VEVENT");
function synced(source: string): StoreDoc {
  const [e] = parseIcs(source, true).events;
  const d = emptyDoc();
  return { ...d, accounts: [{ id: "a", name: "A", serverUrl: "", username: "someone", emails: ["me@x.com"] }],
    calendars: [...d.calendars, { id: "c", title: "Work", color: "#fff", accountId: "a", events: true, tasks: true }], events: [{ ...e, id: "1", calendarId: "c", href: "h", etag: "1" }] };
}
const shown = (d: StoreDoc) => docOccurrences(d, Date.UTC(2027, 0, 1), Date.UTC(2027, 0, 31)).sort((a, b) => a.startDate.localeCompare(b.startDate));

describe("invitations", () => {
  it("recognise your own line, and the link", () => {
    expect(shown(synced(invite()))[0]).toMatchObject({ reply: "pending", canReply: true, link: "https://meet.example.com/abc" });
  });
  it("are not offered for events you organize", () => {
    const d = synced(invite());
    d.accounts[0].emails = ["boss@x.com", "me@x.com"];
    expect(shown(d)[0].reply).toBeUndefined();
  });
  it("send only your own answer", () => {
    const d = synced(invite());
    const after = setReply(d, shown(d)[0], "accepted", "all");
    const out = eventResource(after.events[0]).replace(/\r\n /g, "");
    expect(out).toMatch(/ATTENDEE;PARTSTAT=ACCEPTED;RSVP=TRUE:mailto:Me@x\.com/);
    expect(out).toContain("ATTENDEE;PARTSTAT=ACCEPTED;X-NUM=7:mailto:ana@x.com");
    expect(out).toContain("SEQUENCE:3");
    expect(after.events[0].dirty).toBe(true);
  });
  it("can be answered for one date of a series", () => {
    const d = synced(invite("RRULE:FREQ=WEEKLY;COUNT=3"));
    const after = setReply(d, shown(d)[1], "declined", "this");
    expect(shown(after).map((e) => e.reply)).toEqual(["pending", "declined", "pending"]);
    const out = eventResource(after.events[0]).replace(/\r\n /g, "");
    expect(out.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(out.match(/ORGANIZER;CN=Boss:mailto:boss@x\.com/g)).toHaveLength(2);
    expect(out.match(/RRULE:FREQ=WEEKLY/g)).toHaveLength(1);
    const back = parseIcs(out).events[0].overrides[0];
    expect(back).toMatchObject({ recurrence: "2027-01-12T10:00:00", start: "2027-01-12T10:00:00", end: "2027-01-12T11:00:00" });
    expect(back.attendees.map((a) => a.status)).toEqual(["declined", "accepted"]);
  });
  it("do not remind you once declined", () => {
    const d = synced(invite("BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT10M", "END:VALARM"));
    const at = Date.UTC(2027, 0, 1);
    expect(planReminders(shown(d), [], at)).toHaveLength(1);
    expect(planReminders(shown(setReply(d, shown(d)[0], "declined", "all")), [], at)).toHaveLength(0);
  });
  it("keep the organizer and answers when one date is edited", () => {
    const d = synced(invite("RRULE:FREQ=WEEKLY;COUNT=3"));
    const e = shown(d)[1];
    const after = saveEvent(d, e, { ...draftFromEvent(e), title: "Moved" }, "this", "x");
    const out = eventResource(after.events[0], "me@x.com").replace(/\r\n /g, "");
    expect(out.match(/ORGANIZER/g)).toHaveLength(2);
    expect(out).not.toContain("mailto:me@x.com");
    expect(shown(after)[1]).toMatchObject({ title: "Moved", reply: "pending", link: "https://meet.example.com/abc" });
  });
});

describe("cancelled events", () => {
  it("are not shown, but stay on the server", () => {
    const d = synced(invite("STATUS:CANCELLED"));
    expect(shown(d)).toEqual([]);
    expect(d.events).toHaveLength(1);
  });
  it("disappear from data of 1.0 too", () => {
    const d = synced(invite("STATUS:CANCELLED"));
    delete d.events[0].cancelled;
    expect(shown(upgradeDoc(d))).toEqual([]);
  });
});

it("adds up plain rules exactly as the full calculation does", () => {
  const to = fakeFromWall("2029-01-01");
  for (const freq of ["DAILY", "WEEKLY", "WEEKLY;BYDAY=MO,WE,SU", "WEEKLY;BYDAY=SU,TH,MO;WKST=SU"]) for (const n of [1, 2, 3]) for (const end of ["", ";COUNT=7", ";UNTIL=20280301T065959Z"]) {
    for (const start of ["2027-01-03T09:00:00", "2027-01-04T09:00:00", "2027-01-07"]) {
      const rule = `FREQ=${freq};INTERVAL=${n}${end}`;
      const byday = ruleParts(rule).BYDAY;
      if (byday && !byday.includes(WEEKDAYS[new Date(fakeFromWall(start)).getUTCDay()])) continue;
      // All twelve months change nothing here, but are not "plain".
      const full = expandRule(`${rule};BYMONTH=1,2,3,4,5,6,7,8,9,10,11,12`, start, "Europe/Bucharest", to);
      expect(expandRule(rule, start, "Europe/Bucharest", to), `${rule} from ${start}`).toEqual(full);
    }
  }
});

it("knows the exact offset around clock changes", () => {
  const change = Date.UTC(2027, 2, 28, 1); // Bucharest moves to summer time
  expect([change - 1, change, change + 86400000, change - 86400000].map((ms) => offsetAt(ms, "Europe/Bucharest") / 3600000)).toEqual([2, 3, 3, 2]);
});

describe("the password", () => {
  const asked = async (home: string, other: string) => {
    const hosts = new Set<string>();
    const xml = `<d:multistatus xmlns:d="DAV:"><d:response><d:href>/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>https://${other}/p/</d:href></d:current-user-principal></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`;
    const f: Fetch = async (url) => (hosts.add(new URL(url).hostname), { status: 207, url, headers: { get: () => null }, text: async () => xml });
    await new CalDavClient(home, "u", "p", f).discover().catch(() => {});
    return [...hosts].sort();
  };
  it.each([["cal.example.co.uk", "evil.co.uk"], ["me.github.io", "evil.github.io"], ["me.duckdns.org", "evil.duckdns.org"], ["192.168.1.5", "192.168.1.6"]])("of %s never goes to %s", async (home, other) => {
    expect(await asked(home, other)).toEqual([home]);
  });
  it.each([["caldav.icloud.com", "p12-caldav.icloud.com"], ["example.co.uk", "cal.example.co.uk"]])("of %s may go to %s", async (home, other) => {
    expect(await asked(home, other)).toEqual([home, other].sort());
  });
});

describe("links", () => {
  const urls = (s: string) => linkify(s).flatMap((p) => p.url ?? []);
  it("finds addresses, not the punctuation around them", () => {
    expect(urls("See https://a.example/x_(y), or (www.b.example). Mail ann@c.example!")).toEqual(["https://a.example/x_(y)", "https://www.b.example", "mailto:ann@c.example"]);
    expect(urls("Call +40 721 234 567 or 0721-234-567")).toEqual(["tel:+40721234567", "tel:0721234567"]);
  });
  it("leaves dates, prices and ids alone", () => {
    for (const s of ["2027-01-05 to 05.01.2027", "ID 912 3456 7890", "1.000.000 lei", "09:00 - 10:30", "javascript:alert(1)"]) expect(urls(s), s).toEqual([]);
  });
  it("loses no text", () => {
    for (const s of ["a https://x.example. b", "", "plain", "+40 721 234 567"]) expect(linkify(s).map((p) => p.text).join("")).toBe(s);
  });
  it("reads notes written as HTML", () => {
    expect(plainText('<p>Hi &amp; welcome</p>Join <a href="https://zoom.us/j/1">here</a><br>Bye<script>x</script>')).toBe("Hi & welcome\nJoin here (https://zoom.us/j/1)\nBye");
    expect(plainText("a < b and c > d")).toBe("a < b and c > d");
  });
  it("finds the video call wherever it is", () => {
    expect(callLink({ notes: '<a href="https://us02web.zoom.us/j/1?pwd=2">Join</a>' })).toBe("https://us02web.zoom.us/j/1?pwd=2");
    expect(callLink({ location: "Room 1", notes: "https://example.com/zoom.us/" })).toBeUndefined();
  });
});

describe("from other apps", () => {
  it("fills in the editor", () => {
    const begin = new Date(2027, 0, 5, 9).getTime();
    expect(draftFromIntent({ kind: "event", title: "T", begin, allDay: false })).toMatchObject({ title: "T", allDay: false, start: "2027-01-05T09:00:00", end: "2027-01-05T10:00:00", rrule: null });
    for (const at of [Date.UTC(2027, 0, 5), new Date(2027, 0, 5).getTime()]) expect(draftFromIntent({ kind: "event", begin: at, allDay: true })).toMatchObject({ start: "2027-01-05", end: "2027-01-06" });
  });
  it("survives nonsense", () => {
    expect(draftFromIntent({ kind: "event", allDay: false, begin: 1e300, rrule: "FREQ=SECONDLY" })).toEqual({ title: "", notes: undefined, location: undefined, rrule: null });
    expect(draftFromIntent({ kind: "event", allDay: false, rrule: "FREQ=DAILY\r\nX:1" }).rrule).toBeNull();
  });
  it("opens a single event without inviting its guests", () => {
    const d = draftFromIcs(parseIcs(invite()))!;
    expect(d).toMatchObject({ title: "Review", start: "2027-01-05T10:00:00", timeZone: "Europe/Bucharest", notes: "https://meet.example.com/abc" });
    expect(d).not.toHaveProperty("attendees");
    expect(draftFromIcs(parseIcs(invite("RRULE:FREQ=DAILY", "EXDATE;TZID=Europe/Bucharest:20270106T100000")))).toBeNull();
  });
});

it("automatic backups open with the same passphrase", async () => {
  const rnd = (n: number) => new Uint8Array(randomBytes(n));
  const { salt, key } = await backupKey("correct horse battery", rnd);
  const file = sealBackup("plans", salt, key, rnd);
  expect(await openBackup(file, "correct horse battery")).toBe("plans");
  expect(openBackupWithKey(file, key)).toBe("plans");
});
