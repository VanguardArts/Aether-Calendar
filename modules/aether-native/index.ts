import { requireOptionalNativeModule } from "expo";

export interface NativeCalendar {
  id: string;
  title: string;
  color: string;
  writable: boolean;
  account: string | null;
  local: boolean;
  primary: boolean;
}
export interface NativeInstance {
  id: string;
  begin: number;
  end: number;
  title: string | null;
  notes: string | null;
  location: string | null;
  allDay: boolean;
  calendarId: string;
  rrule: string | null;
  repeats: boolean;
  timeZone: string | null;
  originalId?: string | null;
  originalTime?: number | null;
  color?: string | null;
  writable: boolean;
  reminders: number[];
}
export interface NativeGuest {
  email: string | null;
  name: string | null;
  status: "accepted" | "declined" | "tentative" | "pending";
  organizer: boolean;
}
export interface NativeSeries {
  start: number;
  end: number;
  allDay: boolean;
  timeZone: string | null;
  rrule: string | null;
  calendarId: string;
  reminders: number[];
  guests: NativeGuest[];
}
export interface NativeEventInput {
  title: string;
  notes?: string;
  location?: string;
  allDay: boolean;
  start: number;
  end: number;
  timeZone: string;
  rrule?: string;
  /** Leave out to keep what is there. */
  reminders?: number[];
  guests?: { email: string; name?: string }[];
}
export interface AetherNative {
  getCalendarPermission(): Promise<{ granted: boolean; status: string; canAskAgain: boolean }>;
  requestCalendarPermission(): Promise<{ granted: boolean; status: string; canAskAgain: boolean }>;
  notificationsAllowed(): Promise<boolean>;
  requestNotifications(): Promise<unknown>;
  getCalendars(): Promise<NativeCalendar[]>;
  getInstances(from: number, to: number, text: string | null): Promise<NativeInstance[]>;
  getSeries(id: string): Promise<NativeSeries | null>;
  insertEvent(calendarId: string, e: NativeEventInput): Promise<string>;
  setReminders(items: string, channel: string, hidden: string): Promise<void>;
  getTimeZones(): Promise<string[]>;
  addListener(name: "onCalendarChange", fn: () => void): { remove(): void };
  // Android
  updateEvent(id: string, e: NativeEventInput): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  setRule(id: string, rrule: string): Promise<void>;
  saveException(id: string, instance: number, e: NativeEventInput): Promise<string>;
  cancelInstance(id: string, instance: number): Promise<void>;
  cancelRow(id: string): Promise<void>;
  getExceptions(id: string): Promise<{ id: string; time: number }[]>;
  moveException(id: string, time: number): Promise<void>;
  createLocalCalendar(title: string, color: string): Promise<string>;
  // iOS
  saveSpan(id: string, instance: number | null, following: boolean, calendarId: string, e: NativeEventInput): Promise<void>;
  removeSpan(id: string, instance: number | null, following: boolean): Promise<void>;
  updateWidgets(hideDetails: boolean): Promise<void>;
}

/** Null on web. */
export const native = requireOptionalNativeModule<AetherNative>("AetherNative");
