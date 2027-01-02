import { eventResource, parseIcs, taskResource } from "../core/ics";
import type { CalDavAccount, StoreDoc, StoredCalendar, StoredEvent, StoredTask } from "../core/store";
import type { CalDavClient } from "./client";

export interface SyncHost {
  doc(): StoreDoc;
  /** Must apply to the latest document: people keep editing during a sync. */
  update(fn: (doc: StoreDoc) => StoreDoc): Promise<void>;
  newId(): string;
}
export interface SyncResult {
  pushed: number;
  pulled: number;
  conflicts: number;
  /** Changes the server refused; they stay here and are tried again. */
  failed: number;
}

const PALETTE = ["#5BA8F5", "#5BD68A", "#F5A65B", "#F4628A", "#5EEAD4", "#C77DFF"];

/**
 * Push local changes, then pull the server's. When both sides changed the same
 * event, the server's version stays in place and the local one is kept as a
 * separate copy, so nothing is lost silently.
 */
export async function syncAccount(client: CalDavClient, account: CalDavAccount, host: SyncHost, copyLabel: string): Promise<SyncResult> {
  const result: SyncResult = { pushed: 0, pulled: 0, conflicts: 0, failed: 0 };
  const collections = await client.discover();

  await host.update((doc) => {
    const mine = doc.calendars.filter((c) => c.accountId === account.id);
    const kept = mine.filter((c) => collections.some((x) => x.url === c.url));
    // Never drop a calendar that still holds changes the server has not seen.
    const gone = new Set(mine.filter((c) => !kept.includes(c) && ![...doc.events, ...doc.tasks].some((e) => e.calendarId === c.id && e.dirty)).map((c) => c.id));
    const fresh = collections.filter((x) => !mine.some((c) => c.url === x.url)).map((x, i): StoredCalendar => ({
      id: `private:${host.newId()}`,
      title: x.title,
      color: x.color ?? PALETTE[(mine.length + i) % PALETTE.length],
      accountId: account.id,
      url: x.url,
      readOnly: x.readOnly,
      events: x.events,
      tasks: x.tasks,
    }));
    return {
      ...doc,
      accounts: doc.accounts.map((a) => (a.id === account.id ? { ...a, emails: client.emails } : a)),
      calendars: [
        ...doc.calendars.filter((c) => !gone.has(c.id)).map((c) => {
          const x = c.accountId === account.id && collections.find((y) => y.url === c.url);
          return x ? { ...c, title: x.title, color: x.color ?? c.color, readOnly: x.readOnly, events: x.events, tasks: x.tasks } : c;
        }),
        ...fresh,
      ],
      events: doc.events.filter((e) => !gone.has(e.calendarId)),
      tasks: doc.tasks.filter((t) => !gone.has(t.calendarId)),
      tombstones: doc.tombstones.filter((t) => !gone.has(t.calendarId)),
    };
  });

  const calendars = host.doc().calendars.filter((c) => c.accountId === account.id && collections.some((x) => x.url === c.url));
  for (const cal of calendars) {
    const ctag = collections.find((x) => x.url === cal.url)?.ctag;
    const changed = await push(client, account, cal, host, result, copyLabel);
    if (!changed && ctag && ctag === cal.ctag) continue;
    await pull(client, cal, host, result);
    // After a push the tag is already stale, so look again next time.
    await host.update((doc) => ({
      ...doc,
      calendars: doc.calendars.map((c) => (c.id === cal.id ? { ...c, ctag: changed ? undefined : ctag } : c)),
    }));
  }
  return result;
}

