import type { AetherNative, NativeEventInput, NativeInstance } from "@/modules/aether-native";

import { remainingRule, sameRule, truncateRule } from "../core/rrule";
import { alignRule, planSeriesEdit, shiftRule, toInstant, type SeriesTiming } from "../core/series";
import type { AetherCalendar, AetherEvent, Attendee, EventDraft, EventRef, Reply, Scope } from "../core/types";
import { deviceTimeZone, fakeFromWall, isValidTimeZone, utcToWall, wallFromFake } from "../core/tz";

const strip = (id: string) => id.replace(/^device:/, "");
const sameList = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join();
const emails = (a: { email: string | null }[]) => a.map((x) => x.email?.toLowerCase()).sort().join();

/**
 * The phone's own calendars. Android and iOS disagree about repeating events:
 * EventKit applies a change to "this" or "this and following" itself, while on
 * Android the series is split here.
 */
export class DeviceCalendars {
  constructor(private readonly native: AetherNative, private readonly os: "android" | "ios") {}

  private get android() {
    return this.os === "android";
  }

  async calendars(): Promise<AetherCalendar[]> {
    return (await this.native.getCalendars()).map((c) => ({
      id: `device:${c.id}`,
      title: c.title,
      color: c.color,
      allowsModifications: c.writable,
      isPrimary: c.primary,
      source: c.local ? undefined : (c.account ?? undefined),
      kind: "device",
      supportsEvents: true,
    }));
  }

  /** Android keeps all-day events at midnight UTC; the app uses local days. */
  private fromNative(ms: number, allDay: boolean): number {
    return allDay && this.android ? toInstant(wallFromFake(ms).slice(0, 10), null) : ms;
  }

  private toNative(wall: string, tz: string | null): number {
    return !wall.includes("T") && this.android ? fakeFromWall(wall) : toInstant(wall, tz);
  }

  private wall(ms: number, allDay: boolean, tz: string | null): string {
    if (!allDay) return utcToWall(ms, tz ?? deviceTimeZone());
    return (this.android ? wallFromFake(ms) : utcToWall(ms, deviceTimeZone())).slice(0, 10);
  }

  async events(from: number, to: number, colors: Record<string, string>, calColors: Map<string, string>, query?: string): Promise<AetherEvent[]> {
    // A day of slack: all-day events are stored in UTC on Android.
    const rows = await this.native.getInstances(from - 86400000, to + 86400000, query ?? null);
    return rows.map((r) => this.toEvent(r, colors, calColors)).filter((e) => {
      const s = Date.parse(e.startDate), en = Date.parse(e.endDate);
      return en <= s ? s >= from && s < to : s < to && en > from;
    });
  }

  private toEvent(r: NativeInstance, colors: Record<string, string>, calColors: Map<string, string>): AetherEvent {
    const id = r.originalId || r.id;
    const instance = this.fromNative(r.originalTime ?? r.begin, r.allDay);
    const calendarId = `device:${r.calendarId}`;
    const customColor = colors[`${id}@${instance}`] ?? colors[id] ?? r.color ?? undefined;
    return {
      key: `${id}@${instance}`,
      id,
      rowId: r.originalId ? r.id : undefined,
      calendarId,
      title: r.title ?? "",
      notes: r.notes || undefined,
      location: r.location || undefined,
      startDate: new Date(this.fromNative(r.begin, r.allDay)).toISOString(),
      endDate: new Date(this.fromNative(r.end, r.allDay)).toISOString(),
      allDay: r.allDay,
      color: customColor ?? calColors.get(calendarId) ?? "#8B7CF6",
      customColor,
      rrule: r.rrule || null,
      recurring: r.repeats || !!r.originalId,
      timeZone: r.allDay || !r.timeZone || !isValidTimeZone(r.timeZone) ? null : r.timeZone,
      instance,
      reminders: r.reminders,
      attendees: [],
      ...(r.reply ? { reply: r.reply, canReply: !!r.canReply } : {}),
      readOnly: !r.writable,
    };
  }

