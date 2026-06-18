import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import React from "react";
import { FlexWidget, TextWidget } from "react-native-android-widget";

import { WIDGET_THEME as T, hex } from "@/lib/widgets/widgetTheme";
import type { AgendaMode, WidgetEvent } from "@/lib/widgets/widgetTypes";

interface Props {
  events: WidgetEvent[];
  mode: AgendaMode;
  agendaOffset: number;
}

const MODES: AgendaMode[] = ["day", "week", "month"];
const MODE_LABEL: Record<AgendaMode, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
};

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
        width: 30,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 15,
        backgroundColor: T.chip,
        marginLeft: 6,
      }}
    >
      <TextWidget
        text={glyph}
        style={{ fontSize: 16, color: T.text, fontWeight: "700" }}
      />
    </FlexWidget>
  );
}

function computeRange(mode: AgendaMode, offset: number, today: Date) {
  if (mode === "day") {
    const base = startOfDay(addDays(today, offset));
    return {
      start: base,
      end: endOfDay(base),
      title: format(base, "EEEE, MMM d"),
    };
  }
  if (mode === "week") {
    const base = startOfWeek(addWeeks(today, offset), { weekStartsOn: 0 });
    return {
      start: base,
      end: addDays(base, 7),
      title: `${format(base, "MMM d")} – ${format(addDays(base, 6), "MMM d")}`,
    };
  }
  const base = startOfMonth(addMonths(today, offset));
  return { start: base, end: endOfMonth(base), title: format(base, "MMMM yyyy") };
}

export function AgendaWidgetView({ events, mode, agendaOffset }: Props) {
  const today = new Date();
  const { start, end, title } = computeRange(mode, agendaOffset, today);

  const items = events
    .filter((e) => new Date(e.start) < end && new Date(e.end) > start)
    .sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const shown = items.slice(0, 6);
  const extra = items.length - shown.length;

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
            text={title}
            style={{ fontSize: 15, fontWeight: "700", color: T.text }}
            maxLines={1}
            truncate="END"
          />
        </FlexWidget>
        <CtrlButton
          glyph="⌕"
          clickAction="OPEN_URI"
          clickActionData={{ uri: "mobile:///search" }}
        />
        <CtrlButton glyph="‹" clickAction="AGENDA_PREV" />
        <CtrlButton glyph="›" clickAction="AGENDA_NEXT" />
      </FlexWidget>

      <FlexWidget
        style={{
          flexDirection: "row",
          width: "match_parent",
          marginBottom: 10,
        }}
      >
        {MODES.map((m) => {
          const active = m === mode;
          return (
            <FlexWidget
              key={m}
              clickAction={`AGENDA_MODE_${m.toUpperCase()}`}
              style={{
                flex: 1,
                height: 28,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 14,
                marginRight: m === "month" ? 0 : 6,
                backgroundColor: active ? T.primary : T.chip,
              }}
            >
              <TextWidget
                text={MODE_LABEL[m]}
                style={{
                  fontSize: 11,
                  fontWeight: active ? "700" : "500",
                  color: active ? T.primaryText : T.muted,
                }}
              />
            </FlexWidget>
          );
        })}
      </FlexWidget>

      {shown.length === 0 ? (
        <FlexWidget
          style={{
            flex: 1,
            width: "match_parent",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <TextWidget
            text="No events"
            style={{ fontSize: 13, color: T.muted }}
          />
        </FlexWidget>
      ) : (
        <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
          {shown.map((e) => {
            const startDate = new Date(e.start);
            const timeLabel = e.allDay
              ? "All day"
              : format(startDate, "h:mm a");
            const dateLabel =
              mode === "day" ? "" : `${format(startDate, "EEE")} · `;
            return (
              <FlexWidget
                key={e.id}
                clickAction="OPEN_APP"
                style={{
                  flexDirection: "row",
                  width: "match_parent",
                  alignItems: "center",
                  backgroundColor: T.card,
                  borderRadius: 12,
                  paddingVertical: 6,
                  paddingHorizontal: 8,
                  marginBottom: 6,
                }}
              >
                <FlexWidget
                  style={{
                    width: 4,
                    height: 28,
                    borderRadius: 2,
                    marginRight: 8,
                    backgroundColor: hex(e.color),
                  }}
                />
                <FlexWidget style={{ flex: 1, flexDirection: "column" }}>
                  <TextWidget
                    text={e.title || "(untitled)"}
                    style={{ fontSize: 13, fontWeight: "600", color: T.text }}
                    maxLines={1}
                    truncate="END"
                  />
                  <TextWidget
                    text={`${dateLabel}${timeLabel}`}
                    style={{ fontSize: 11, color: T.muted }}
                    maxLines={1}
                    truncate="END"
                  />
                </FlexWidget>
              </FlexWidget>
            );
          })}
          {extra > 0 ? (
            <TextWidget
              text={`+${extra} more`}
              style={{ fontSize: 11, color: T.muted, marginTop: 2 }}
            />
          ) : (
            <TextWidget text="" style={{ fontSize: 1, color: T.muted }} />
          )}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}
