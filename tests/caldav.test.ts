/** Runs against a real server when CALDAV_URL is set (see scripts/test-caldav.sh). */
import { describe, expect, it } from "vitest";
import { CalDavClient, type Fetch } from "@/lib/caldav/client";
import { syncAccount, type SyncHost } from "@/lib/caldav/sync";
import { docOccurrences, emptyDoc, removeEvent, saveEvent, saveTask, type StoreDoc } from "@/lib/core/store";
import { completeTask } from "@/lib/core/tasks";
import type { EventDraft } from "@/lib/core/types";

const URL_ = process.env.CALDAV_URL;
const account = { id: "acc", name: "Test", serverUrl: URL_ ?? "", username: "test", password: "test" };
let n = 0;
function device() {
  let doc: StoreDoc = emptyDoc();
  const host: SyncHost = { doc: () => doc, update: async (f) => void (doc = f(doc)), newId: () => `id-${process.pid}-${Date.now()}-${n++}` };
  const client = new CalDavClient(account.serverUrl, account.username, account.password, fetch as Fetch);
  return { host, get doc() { return doc; }, set doc(d) { doc = d; }, sync: () => syncAccount(client, account, host, "my copy") };
}
const events = (d: StoreDoc) => docOccurrences(d, Date.parse("2027-01-01"), Date.parse("2027-03-01"));

describe.skipIf(!URL_)("sync with a real CalDAV server", () => {
  it("rejects a wrong password", async () => {
    await expect(new CalDavClient(URL_!, "test", "wrong", fetch as Fetch).discover()).rejects.toMatchObject({ code: "auth" });
  });

  it("creates, edits, splits, conflicts and deletes across two devices", async () => {
    const a = device(), b = device();
    await a.sync();
    const cal = a.doc.calendars.find((c) => c.accountId)!;
    expect(cal.title).toBe("Work");
    const draft: EventDraft = { calendarId: cal.id, title: "Standup", allDay: false, start: "2027-01-04T09:00:00", end: "2027-01-04T09:30:00",
      timeZone: "Europe/Bucharest", rrule: "FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6", reminders: [10], attendees: [] };
    a.doc = saveEvent(a.doc, null, draft, "all", a.host.newId());
    a.doc = saveTask(a.doc, null, { calendarId: cal.id, title: "Buy milk", due: "2027-01-05", priority: 3 }, a.host.newId());
    expect((await a.sync()).pushed).toBe(2);
    await b.sync();
    expect(events(b.doc)).toHaveLength(6);
    expect(b.doc.tasks[0]).toMatchObject({ title: "Buy milk", priority: 3 });
    expect(events(b.doc)[0].reminders).toEqual([10]);

    // Nothing changed, so nothing moves.
    await a.sync();
    expect(await a.sync()).toMatchObject({ pushed: 0, pulled: 0 });

    // One occurrence changed on B arrives on A.
    const third = events(b.doc)[2];
    b.doc = saveEvent(b.doc, third, { ...draft, calendarId: third.calendarId, title: "Special", start: "2027-01-11T11:00:00", end: "2027-01-11T12:00:00" }, "this", "");
    await b.sync();
    await a.sync();
    expect(events(a.doc).filter((e) => e.title === "Special")).toHaveLength(1);
    expect(events(a.doc)).toHaveLength(6);

    // Both sides edit: the server's stays and the local one becomes a copy.
    const ea = events(a.doc)[0], eb = events(b.doc)[0];
    a.doc = saveEvent(a.doc, ea, { ...draft, title: "From A" }, "all", "");
    b.doc = saveEvent(b.doc, eb, { ...draft, calendarId: eb.calendarId, title: "From B" }, "all", "");
    await a.sync();
    expect((await b.sync()).conflicts).toBe(1);
    expect(new Set(b.doc.events.map((e) => e.title))).toEqual(new Set(["From A", "From B (my copy)"]));
    await b.sync();
    await a.sync();
    expect(a.doc.events).toHaveLength(2);

    // Deleting on A deletes on B.
    for (const e of [...a.doc.events]) a.doc = removeEvent(a.doc, events(a.doc).find((x) => x.id === e.id)!, "all");
    await a.sync();
    await b.sync();
    expect(b.doc.events).toHaveLength(0);
  });
});

describe.skipIf(!URL_)("1.1.0 with a real CalDAV server", () => {
  it("keeps a repeating task going on the other device", async () => {
    const a = device(), b = device();
    await a.sync();
    const calendarId = a.doc.calendars.find((c) => c.accountId)!.id;
    a.doc = saveTask(a.doc, null, { calendarId, title: "Water plants", due: "2027-01-04", rrule: "FREQ=WEEKLY", priority: 0 }, a.host.newId());
    expect((await a.sync()).failed).toBe(0);
    await b.sync();
    const t = b.doc.tasks.find((x) => x.title === "Water plants")!;
    expect(t).toMatchObject({ due: "2027-01-04", rrule: "FREQ=WEEKLY" });
    b.doc = saveTask(b.doc, t.id, completeTask(t, new Date(2027, 0, 4, 10)), "");
    await b.sync();
    await a.sync();
    expect(a.doc.tasks.find((x) => x.title === "Water plants")).toMatchObject({ due: "2027-01-11", completedAt: undefined });
  });
});

describe("keeping the password safe", () => {
  const reply = (url: string, body = ""): Fetch => async () => ({ status: 207, url, headers: { get: () => null }, text: async () => body });
  it("refuses plain HTTP", async () => {
    await expect(new CalDavClient("http://cal.example.com", "u", "p", reply("")).discover()).rejects.toMatchObject({ code: "insecure" });
  });
  it("never follows a server to another site", async () => {
    const xml = '<d:multistatus xmlns:d="DAV:"><d:response><d:href>/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>https://evil.test/</d:href></d:current-user-principal></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>';
    const asked: string[] = [];
    const f: Fetch = async (url, init) => (asked.push(url), reply(url, xml)(url, init));
    await expect(new CalDavClient("https://cal.example.com", "u", "p", f).discover()).rejects.toMatchObject({ code: "host" });
    expect(asked.every((u) => u.startsWith("https://cal.example.com"))).toBe(true);
  });
});
