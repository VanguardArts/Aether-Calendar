import {
  addDays,
  addMonths,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import React from "react";
import { FlexWidget, TextWidget } from "react-native-android-widget";

import {
  WIDGET_THEME as T,
  TRANSPARENT,
  hex,
} from "@/lib/widgets/widgetTheme";
import type { WidgetEvent } from "@/lib/widgets/widgetTypes";

interface Props {
  events: WidgetEvent[];
  monthOffset: number;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function CtrlButton({
  glyph,
  clickAction,
  clickActionData,
}: {
  glyph: string;
  clickAction: string;
  clickActionData?: Record<string, unknown>;
}) {
  return (
    <FlexWidget
      clickAction={clickAction}
      clickActionData={clickActionData}
      style={{
        width: 34,
        height: 34,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 17,
        backgroundColor: T.chip,
        marginLeft: 6,
      }}
    >
      <TextWidget
        text={glyph}
        style={{ fontSize: 18, color: T.text, fontWeight: "700" }}
      />
    </FlexWidget>
  );
}

export function MonthWidgetView({ events, monthOffset }: Props) {
  const today = new Date();
  const month = startOfMonth(addMonths(today, monthOffset));
  const gridStart = startOfWeek(month, { weekStartsOn: 0 });
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));

  const dotsByDay = new Map<string, string[]>();
  for (const e of events) {
    const key = format(new Date(e.start), "yyyy-MM-dd");
    const arr = dotsByDay.get(key) ?? [];
    if (arr.length < 3) arr.push(e.color);
    dotsByDay.set(key, arr);
  }

  const weeks = Array.from({ length: 6 }, (_, r) => cells.slice(r * 7, r * 7 + 7));

  return (
    <FlexWidget
      style={{
        height: "match_parent",
        width: "match_parent",
        flexDirection: "column",
        backgroundColor: T.bg,
        borderRadius: 24,
        padding: 14,
      }}
    >
      <FlexWidget
        style={{
          flexDirection: "row",
          alignItems: "center",
          width: "match_parent",
          marginBottom: 8,
        }}
      >
        <FlexWidget
          clickAction="OPEN_APP"
          style={{ flex: 1, flexDirection: "column" }}
        >
          <TextWidget
            text={format(month, "MMMM yyyy")}
            style={{ fontSize: 16, fontWeight: "700", color: T.text }}
          />
        </FlexWidget>
        <CtrlButton
          glyph="⌕"
          clickAction="OPEN_URI"
          clickActionData={{ uri: "mobile:///search" }}
        />
        <CtrlButton glyph="‹" clickAction="MONTH_PREV" />
        <CtrlButton glyph="›" clickAction="MONTH_NEXT" />
      </FlexWidget>

      <FlexWidget
        style={{
          flexDirection: "row",
          width: "match_parent",
          marginBottom: 2,
        }}
      >
        {WEEKDAYS.map((d, i) => (
          <FlexWidget
            key={`wd-${i}`}
            style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          >
            <TextWidget
              text={d}
              style={{ fontSize: 10, color: T.muted, fontWeight: "600" }}
            />
          </FlexWidget>
        ))}
      </FlexWidget>

      {weeks.map((week, wi) => (
        <FlexWidget
          key={`w-${wi}`}
          style={{
            flexDirection: "row",
            width: "match_parent",
            flex: 1,
          }}
        >
          {week.map((day, di) => {
            const inMonth = isSameMonth(day, month);
            const isToday = isSameDay(day, today);
            const dots = dotsByDay.get(format(day, "yyyy-MM-dd")) ?? [];
            return (
              <FlexWidget
                key={`d-${wi}-${di}`}
                clickAction="OPEN_URI"
                clickActionData={{
                  uri: `mobile:///?date=${format(day, "yyyy-MM-dd")}`,
                }}
                style={{
                  flex: 1,
                  height: "match_parent",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <FlexWidget
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isToday ? T.primary : TRANSPARENT,
                  }}
                >
                  <TextWidget
                    text={String(day.getDate())}
                    style={{
                      fontSize: 12,
                      fontWeight: isToday ? "700" : "500",
                      color: isToday
                        ? T.primaryText
                        : inMonth
                          ? T.text
                          : T.muted,
                    }}
                  />
                </FlexWidget>
                <FlexWidget
                  style={{
                    flexDirection: "row",
                    height: 6,
                    marginTop: 2,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {dots.map((c, ci) => (
                    <FlexWidget
                      key={`dot-${wi}-${di}-${ci}`}
                      style={{
                        width: 4,
                        height: 4,
                        borderRadius: 2,
                        marginLeft: ci === 0 ? 0 : 2,
                        backgroundColor: hex(c),
                      }}
                    />
                  ))}
                </FlexWidget>
              </FlexWidget>
            );
          })}
        </FlexWidget>
      ))}
    </FlexWidget>
  );
}
