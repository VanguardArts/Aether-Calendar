/**
 * Shared types and storage key for the Android home-screen widgets.
 *
 * Only the widgets' presentation state is persisted (which month / agenda range
 * is shown). Event data is read live from the calendar, not cached here.
 */

export const WIDGET_STATE_KEY = "aether.widget.state.v1";

export type AgendaMode = "day" | "week" | "month";

export interface WidgetEvent {
  id: string;
  title: string;
  start: string; // ISO string
  end: string; // ISO string
  allDay: boolean;
  color: string;
}

export interface WidgetState {
  monthOffset: number;
  agendaMode: AgendaMode;
  agendaOffset: number;
}

export const DEFAULT_WIDGET_STATE: WidgetState = {
  monthOffset: 0,
  agendaMode: "day",
  agendaOffset: 0,
};
