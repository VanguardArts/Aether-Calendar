import AsyncStorage from "@react-native-async-storage/async-storage";
import { addDays, setHours, setMinutes, startOfDay } from "date-fns";
import { Platform } from "react-native";

import type {
  AetherCalendar,
  AetherEvent,
  EventInput,
  RecurrenceRule,
} from "./types";

export interface CalendarBackend {
  isNative: boolean;
  requestPermissions(): Promise<boolean>;
  getCalendars(): Promise<AetherCalendar[]>;
  getEvents(start: Date, end: Date): Promise<AetherEvent[]>;
  createEvent(input: EventInput): Promise<string>;
  updateEvent(id: string, input: EventInput): Promise<void>;
  deleteEvent(id: string): Promise<void>;
}

const EVENTS_KEY = "aether.events.v1";
const CALENDARS_KEY = "aether.calendars.v1";
const SEEDED_KEY = "aether.seeded.v1";
// expo-calendar / CalendarContract has no per-event color field, so the user's
// chosen event color is kept in a local overlay map (eventId -> hex) so it
// survives reloads.
const EVENT_COLORS_KEY = "aether.eventColors.v1";

function uid(): string {
  return Date.now().toString() + Math.random().toString(36).slice(2, 9);
}

const DEFAULT_CALENDARS: AetherCalendar[] = [
  {
    id: "personal",
    title: "Personal",
    color: "#8B7CF6",
    allowsModifications: true,
    isPrimary: true,
  },
  { id: "work", title: "Work", color: "#5BA8F5", allowsModifications: true },
  { id: "health", title: "Health", color: "#5BD68A", allowsModifications: true },
];

function seedEvents(): AetherEvent[] {
  const today = startOfDay(new Date());
  const at = (offset: number, hour: number, min = 0) =>
    setMinutes(setHours(addDays(today, offset), hour), min);

  const mk = (
    start: Date,
    end: Date,
    title: string,
    calendarId: string,
    color: string,
    opts: Partial<AetherEvent> = {},
  ): AetherEvent => ({
    id: uid(),
    calendarId,
    title,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    allDay: false,
    color,
    recurrence: "none",
    ...opts,
  });

  return [
    mk(at(0, 9), at(0, 9, 30), "Morning standup", "work", "#5BA8F5", {
      recurrence: "weekly",
      location: "Video call",
    }),
    mk(at(0, 13), at(0, 14), "Lunch with Sam", "personal", "#8B7CF6", {
      location: "Cafe Lumen",
    }),
    mk(at(0, 18, 30), at(0, 19, 30), "Yoga flow", "health", "#5BD68A", {
      recurrence: "weekly",
    }),
    mk(at(1, 11), at(1, 12, 30), "Design review", "work", "#5BA8F5", {
      notes: "Bring widget mockups",
    }),
    mk(at(2, 0), at(2, 23, 59), "Aria's birthday", "personal", "#F4628A", {
      allDay: true,
      recurrence: "yearly",
    }),
    mk(at(3, 15), at(3, 16), "Dentist", "health", "#5BD68A", {
      location: "Bright Smile Clinic",
    }),
    mk(at(-1, 20), at(-1, 22), "Movie night", "personal", "#C77DFF"),
    mk(at(5, 10), at(5, 11, 30), "Project kickoff", "work", "#F5A65B"),
    mk(at(4, 0), at(4, 23, 59), "Team offsite", "work", "#5BA8F5", {
      allDay: true,
    }),
  ];
}

class LocalBackend implements CalendarBackend {
  isNative = false;

  async requestPermissions(): Promise<boolean> {
    return true;
  }

