import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import type { Lang } from "../core/quickAdd";
import type { TimeFormat, WeekStart } from "../dateUtils";

export type CalendarView = "month" | "week" | "day" | "agenda";

/** Checking for updates: when the app opens, only on request, or never. */
export type UpdateChecks = "auto" | "manual" | "off";

export interface Settings {
  defaultView: CalendarView;
  weekStartsOn: WeekStart;
  timeFormat: TimeFormat;
  language: Lang | "system";
  biometricLock: boolean;
  /** With the lock on, widgets hide event titles unless this is set. */
  widgetsWhenLocked: boolean;
  hiddenCalendars: string[];
  defaultCalendar: string | null;
  /** Minutes before, or null for none. */
  defaultReminder: number | null;
  reminders: boolean;
  /** Also ring for the phone's own calendars, which other apps may do too. */
  deviceReminders: boolean;
  /** The invitation to show the phone's calendars was dismissed. */
  deviceNoticeDismissed: boolean;
  updates: UpdateChecks;
}

export const DEFAULT_SETTINGS: Settings = {
  defaultView: "month",
  weekStartsOn: 1,
  timeFormat: "24h",
  language: "system",
  biometricLock: false,
  widgetsWhenLocked: false,
  hiddenCalendars: [],
  defaultCalendar: null,
  defaultReminder: 10,
  reminders: true,
  deviceReminders: Platform.OS === "android",
  deviceNoticeDismissed: false,
  updates: "manual",
};
const KEY = "aether.settings.v1";

/** Defaults that follow the phone's own region. */
function regional(): Partial<Settings> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const L = require("expo-localization") as typeof import("expo-localization");
    const c = L.getCalendars()[0];
    const first = c?.firstWeekday; // 1 = Sunday
    return {
      ...(typeof c?.uses24hourClock === "boolean" ? { timeFormat: c.uses24hourClock ? "24h" : "12h" } : {}),
      ...(first === 1 || first === 2 || first === 7 ? { weekStartsOn: (first - 1) as WeekStart } : {}),
    };
  } catch {
    return {};
  }
}

export async function readSettings(): Promise<Settings> {
  const base = { ...DEFAULT_SETTINGS, ...regional() };
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...base, ...(JSON.parse(raw) as Partial<Settings>) } : base;
  } catch {
    return base;
  }
}
export const writeSettings = (s: Settings) => AsyncStorage.setItem(KEY, JSON.stringify(s));
