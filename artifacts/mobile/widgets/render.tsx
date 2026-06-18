import React from "react";

import { readWidgetEvents, readWidgetState } from "@/lib/widgets/widgetStore";

import { AgendaWidgetView } from "./AgendaWidgetView";
import { MonthWidgetView } from "./MonthWidgetView";

/**
 * Build the JSX for a widget by name using the latest snapshot the app has
 * written to AsyncStorage. Shared by the headless task handler (initial render
 * + click updates) and by requestWidgetUpdate() calls from the running app.
 */
export async function renderWidget(name: string): Promise<React.JSX.Element> {
  const [events, state] = await Promise.all([
    readWidgetEvents(),
    readWidgetState(),
  ]);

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