  private async ensureSeeded(): Promise<void> {
    const seeded = await AsyncStorage.getItem(SEEDED_KEY);
    if (seeded) return;
    await AsyncStorage.setItem(
      CALENDARS_KEY,
      JSON.stringify(DEFAULT_CALENDARS),
    );
    await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(seedEvents()));
    await AsyncStorage.setItem(SEEDED_KEY, "1");
  }

  async getCalendars(): Promise<AetherCalendar[]> {
    await this.ensureSeeded();
    const raw = await AsyncStorage.getItem(CALENDARS_KEY);
    return raw ? (JSON.parse(raw) as AetherCalendar[]) : DEFAULT_CALENDARS;
  }

  private async readEvents(): Promise<AetherEvent[]> {
    await this.ensureSeeded();
    const raw = await AsyncStorage.getItem(EVENTS_KEY);
    return raw ? (JSON.parse(raw) as AetherEvent[]) : [];
  }

  private async writeEvents(events: AetherEvent[]): Promise<void> {
    await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  }

  async getEvents(start: Date, end: Date): Promise<AetherEvent[]> {
    const all = await this.readEvents();
    return all.filter((e) => {
      const s = new Date(e.startDate);
      const en = new Date(e.endDate);
      return en >= start && s <= end;
    });
  }

  async createEvent(input: EventInput): Promise<string> {
    const events = await this.readEvents();
    const event: AetherEvent = {
      id: uid(),
      calendarId: input.calendarId,
      title: input.title,
      notes: input.notes,
      location: input.location,
      startDate: input.startDate.toISOString(),
      endDate: input.endDate.toISOString(),
      allDay: input.allDay,
      color: input.color,
      recurrence: input.recurrence,
    };
    await this.writeEvents([...events, event]);
    return event.id;
  }

  async updateEvent(id: string, input: EventInput): Promise<void> {
    const events = await this.readEvents();
    const next = events.map((e) =>
      e.id === id
        ? {
            ...e,
            calendarId: input.calendarId,
            title: input.title,
            notes: input.notes,
            location: input.location,
            startDate: input.startDate.toISOString(),
            endDate: input.endDate.toISOString(),
            allDay: input.allDay,
            color: input.color,
            recurrence: input.recurrence,
          }
        : e,
    );
    await this.writeEvents(next);
  }

  async deleteEvent(id: string): Promise<void> {
    const events = await this.readEvents();
    await this.writeEvents(events.filter((e) => e.id !== id));
  }
}

type CalendarModule = typeof import("expo-calendar");

function recurrenceToFrequency(
  Calendar: CalendarModule,
  rule: RecurrenceRule,
): { frequency: CalendarModule["Frequency"][keyof CalendarModule["Frequency"]] } | undefined {
  switch (rule) {
    case "daily":
      return { frequency: Calendar.Frequency.DAILY };
    case "weekly":
      return { frequency: Calendar.Frequency.WEEKLY };
    case "monthly":
      return { frequency: Calendar.Frequency.MONTHLY };
    case "yearly":
      return { frequency: Calendar.Frequency.YEARLY };
    default:
      return undefined;
  }
}

function frequencyToRecurrence(freq: unknown): RecurrenceRule {
  switch (freq) {
    case "daily":
      return "daily";
    case "weekly":
      return "weekly";
    case "monthly":
      return "monthly";
    case "yearly":
      return "yearly";
    default:
      return "none";
  }
}

class NativeBackend implements CalendarBackend {
  isNative = true;
  private calColor: Record<string, string> = {};
  private eventColors: Record<string, string> = {};
  private colorsLoaded = false;

  private async loadColors(): Promise<void> {
    if (this.colorsLoaded) return;
    try {
      const raw = await AsyncStorage.getItem(EVENT_COLORS_KEY);
      this.eventColors = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      this.eventColors = {};
    }
    this.colorsLoaded = true;
  }

  private async setEventColor(id: string, color: string): Promise<void> {
    await this.loadColors();
    this.eventColors[id] = color;
    try {
      await AsyncStorage.setItem(
        EVENT_COLORS_KEY,
        JSON.stringify(this.eventColors),
      );
    } catch {
      // best-effort
    }
  }

  async requestPermissions(): Promise<boolean> {
    const Calendar = await import("expo-calendar");
    const { status } = await Calendar.requestCalendarPermissionsAsync();
    return status === "granted";
  }

  async getCalendars(): Promise<AetherCalendar[]> {
    const Calendar = await import("expo-calendar");
    const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    this.calColor = {};
    return cals.map((c) => {
      const color = c.color ?? "#8B7CF6";
      this.calColor[c.id] = color;
      return {
        id: c.id,
        title: c.title,
        color,
        allowsModifications: c.allowsModifications,
        isPrimary: c.isPrimary,
        source: c.source?.name,
      };
    });
  }

