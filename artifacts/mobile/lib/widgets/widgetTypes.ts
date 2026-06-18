/**
 * Shared types and storage keys for the Android home-screen widgets.
 *
 * The app writes a compact snapshot of upcoming events plus the widgets' UI
 * state to AsyncStorage. The native widget headless task reads from the same
 * keys so the launcher widgets stay in sync with the in-app calendar.
 */

export const WIDGET_EVENTS_KEY = "aether.widget.events.v1";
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
