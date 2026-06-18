export type RecurrenceRule = "none" | "daily" | "weekly" | "monthly" | "yearly";

export interface AetherCalendar {
  id: string;
  title: string;
  color: string;
  allowsModifications: boolean;
  isPrimary?: boolean;
  source?: string;
}

export interface AetherEvent {
  id: string;
  calendarId: string;
  title: string;
  notes?: string;
  location?: string;
  startDate: string; // ISO string
  endDate: string; // ISO string
  allDay: boolean;
  color: string;
  recurrence: RecurrenceRule;
}

export interface EventInput {
  title: string;
  notes?: string;
  location?: string;
  startDate: Date;
  endDate: Date;
  allDay: boolean;
  calendarId: string;
  color: string;
  recurrence: RecurrenceRule;
}