  async getEvents(start: Date, end: Date): Promise<AetherEvent[]> {
    const Calendar = await import("expo-calendar");
    const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    cals.forEach((c) => {
      this.calColor[c.id] = c.color ?? "#8B7CF6";
    });
    const ids = cals.map((c) => c.id);
    if (ids.length === 0) return [];
    await this.loadColors();
    const events = await Calendar.getEventsAsync(ids, start, end);
    return events.map((e) => ({
      id: e.id,
      calendarId: e.calendarId,
      title: e.title || "(No title)",
      notes: e.notes ?? undefined,
      location: e.location ?? undefined,
      startDate: new Date(e.startDate).toISOString(),
      endDate: new Date(e.endDate).toISOString(),
      allDay: !!e.allDay,
      color:
        this.eventColors[e.id] ?? this.calColor[e.calendarId] ?? "#8B7CF6",
      recurrence: frequencyToRecurrence(
        (e.recurrenceRule as { frequency?: unknown } | undefined)?.frequency,
      ),
    }));
  }

  private async resolveCalendarId(
    Calendar: CalendarModule,
    preferred: string,
  ): Promise<string> {
    const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const pref = cals.find((c) => c.id === preferred && c.allowsModifications);
    if (pref) return pref.id;
    const writable = cals.find((c) => c.allowsModifications);
    if (writable) return writable.id;

    if (Platform.OS === "ios") {
      const def = await Calendar.getDefaultCalendarAsync();
      return Calendar.createCalendarAsync({
        title: "Aether",
        color: "#8B7CF6",
        entityType: Calendar.EntityTypes.EVENT,
        sourceId: def.source.id,
        name: "Aether",
        accessLevel: Calendar.CalendarAccessLevel.OWNER,
        ownerAccount: "personal",
      });
    }

    return Calendar.createCalendarAsync({
      title: "Aether",
      color: "#8B7CF6",
      entityType: Calendar.EntityTypes.EVENT,
      name: "Aether",
      accessLevel: Calendar.CalendarAccessLevel.OWNER,
      ownerAccount: "Aether",
      source: { isLocalAccount: true, name: "Aether", type: "LOCAL" },
    });
  }

  async createEvent(input: EventInput): Promise<string> {
    const Calendar = await import("expo-calendar");
    const calId = await this.resolveCalendarId(Calendar, input.calendarId);
    const rule = recurrenceToFrequency(Calendar, input.recurrence);
    const id = await Calendar.createEventAsync(calId, {
      title: input.title,
      startDate: input.startDate,
      endDate: input.endDate,
      allDay: input.allDay,
      notes: input.notes,
      location: input.location,
      ...(rule ? { recurrenceRule: rule } : {}),
    });
    await this.setEventColor(id, input.color);
    return id;
  }

  async updateEvent(id: string, input: EventInput): Promise<void> {
    const Calendar = await import("expo-calendar");
    const rule = recurrenceToFrequency(Calendar, input.recurrence);
    await Calendar.updateEventAsync(id, {
      title: input.title,
      calendarId: input.calendarId,
      startDate: input.startDate,
      endDate: input.endDate,
      allDay: input.allDay,
      notes: input.notes,
      location: input.location,
      // Always send recurrenceRule (null clears it) so a recurring event can be
      // changed back to "Once"; omitting it leaves the old rule in place.
      recurrenceRule: rule ? rule : null,
    });
    await this.setEventColor(id, input.color);
  }

  async deleteEvent(id: string): Promise<void> {
    const Calendar = await import("expo-calendar");
    await Calendar.deleteEventAsync(id);
    await this.loadColors();
    if (this.eventColors[id]) {
      delete this.eventColors[id];
      try {
        await AsyncStorage.setItem(
          EVENT_COLORS_KEY,
          JSON.stringify(this.eventColors),
        );
      } catch {
        // best-effort
      }
    }
  }
}

let backend: CalendarBackend | null = null;

export function createBackend(): CalendarBackend {
  if (backend) return backend;
  backend = Platform.OS === "web" ? new LocalBackend() : new NativeBackend();
  return backend;
}
