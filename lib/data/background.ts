import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { native } from "@/modules/aether-native";

import { CalDavClient, CalDavError, type Fetch } from "../caldav/client";
import { syncAccount } from "../caldav/sync";
import { planReminders } from "../core/reminders";
import type { CalDavAccount } from "../core/store";
import { localDateToWall } from "../core/tz";
import { addDays, format, formatTime, isSameDay } from "../dateUtils";
import { applyLanguage, language, t } from "../i18n";
import { runAutoBackup } from "./autoBackup";
import { getEvents, getTasks } from "./repository";
import { deletePassword, loadPassword, loadStore, newId, savePassword, updateStore } from "./privateStore";
import { readSettings } from "./settings";

/** Hand the next reminders to the system. Safe to call often. */
export async function refreshReminders(): Promise<void> {
  if (!native) return;
  const s = await readSettings();
  applyLanguage(s.language);
  let items: object[] = [];
  if (s.reminders) {
    const now = Date.now();
    const events = await getEvents(now - 86400000, addDays(new Date(), 60).getTime(), { hidden: s.hiddenCalendars });
    const wanted = events.filter((e) => s.deviceReminders || !e.calendarId.startsWith("device:"));
    const ends = new Map(wanted.map((e) => [e.key, Date.parse(e.endDate)]));
    items = planReminders(wanted, await getTasks(s.hiddenCalendars), now).map((r) => {
      const start = new Date(r.start);
      const day = isSameDay(start, new Date(r.at)) ? t("today") : isSameDay(start, addDays(new Date(r.at), 1)) ? t("tomorrow") : format(start, "EEE d MMM");
      const when = r.allDay ? day : `${day}, ${formatTime(start, s.timeFormat)}`;
      return {
        id: r.id,
        at: r.at,
        title: r.title || t("noTitle"),
        body: [r.kind === "task" ? t("taskDue") : when, r.location].filter(Boolean).join(" · "),
        // For Android to work out again after a change of time zone.
        ...(r.allDay || r.kind === "task"
          ? { wall: localDateToWall(new Date(r.at)) }
          : { start: r.start, when, clock: s.timeFormat === "12h" ? "h:mm a" : "HH:mm", days: [t("today"), t("tomorrow")], lang: language() }),
        url: r.kind === "task" ? "aethercalendar:///tasks" : `aethercalendar:///?date=${format(start, "yyyy-MM-dd")}`,
        until: Math.max(r.start + 3600000, ends.get(r.id.split("#")[0]) ?? 0),
      };
    });
  }
  await native.setReminders(JSON.stringify(items), t("reminders"), t("hiddenReminder"));
}

let asked = false;
/** Ask when the first reminder is set, when it is clear what it is for. */
export function askForNotifications(): void {
  if (!native || asked) return;
  asked = true;
  const n = native;
  void readSettings()
    .then(async (s) => {
      if (s.reminders && !(await n.notificationsAllowed())) await n.requestNotifications();
    })
    .catch((e) => console.warn("Notifications", e));
}

const running = new Map<string, Promise<void>>();

export function syncOne(account: CalDavAccount): Promise<void> {
  const busy = running.get(account.id);
  if (busy) return busy;
  const run = (async () => {
    let error: string | undefined;
    try {
      const password = await loadPassword(account.id);
      if (!password) throw new CalDavError("auth");
      let doc = await loadStore();
      await syncAccount(
        new CalDavClient(account.serverUrl, account.username, password, fetch as Fetch),
        account,
        {
          doc: () => doc,
          update: async (fn) => {
            await updateStore(fn);
            doc = await loadStore();
          },
          newId,
        },
        t("myCopy"),
      );
    } catch (e) {
      error = e instanceof CalDavError ? e.code : "server";
      console.warn("Sync failed", error);
    }
    await updateStore((d) => ({
      ...d,
      accounts: d.accounts.map((a) => (a.id === account.id ? { ...a, lastError: error, ...(error ? {} : { lastSync: Date.now() }) } : a)),
    }));
  })().finally(() => running.delete(account.id));
  running.set(account.id, run);
  return run;
}

export async function syncAll(): Promise<void> {
  if (Platform.OS === "web") return;
  for (const a of (await loadStore()).accounts) await syncOne(a);
}

export async function addAccount(serverUrl: string, username: string, password: string): Promise<void> {
  const client = new CalDavClient(serverUrl, username, password, fetch as Fetch);
  await client.discover(); // proves that the address and password work
  const id = newId();
  await savePassword(id, password);
  const url = /^https?:/i.test(serverUrl.trim()) ? serverUrl.trim() : `https://${serverUrl.trim()}`;
  const account: CalDavAccount = { id, name: `${username.split("@")[0]} · ${new URL(url).hostname}`, serverUrl: url, username };
  await updateStore((d) => ({ ...d, accounts: [...d.accounts, account] }));
  await syncOne(account);
}

/** Removes the copy on this phone. The server keeps everything. */
export async function removeAccount(id: string): Promise<void> {
  await running.get(id);
  await updateStore((d) => {
    const cals = new Set(d.calendars.filter((c) => c.accountId === id).map((c) => c.id));
    const keep = (x: { calendarId: string }) => !cals.has(x.calendarId);
    return {
      ...d,
      accounts: d.accounts.filter((a) => a.id !== id),
      calendars: d.calendars.filter((c) => !cals.has(c.id)),
      events: d.events.filter(keep),
      tasks: d.tasks.filter(keep),
      tombstones: d.tombstones.filter(keep),
    };
  });
  await deletePassword(id);
}

const TASK = "aether-refresh";
if (Platform.OS !== "web") {
  TaskManager.defineTask(TASK, async () => {
    try {
      await syncAll();
      await refreshReminders();
      await runAutoBackup();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}
export async function startBackgroundRefresh() {
  if (Platform.OS === "web") return;
  try {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 });
  } catch (e) {
    console.warn("Background refresh is not available", e);
  }
}
