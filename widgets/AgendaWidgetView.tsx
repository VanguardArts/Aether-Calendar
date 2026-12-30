import React from "react";
import { FlexWidget, TextWidget } from "react-native-android-widget";

import type { AetherEvent } from "@/lib/core/types";
import { addDays, compareEvents, endMs, format, formatTime, isSameDay, startMs, type TimeFormat } from "@/lib/dateUtils";
import { t } from "@/lib/i18n";
import type { AgendaMode } from "@/lib/widgets/state";
import { hex, WIDGET_THEME as T } from "@/lib/widgets/theme";

import { Frame, Note } from "./parts";

const MODES: AgendaMode[] = ["day", "week", "month"];
const SHOWN = 6;

export function AgendaWidgetView({ events, mode, from, to, timeFormat, hidden }: {
  events: AetherEvent[];
  mode: AgendaMode;
  from: Date;
  to: Date;
  timeFormat: TimeFormat;
  /** The app lock is on: say so instead of showing titles. */
  hidden: boolean;
}) {
  const title = mode === "day" ? format(from, "EEEE d MMM") : mode === "week" ? `${format(from, "d MMM")} – ${format(addDays(to, -1), "d MMM")}` : format(from, "LLLL yyyy");
  const items = [...events].sort(mode === "day" ? compareEvents : (a, b) => startMs(a) - startMs(b));
  const label = (e: AetherEvent) => {
    const s = new Date(Math.max(startMs(e), from.getTime()));
    const last = new Date(endMs(e) - 1);
    const time = e.allDay ? t("allDay") : `${formatTime(new Date(startMs(e)), timeFormat)} – ${formatTime(new Date(endMs(e)), timeFormat)}`;
    if (mode === "day") return time;
    return e.allDay && !isSameDay(s, last) ? `${format(s, "EEE d")} – ${format(last, "EEE d")}` : `${format(s, "EEE d")} · ${time}`;
  };
  return (
    <Frame title={title} prev="AGENDA_PREV" next="AGENDA_NEXT">
      <FlexWidget style={{ flexDirection: "row", width: "match_parent", marginBottom: 10 }}>
        {MODES.map((m) => (
          <FlexWidget
            key={m}
            clickAction={`AGENDA_MODE_${m.toUpperCase()}`}
            accessibilityLabel={t(m)}
            style={{ flex: 1, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 14, marginRight: m === "month" ? 0 : 6, backgroundColor: m === mode ? T.primary : T.chip }}
          >
            <TextWidget text={t(m)} style={{ fontSize: 11, fontWeight: m === mode ? "700" : "500", color: m === mode ? T.primaryText : T.muted }} />
          </FlexWidget>
        ))}
      </FlexWidget>
      {hidden ? <Note text={t("widgetLocked")} /> : !items.length ? <Note text={t("noEvents")} /> : (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
          {items.slice(0, SHOWN).map((e) => (
            <FlexWidget
              key={e.key}
              clickAction="OPEN_URI"
              clickActionData={{ uri: `aethercalendar:///?date=${format(new Date(Math.max(startMs(e), from.getTime())), "yyyy-MM-dd")}` }}
              style={{ flexDirection: "row", width: "match_parent", alignItems: "center", backgroundColor: T.card, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 8, marginBottom: 6 }}
            >
              <FlexWidget style={{ width: 4, height: 28, borderRadius: 2, marginRight: 8, backgroundColor: hex(e.color) }} />
              <FlexWidget style={{ flex: 1, flexDirection: "column" }}>
                <TextWidget text={e.title || t("noTitle")} maxLines={1} truncate="END" style={{ fontSize: 13, fontWeight: "600", color: T.text }} />
                <TextWidget text={label(e)} maxLines={1} truncate="END" style={{ fontSize: 11, color: T.muted }} />
              </FlexWidget>
            </FlexWidget>
          ))}
          <TextWidget text={items.length > SHOWN ? t("moreEvents", { n: items.length - SHOWN }) : " "} style={{ fontSize: 11, color: T.muted }} />
        </FlexWidget>
      )}
    </Frame>
  );
}