async function push(client: CalDavClient, account: CalDavAccount, cal: StoredCalendar, host: SyncHost, result: SyncResult, copyLabel: string): Promise<boolean> {
  let changed = false;
  for (const t of host.doc().tombstones.filter((x) => x.calendarId === cal.id)) {
    try {
      if ((await client.remove(t.href, t.etag)) === "conflict") result.conflicts++;
      await host.update((doc) => ({ ...doc, tombstones: doc.tombstones.filter((x) => x.href !== t.href) }));
      changed = true;
    } catch (e) {
      if (!isRefusal(e)) throw e;
      result.failed++;
    }
  }
  const organizer = client.emails[0] ?? (account.username.includes("@") ? account.username : undefined);
  const doc = host.doc();
  const dirty: [item: StoredEvent | StoredTask, kind: "events" | "tasks"][] = [
    ...doc.events.filter((e) => e.calendarId === cal.id && e.dirty).map((e) => [e, "events"] as [StoredEvent, "events"]),
    ...doc.tasks.filter((t) => t.calendarId === cal.id && t.dirty).map((t) => [t, "tasks"] as [StoredTask, "tasks"]),
  ];
  for (const [item, kind] of dirty) {
    const href = item.href ?? new URL(`${encodeURIComponent(item.uid)}.ics`, cal.url!.replace(/\/?$/, "/")).toString();
    let res;
    let data: string;
    try {
      data = kind === "events" ? eventResource(item as StoredEvent, organizer) : taskResource(item as StoredTask);
      res = await client.put(href, data, item.href ? item.etag : undefined);
    } catch (e) {
      if (!isRefusal(e)) throw e;
      result.failed++;
      continue;
    }
    changed = true;
    if (res === "conflict") {
      result.conflicts++;
      const id = host.newId();
      // Rename the local version; the pull below brings back the server's.
      await patch(host, kind, item.id, (x) => ({
        ...x, id, uid: id, title: `${x.title} (${copyLabel})`, href: undefined, etag: undefined, raw: undefined, dirty: true,
      }));
      continue;
    }
    result.pushed++;
    const etag = res.etag;
    await patch(host, kind, item.id, (x) => ({ ...x, href, etag, raw: data, dirty: x !== item }));
  }
  return changed;
}

const isRefusal = (e: unknown) => {
  const s = (e as { status?: number }).status ?? 0;
  return s >= 400 && s < 500 && s !== 401;
};

function patch(host: SyncHost, kind: "events" | "tasks", id: string, fn: <T extends StoredEvent | StoredTask>(x: T) => T) {
  return host.update((doc) => ({ ...doc, [kind]: (doc[kind] as StoredEvent[]).map((x) => (x.id === id ? fn(x) : x)) }));
}

async function pull(client: CalDavClient, cal: StoredCalendar, host: SyncHost, result: SyncResult) {
  const server = await client.etags(cal.url!);
  const doc = host.doc();
  const local = new Map([...doc.events, ...doc.tasks].filter((e) => e.calendarId === cal.id && e.href).map((e) => [e.href!, e]));
  const wanted = [...server].filter(([url, etag]) => {
    const l = local.get(url);
    return !l || (!l.dirty && l.etag !== etag);
  }).map(([url]) => url);
  const got = wanted.length ? await client.fetchMany(cal.url!, wanted) : [];
  const parsed = got.flatMap((g) => {
    try {
      const { events, tasks } = parseIcs(g.data, true);
      return [{ ...g, event: events[0], task: tasks[0] }];
    } catch {
      return []; // unreadable on the server; leave it alone there
    }
  });
  await host.update((d) => {
    const deleted = new Set(d.tombstones.map((t) => t.href));
    const apply = <T extends StoredEvent | StoredTask>(list: T[], pick: (p: (typeof parsed)[number]) => Omit<T, "id" | "calendarId"> | undefined): T[] => {
      const incoming = new Map(parsed.filter((p) => pick(p) && !deleted.has(p.url)).map((p) => [p.url, p]));
      const kept = list.flatMap((x) => {
        if (x.calendarId !== cal.id || !x.href) return [x];
        const p = incoming.get(x.href);
        incoming.delete(x.href);
        // Edited here while this sync was running: settle it next time.
        if (x.dirty) return [x];
        if (p) return [{ ...x, ...pick(p)!, href: p.url, etag: p.etag }];
        return server.has(x.href) ? [x] : [];
      });
      const added = [...incoming.values()].map((p) => ({ ...pick(p)!, id: host.newId(), calendarId: cal.id, href: p.url, etag: p.etag }) as T);
      return [...kept, ...added];
    };
    return {
      ...d,
      events: apply(d.events, (p) => p.event as never),
      tasks: apply(d.tasks, (p) => p.task as never),
    };
  });
  result.pulled += parsed.length;
}
