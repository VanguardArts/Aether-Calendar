import React from "react";

import { getEvents } from "@/lib/data/repository";
import { readSettings } from "@/lib/data/settings";
import { applyLanguage, t } from "@/lib/i18n";
import { widgetRange } from "@/lib/widgets/range";
import { readWidgetState } from "@/lib/widgets/state";

import { AgendaWidgetView } from "./AgendaWidgetView";
import { MonthWidgetView } from "./MonthWidgetView";
import { Note } from "./parts";

/** Draws a widget from the same data and settings as the app. */
export async function renderWidget(name: string): Promise<React.JSX.Element> {
  const s = await readSettings();
  applyLanguage(s.language);
  try {
    const state = await readWidgetState();
    const { from, to, month } = widgetRange(name, state, s.weekStartsOn);
    const hidden = s.biometricLock && !s.widgetsWhenLocked;
    const events = hidden ? [] : (await getEvents(from.getTime(), to.getTime(), { hidden: s.hiddenCalendars })).filter((e) => e.reply !== "declined");
    if (name === "Agenda") return <AgendaWidgetView events={events} mode={state.agendaMode} from={from} to={to} timeFormat={s.timeFormat} hidden={hidden} />;
    return <MonthWidgetView events={events} month={month} weekStartsOn={s.weekStartsOn} />;
  } catch (e) {
    console.warn("Widget", e);
    return <Note text={t("loadFailed")} />;
  }
}
