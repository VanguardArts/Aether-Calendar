import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { native } from "@/modules/aether-native";

import { docOccurrences, PRIVATE_CALENDAR, removeEvent, removeTask, saveEvent, saveTask, setReply } from "../core/store";
import { toInstant } from "../core/series";
import type { AetherCalendar, AetherEvent, AetherTask, Attendee, EventDraft, EventRef, Reply, Scope, TaskDraft } from "../core/types";
import { t } from "../i18n";
import { DeviceCalendars } from "./device";
import { loadStore, newId, onStoreChange, updateStore } from "./privateStore";

/** One place to read and write every calendar, whichever kind it is. */
export const device = native && Platform.OS !== "web" ? new DeviceCalendars(native, Platform.OS as "android" | "ios") : null;
const COLORS_KEY = "aether.eventColors.v1";
const isDevice = (id: string) => id.startsWith("device:");

export type Permission = "granted" | "denied" | "undetermined";
export async function devicePermission(ask = false): Promise<Permission> {
  if (!native) return "denied";
  const p = await (ask ? native.requestCalendarPermission() : native.getCalendarPermission());
  return p.granted ? "granted" : p.status === "undetermined" ? "undetermined" : "denied";
}
const canUseDevice = async () => !!device && (await devicePermission()) === "granted";

export async function getCalendars(): Promise<AetherCalendar[]> {
  const doc = await loadStore();
  const accounts = new Map(doc.accounts.map((a) => [a.id, a.name]));
  const own = doc.calendars.map((c): AetherCalendar => ({
    id: c.id,
    title: c.id === PRIVATE_CALENDAR ? t("privateCalendar") : c.title,
    color: c.color,
    allowsModifications: !c.readOnly,
    source: c.accountId ? accounts.get(c.accountId) : undefined,
    kind: c.accountId ? "caldav" : "private",
    supportsEvents: c.events,
    supportsTasks: c.tasks,
  }));
  return (await canUseDevice()) ? [...own, ...(await device!.calendars())] : own;
}

async function readColors(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(COLORS_KEY)) ?? "{}");
  } catch {
    return {};
  }
}

export async function getEvents(from: number, to: number, opts: { query?: string; hidden?: string[] } = {}): Promise<AetherEvent[]> {
  const doc = await loadStore();
  const lists = [docOccurrences(doc, from, to, opts.query)];
  if (await canUseDevice()) {
    const cals = new Map((await device!.calendars()).map((c) => [c.id, c.color]));
    lists.push(await device!.events(from, to, await readColors(), cals, opts.query));
  }
  const hidden = new Set(opts.hidden);
  return lists.flat().filter((e) => !hidden.has(e.calendarId)).sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export async function getDetails(e: EventRef): Promise<{ attendees: Attendee[]; organizer?: string; rrule: string | null }> {
  if (isDevice(e.calendarId)) return device!.details(e);
  const s = (await loadStore()).events.find((x) => x.id === e.id);
  const o = s?.overrides.find((x) => toInstant(x.recurrence, s.timeZone) === e.instance);
  return { attendees: (o ?? s)?.attendees ?? [], organizer: (o ?? s)?.organizer, rrule: s?.rrule ?? null };
}

async function setColor(id: string, instance: number | null, color: string | null | undefined) {
  const all = await readColors();
  const key = instance === null ? id : `${id}@${instance}`;
  if (color) all[key] = color;
  else delete all[key];
  await AsyncStorage.setItem(COLORS_KEY, JSON.stringify(all));
}

/** Saves an event, moving it between the phone and Aether when asked to. */
export async function saveEventIn(ref: EventRef | null, draft: EventDraft, scope: Scope): Promise<void> {
  const crossing = ref && isDevice(ref.calendarId) !== isDevice(draft.calendarId);
  if (crossing) {
    await saveEventIn(null, draft, "all");
    await removeEventIn(ref, scope);
    return;
  }
  if (isDevice(draft.calendarId)) {
    const id = await device!.save(ref, draft, scope);
    await setColor(id, ref?.recurring && scope === "this" ? ref.instance : null, draft.color);
    return;
  }
  const id = newId();
  await updateStore((doc) => saveEvent(doc, ref, draft, scope, id));
}

export async function removeEventIn(ref: EventRef, scope: Scope): Promise<void> {
  if (isDevice(ref.calendarId)) {
    await device!.remove(ref, scope);
    if (scope === "all" || !ref.recurring) await setColor(ref.id, null, null);
    return;
  }
  await updateStore((doc) => removeEvent(doc, ref, scope));
}

export async function replyTo(ref: EventRef, reply: Reply, scope: "this" | "all"): Promise<void> {
  if (isDevice(ref.calendarId)) return device!.respond(ref, reply, scope);
  await updateStore((doc) => setReply(doc, ref, reply, scope));
}

export async function getTasks(hidden: string[] = []): Promise<AetherTask[]> {
  return (await loadStore()).tasks.filter((x) => !hidden.includes(x.calendarId));
}
export async function saveTaskIn(id: string | null, draft: TaskDraft) {
  const fresh = newId();
  await updateStore((doc) => saveTask(doc, id, draft, fresh));
}
export const removeTaskIn = (id: string) => updateStore((doc) => removeTask(doc, id));

/** Tell the caller whenever any calendar changes, in this app or another. */
export function onAnyChange(fn: () => void): () => void {
  const off = onStoreChange(fn);
  const sub = native?.addListener("onCalendarChange", fn);
  return () => {
    off();
    sub?.remove();
  };
}

/** A phone with no account has no calendar to write to, so offer one. */
export async function ensureDeviceCalendar() {
  if (Platform.OS !== "android" || !(await canUseDevice())) return;
  const cals = await device!.calendars();
  if (!cals.some((c) => c.allowsModifications)) await native!.createLocalCalendar("Aether", "#8B7CF6");
}
