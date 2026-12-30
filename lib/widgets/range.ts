import { addDays, addMonths, addWeeks, startOfDay, startOfMonth, startOfWeek, type WeekStart } from "../dateUtils";
import type { WidgetState } from "./state";

/** The dates a widget shows; `to` is exclusive. */
export function widgetRange(name: string, s: WidgetState, weekStartsOn: WeekStart, now = new Date()): { from: Date; to: Date; month: Date } {
  if (name !== "Agenda") {
    const month = addMonths(startOfMonth(now), s.monthOffset);
    const from = startOfWeek(month, { weekStartsOn });
    return { from, to: addDays(from, 42), month };
  }
  const today = startOfDay(now);
  if (s.agendaMode === "month") {
    const month = addMonths(startOfMonth(now), s.agendaOffset);
    return { from: month, to: addMonths(month, 1), month };
  }
  if (s.agendaMode === "week") {
    const from = startOfWeek(addWeeks(today, s.agendaOffset), { weekStartsOn });
    return { from, to: addDays(from, 7), month: from };
  }
  const from = addDays(today, s.agendaOffset);
  return { from, to: addDays(from, 1), month: from };
}
