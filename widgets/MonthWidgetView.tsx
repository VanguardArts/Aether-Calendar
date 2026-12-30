import React from "react";
import { FlexWidget, TextWidget } from "react-native-android-widget";

import type { AetherEvent } from "@/lib/core/types";
import { eventsForDay, format, isSameMonth, isToday, monthMatrix, weekdayLabels, type WeekStart } from "@/lib/dateUtils";
import { hex, TRANSPARENT, WIDGET_THEME as T } from "@/lib/widgets/theme";

import { Frame } from "./parts";

export function MonthWidgetView({ events, month, weekStartsOn }: { events: AetherEvent[]; month: Date; weekStartsOn: WeekStart }) {
  return (
    <Frame title={format(month, "LLLL yyyy")} prev="MONTH_PREV" next="MONTH_NEXT">
      <FlexWidget style={{ flexDirection: "row", width: "match_parent", marginBottom: 2 }}>
        {weekdayLabels(weekStartsOn).map((d, i) => (
          <FlexWidget key={i} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <TextWidget text={d} style={{ fontSize: 10, color: T.muted, fontWeight: "600" }} />
          </FlexWidget>
        ))}
      </FlexWidget>
      {monthMatrix(month, weekStartsOn).map((week, wi) => (
        <FlexWidget key={wi} style={{ flexDirection: "row", width: "match_parent", flex: 1 }}>
          {week.map((day) => {
            const today = isToday(day);
            return (
              <FlexWidget
                key={day.toISOString()}
                clickAction="OPEN_URI"
                clickActionData={{ uri: `aethercalendar:///?date=${format(day, "yyyy-MM-dd")}` }}
                accessibilityLabel={format(day, "EEEE d MMMM")}
                style={{ flex: 1, height: "match_parent", flexDirection: "column", alignItems: "center", justifyContent: "center" }}
              >
                <FlexWidget style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: today ? T.primary : TRANSPARENT }}>
                  <TextWidget text={String(day.getDate())} style={{ fontSize: 12, fontWeight: today ? "700" : "500", color: today ? T.primaryText : isSameMonth(day, month) ? T.text : T.muted }} />
                </FlexWidget>
                <FlexWidget style={{ flexDirection: "row", height: 6, marginTop: 2, alignItems: "center", justifyContent: "center" }}>
                  {eventsForDay(events, day).slice(0, 3).map((e, i) => (
                    <FlexWidget key={e.key} style={{ width: 4, height: 4, borderRadius: 2, marginLeft: i ? 2 : 0, backgroundColor: hex(e.color) }} />
                  ))}
                </FlexWidget>
              </FlexWidget>
            );
          })}
        </FlexWidget>
      ))}
    </Frame>
  );
}
