import { createBackup, openBackup } from "../core/crypto";
import { exportIcs, parseIcs, type ParsedEvent, type ParsedTask } from "../core/ics";
import { mergeBackup, newEvent, parseDoc, PRIVATE_CALENDAR, type StoreDoc } from "../core/store";
import type { EventDraft } from "../core/types";
import { loadStore, newId, randomBytes, updateStore } from "./privateStore";

export type Parsed = { events: ParsedEvent[]; tasks: ParsedTask[]; skipped: number };
/** Called-off events are not worth importing. */
export function readIcs(text: string): Parsed {
  const p = parseIcs(text);
  const events = p.events.filter((e) => !e.cancelled);
  return { ...p, events, skipped: p.skipped + p.events.length - events.length };
}

/** Adds what is not already in the calendar. Returns how many were added. */
export async function importIcs(p: Parsed, calendarId: string): Promise<{ added: number; skipped: number }> {
  let added = 0;
  await updateStore((doc) => {
    const cal = doc.calendars.find((c) => c.id === calendarId);
    if (!cal || cal.readOnly) throw new Error("Calendar not found");
    const have = new Set([...doc.events, ...doc.tasks].filter((x) => x.calendarId === calendarId).map((x) => x.uid));
    const fresh = <T extends { uid: string }>(list: T[], ok: boolean) =>
      ok ? list.filter((x) => !have.has(x.uid)).map((x) => ({ ...x, id: newId(), calendarId, dirty: true })) : [];
    const events = fresh(p.events, cal.events), tasks = fresh(p.tasks, cal.tasks);
    added = events.length + tasks.length;
    return { ...doc, events: [...doc.events, ...events], tasks: [...doc.tasks, ...tasks] };
  });
  return { added, skipped: p.skipped + p.events.length + p.tasks.length - added };
}

export async function privateIcs(): Promise<string> {
  const doc = await loadStore();
  const own = (x: { calendarId: string }) => x.calendarId === PRIVATE_CALENDAR;
  return exportIcs(doc.events.filter(own), doc.tasks.filter(own));
}

/** One event as .ics; a stored series keeps its changed and deleted dates. */
export async function eventIcs(id: string | undefined, draft: EventDraft): Promise<string> {
  const stored = id ? (await loadStore()).events.find((e) => e.id === id) : undefined;
  return exportIcs([stored ?? newEvent(draft, newId())]);
}

const ownOnly = (d: StoreDoc): StoreDoc => {
  const own = new Set(d.calendars.filter((c) => !c.accountId).map((c) => c.id));
  const keep = (x: { calendarId: string }) => own.has(x.calendarId);
  return { ...d, calendars: d.calendars.filter((c) => own.has(c.id)), events: d.events.filter(keep), tasks: d.tasks.filter(keep), tombstones: [], accounts: [] };
};
/** What a backup holds: everything that is only on this phone. */
export async function backupText(): Promise<{ text: string; empty: boolean }> {
  const own = ownOnly(await loadStore());
  return { text: JSON.stringify(own), empty: !own.events.length && !own.tasks.length };
}
export const makeBackup = async (passphrase: string) => createBackup((await backupText()).text, passphrase, randomBytes);
export async function restoreBackup(file: string, passphrase: string) {
  const backup = parseDoc(await openBackup(file, passphrase));
  await updateStore((doc) => mergeBackup(doc, backup));
}