  /** What a list of events leaves out: the guests, and a series' own rule. */
  async details(e: EventRef): Promise<{ attendees: Attendee[]; organizer?: string; rrule: string | null }> {
    const row = await this.native.getSeries(e.rowId ?? e.id);
    const series = e.rowId ? await this.native.getSeries(e.id) : row;
    return {
      attendees: (row?.guests ?? []).filter((g) => !g.organizer && g.email).map((g) => ({
        email: g.email!, status: g.status, ...(g.name ? { name: g.name } : {}),
      })),
      organizer: row?.guests.find((g) => g.organizer)?.email ?? undefined,
      rrule: series?.rrule || null,
    };
  }

  private input(d: EventDraft, t: Pick<SeriesTiming, "start" | "end" | "rrule">): NativeEventInput {
    const tz = d.allDay ? null : (d.timeZone ?? deviceTimeZone());
    return {
      title: d.title,
      notes: d.notes ?? "",
      location: d.location ?? "",
      allDay: d.allDay,
      start: this.toNative(t.start, tz),
      end: this.toNative(t.end, tz),
      timeZone: tz ?? "UTC",
      ...(t.rrule ? { rrule: t.rrule } : {}),
      reminders: d.reminders,
      ...(this.android ? { guests: d.attendees.map(({ email, name }) => ({ email, name })) } : {}),
    };
  }

  /** Returns the id under which the event can be found afterwards. */
  async save(ref: EventRef | null, draft: EventDraft, scope: Scope): Promise<string> {
    const calendar = strip(draft.calendarId);
    const n = this.native;
    if (!ref) {
      return n.insertEvent(calendar, this.input(draft, { ...draft, rrule: alignRule(draft.rrule, draft.start) }));
    }
    const row = await n.getSeries(ref.rowId ?? ref.id);
    const series = ref.rowId ? await n.getSeries(ref.id) : row;
    if (!row || !series) throw new Error("Event not found");
    const tz = series.allDay ? null : series.timeZone;
    const master: SeriesTiming = {
      start: this.wall(series.start, series.allDay, tz),
      end: this.wall(series.end, series.allDay, tz),
      allDay: series.allDay,
      timeZone: tz,
      rrule: series.rrule || null,
    };
    const original = series.allDay ? utcToWall(ref.instance, deviceTimeZone()).slice(0, 10) : utcToWall(ref.instance, tz ?? deviceTimeZone());
    const nativeInstance = this.toNative(original, tz);
    /** Leave reminders and guests out unless they really changed. */
    const lean = (i: NativeEventInput): NativeEventInput => {
      const out = { ...i };
      if (sameList(row.reminders, draft.reminders)) delete out.reminders;
      if (emails(row.guests.filter((g) => !g.organizer)) === emails(draft.attendees)) delete out.guests;
      return out;
    };
    const single = lean(this.input(draft, { ...draft, rrule: null }));

    if (ref.recurring && scope === "this") {
      if (!this.android) await n.saveSpan(ref.id, nativeInstance, false, series.calendarId, single);
      else if (ref.rowId) await n.updateEvent(ref.rowId, single);
      else await n.saveException(ref.id, nativeInstance, single);
      return ref.id;
    }

    const current = ref.rowId && ref.startDate
      ? this.wall(this.toNativeInstant(Date.parse(ref.startDate), series.allDay), series.allDay, tz)
      : original;
    const later = ref.recurring && scope === "future" && original > master.start;
    if (later && !this.android) {
      await n.saveSpan(ref.id, nativeInstance, true, calendar, lean(this.input(draft, { ...draft, rrule: alignRule(draft.rrule, draft.start) })));
      return ref.id;
    }
    if (later) {
      const rrule = draft.rrule && master.rrule && sameRule(draft.rrule, master.rrule)
        ? shiftRule(remainingRule(master.rrule, master.start, tz, original), original, draft.start)
        : alignRule(draft.rrule, draft.start);
      // Add the new series first: if this stops halfway, nothing is missing.
      const id = await n.insertEvent(calendar, this.input(draft, { ...draft, rrule }));
      await this.endBefore(ref.id, master, original, nativeInstance);
      return id;
    }

    const plan = ref.recurring ? planSeriesEdit(master, current, draft) : { ...draft, rrule: alignRule(draft.rrule, draft.start), shift: (w: string) => w };
    const input = this.input(draft, plan);
    if (!this.android) {
      await n.saveSpan(ref.id, null, ref.recurring, calendar, lean(input));
      return ref.id;
    }
    if (calendar !== series.calendarId) {
      // Android cannot move an event, so copy it and then remove the old one.
      const id = await n.insertEvent(calendar, input);
      await this.removeAll(ref.id);
      return id;
    }
    // Exceptions first: Android redraws the series when it is updated.
    if (ref.recurring && (plan.start !== master.start || draft.timeZone !== tz)) {
      const keep = !!plan.rrule;
      for (const x of await n.getExceptions(ref.id)) {
        if (!keep) await n.deleteEvent(x.id);
        else await n.moveException(x.id, this.toNative(plan.shift(this.wall(x.time, series.allDay, tz)), draft.allDay ? null : draft.timeZone));
      }
    }
    await n.updateEvent(ref.id, lean(input));
    return ref.id;
  }

