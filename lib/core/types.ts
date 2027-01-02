export interface AetherCalendar {
  /** Prefixed with where it lives: `device:<id>` or `private:<id>`. */
  id: string;
  title: string;
  color: string;
  allowsModifications: boolean;
  isPrimary?: boolean;
  /** Account name (for device calendars) or server (for CalDAV). */
  source?: string;
  kind: "device" | "private" | "caldav";
  supportsEvents?: boolean;
  supportsTasks?: boolean;
}

export type Reply = "accepted" | "declined" | "tentative" | "pending";

export interface Attendee {
  name?: string;
  email: string;
  status?: Reply;
}

/** One occurrence of an event, ready to draw. */
export interface AetherEvent {
  /** Unique per occurrence, unlike `id`, which a whole series shares. */
  key: string;
  id: string;
  calendarId: string;
  title: string;
  notes?: string;
  location?: string;
  /** ISO instants. All-day events run from local midnight to local midnight. */
  startDate: string;
  endDate: string; // exclusive
  allDay: boolean;
  color: string;
  customColor?: string;
  /** RRULE of the series, without the "RRULE:" prefix. */
  rrule: string | null;
  recurring: boolean;
  timeZone: string | null;
  /** The start this occurrence was originally generated for, in ms. */
  instance: number;
  reminders: number[];
  attendees: Attendee[];
  /** Your own answer, if someone else invited you. */
  reply?: Reply;
  /** Whether that answer can be changed here. */
  canReply?: boolean;
  /** A web address stored with the event, such as a video call. */
  link?: string;
  readOnly: boolean;
  /** Device calendars keep a changed occurrence in a row of its own. */
  rowId?: string;
}

/** Which part of a repeating series a change applies to. */
export type Scope = "this" | "future" | "all";

export interface EventRef {
  id: string;
  calendarId: string;
  instance: number;
  recurring: boolean;
  startDate?: string;
  rowId?: string;
}

/**
 * What the editor saves. Times are wall-clock strings in `timeZone`
 * ("2027-01-15T09:30:00"), or plain dates for all-day events ("2027-01-15"),
 * where `end` is exclusive.
 */
export interface EventDraft {
  calendarId: string;
  title: string;
  notes?: string;
  location?: string;
  allDay: boolean;
  start: string;
  end: string;
  timeZone: string | null;
  rrule: string | null;
  reminders: number[];
  attendees: Attendee[];
  color?: string | null;
}

export interface AetherTask {
  id: string;
  calendarId: string;
  title: string;
  notes?: string;
  /** "YYYY-MM-DD" or a wall-clock time in the device's zone. */
  due?: string;
  completedAt?: string;
  priority: 0 | 1 | 2 | 3;
  /** Repeats from `due`, which moves on each time the task is done. */
  rrule?: string | null;
  /** Dates of the series that were deleted. */
  exdates?: string[];
}
export type TaskDraft = Omit<AetherTask, "id">;
