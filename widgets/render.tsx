import { addMonths, endOfMonth, startOfMonth } from "date-fns";
import React from "react";

import { createBackend } from "@/lib/calendar/backend";
import { readWidgetState } from "@/lib/widgets/widgetStore";
import type { WidgetEvent } from "@/lib/widgets/widgetTypes";

import { AgendaWidgetView } from "./AgendaWidgetView";
import { MonthWidgetView } from "./MonthWidgetView";

/**
 * Load the events the widgets need straight from the same source the app uses
 * (CalendarContract via expo-calendar on device). There is no separate event
 * cache: the widget and the app read the same underlying calendar data.
 */
async function loadEvents(): Promise<WidgetEvent[]> {
  try {
    const backend = createBackend();
    const start = addMonths(startOfMonth(new Date()), -1);
    const end = addMonths(endOfMonth(new Date()), 2);
    const evts = await backend.getEvents(start, end);
    return evts.map((e) => ({
      id: e.id,
      title: e.title,
      start: e.startDate,
      end: e.endDate,
      allDay: e.allDay,
      color: e.color,
    }));
  } catch {
    return [];
  }
}

/**
 * Build the JSX for a widget by name. Events come live from the calendar; only
 * the lightweight widget UI state (which month / agenda range is shown) is
 * persisted, since that is presentation state rather than calendar data.
 */
export async function renderWidget(name: string): Promise<React.JSX.Element> {
  const [events, state] = await Promise.all([loadEvents(), readWidgetState()]);

  if (name === "Agenda") {
    return (
      <AgendaWidgetView
        events={events}
        mode={state.agendaMode}
        agendaOffset={state.agendaOffset}
      />
    );
  }

  return <MonthWidgetView events={events} monthOffset={state.monthOffset} />;
}
