import React from "react";

import { Row, Toggle } from "@/components/ui";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useT } from "@/lib/i18n";

/** Show or hide each calendar. Hidden ones keep all their events. */
export function CalendarToggles() {
  const t = useT();
  const { calendars } = useCalendar();
  const { hiddenCalendars, update } = useSettings();
  return calendars.map((c, i) => {
    const shown = !hiddenCalendars.includes(c.id);
    const from = c.kind === "private" ? t("privateSub") : (c.source ?? t("onThisPhone"));
    return (
      <Row key={c.id} first={i === 0} dot={c.color} label={c.title} sub={c.allowsModifications ? from : `${from} · ${t("readOnly")}`}>
        <Toggle
          label={t("showCalendar", { name: c.title })}
          value={shown}
          onChange={(v) => void update({ hiddenCalendars: v ? hiddenCalendars.filter((x) => x !== c.id) : [...hiddenCalendars, c.id] })}
        />
      </Row>
    );
  });
}