  private toNativeInstant(ms: number, allDay: boolean): number {
    return allDay && this.android ? fakeFromWall(utcToWall(ms, deviceTimeZone()).slice(0, 10)) : ms;
  }

  private async endBefore(id: string, master: SeriesTiming, original: string, nativeInstance: number) {
    if (master.rrule) await this.native.setRule(id, truncateRule(master.rrule, original, master.timeZone));
    for (const x of await this.native.getExceptions(id)) {
      if (x.time >= nativeInstance) await this.native.deleteEvent(x.id);
    }
  }

  private async removeAll(id: string) {
    for (const x of await this.native.getExceptions(id)) await this.native.deleteEvent(x.id);
    await this.native.deleteEvent(id);
  }

  async respond(ref: EventRef, reply: Reply, scope: "this" | "all"): Promise<void> {
    // An occurrence that was changed before has a row, and an answer, of its own.
    if (!ref.recurring || scope === "all") await this.native.respond(ref.id, null, reply);
    if (ref.rowId) await this.native.respond(ref.rowId, null, reply);
    if (!ref.recurring || scope === "all" || ref.rowId) return;
    const series = await this.native.getSeries(ref.id);
    if (!series) throw new Error("Event not found");
    return this.native.respond(ref.id, this.toNativeInstant(ref.instance, series.allDay), reply);
  }

  async remove(ref: EventRef, scope: Scope): Promise<void> {
    const n = this.native;
    const series = await n.getSeries(ref.id);
    if (!series) throw new Error("Event not found");
    const tz = series.allDay ? null : series.timeZone;
    const start = this.wall(series.start, series.allDay, tz);
    const original = this.wall(this.toNativeInstant(ref.instance, series.allDay), series.allDay, tz);
    const instance = this.toNative(original, tz);
    const part = ref.recurring && scope !== "all";
    const whole = !part || (scope === "future" && original <= start);
    if (!this.android) return n.removeSpan(ref.id, whole ? null : instance, whole ? ref.recurring : scope === "future");
    if (whole) return this.removeAll(ref.id);
    if (scope === "future") {
      return this.endBefore(ref.id, { start, end: start, allDay: series.allDay, timeZone: tz, rrule: series.rrule }, original, instance);
    }
    return ref.rowId ? n.cancelRow(ref.rowId) : n.cancelInstance(ref.id, instance);
  }
}
