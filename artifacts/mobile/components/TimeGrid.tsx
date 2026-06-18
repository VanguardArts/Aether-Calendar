import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import type { AetherEvent } from "@/lib/calendar/types";
import {
  addDays,
  eventsForDay,
  format,
  hourLabel,
  isToday,
  parseISO,
  setHours,
  startOfDay,
  type TimeFormat,
} from "@/lib/dateUtils";
import { withAlpha } from "@/lib/eventColors";

const HOUR_HEIGHT = 56;
const GUTTER = 52;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function NowLine({ color }: { color: string }) {
  const now = new Date();
  const top = (now.getHours() + now.getMinutes() / 60) * HOUR_HEIGHT;
  return (
    <View style={[styles.nowLine, { top }]} pointerEvents="none">
      <View style={[styles.nowDot, { backgroundColor: color }]} />
      <View style={[styles.nowBar, { backgroundColor: color }]} />
    </View>
  );
}

export function TimeGrid({
  days,
  events,
  timeFormat,
  onPressEvent,
  onCreateAt,
  onSwipe,
}: {
  days: Date[];
  events: AetherEvent[];
  timeFormat: TimeFormat;
  onPressEvent: (id: string) => void;
  onCreateAt: (date: Date) => void;
  onSwipe: (direction: 1 | -1) => void;
}) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const colWidth = days.length > 0 ? (width - GUTTER) / days.length : 0;

  useEffect(() => {
    const now = new Date();
    const y = Math.max(0, (now.getHours() - 1) * HOUR_HEIGHT);
    const t = setTimeout(
      () => scrollRef.current?.scrollTo({ y, animated: false }),
      60,
    );
    return () => clearTimeout(t);
  }, []);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 28 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -44) onSwipe(1);
          else if (g.dx > 44) onSwipe(-1);
        },
      }),
    [onSwipe],
  );

  const perDay = useMemo(
    () =>
      days.map((d) => {
        const all = eventsForDay(events, d);
        return {
          allDay: all.filter((e) => e.allDay),
          timed: all.filter((e) => !e.allDay),
        };
      }),
    [days, events],
  );

  const hasAllDay = perDay.some((p) => p.allDay.length > 0);

  return (
    <View
      style={styles.root}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <View style={[styles.dayHeader, { borderColor: colors.border }]}>
        <View style={{ width: GUTTER }} />
        {days.map((d) => {
          const today = isToday(d);
          return (
            <View key={d.toISOString()} style={styles.dayHeaderCell}>
              {days.length > 1 ? (
                <Text
                  style={[styles.dayHeaderDow, { color: colors.mutedForeground }]}
                >
                  {format(d, "EEE")}
                </Text>
              ) : null}
              <View
                style={[
                  styles.dayHeaderNum,
                  today && { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: days.length > 1 ? 14 : 15,
                    color: today ? colors.primaryForeground : colors.foreground,
                  }}
                >
                  {days.length > 1 ? format(d, "d") : format(d, "EEEE, MMM d")}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {hasAllDay ? (
        <View style={[styles.allDayStrip, { borderColor: colors.border }]}>
          <Text style={[styles.allDayLabel, { color: colors.mutedForeground }]}>
            all-day
          </Text>
          <View style={{ flex: 1, flexDirection: "row" }}>
            {perDay.map((p, i) => (
              <View key={i} style={{ flex: 1, gap: 3 }}>
                {p.allDay.map((e) => (
                  <Pressable
                    key={e.id}
                    onPress={() => onPressEvent(e.id)}
                    style={[
                      styles.allDayPill,
                      { backgroundColor: withAlpha(e.color, "33") },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: colors.foreground,
                        fontSize: 11,
                        fontFamily: "Inter_500Medium",
                      }}
                    >
                      {e.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false}>
        <View
          style={{ flexDirection: "row", height: HOUR_HEIGHT * 24 }}
          {...pan.panHandlers}
        >
          <View style={{ width: GUTTER }}>
            {HOURS.map((h) => (
              <View key={h} style={{ height: HOUR_HEIGHT }}>
                <Text style={[styles.hourLabel, { color: colors.mutedForeground }]}>
                  {h === 0 ? "" : hourLabel(h, timeFormat)}
                </Text>
              </View>
            ))}
          </View>

          {days.map((d, di) => (
            <View
              key={d.toISOString()}
              style={{
                width: colWidth,
                borderLeftWidth: 1,
                borderColor: colors.border,
              }}
            >
              {HOURS.map((h) => (
                <Pressable
                  key={h}
                  onPress={() => onCreateAt(setHours(d, h))}
                  style={[
                    styles.hourCell,
                    { height: HOUR_HEIGHT, borderColor: colors.border },
                  ]}
                />
              ))}

              {perDay[di].timed.map((ev) => {
                const s = parseISO(ev.startDate);
                const en = parseISO(ev.endDate);
                // Clip the event to this day column so cross-midnight events
                // render at the correct position in each day they span.
                const dayStart = startOfDay(d);
                const dayEnd = addDays(dayStart, 1);
                const segStart = s < dayStart ? dayStart : s;
                const segEnd = en > dayEnd ? dayEnd : en;
                const top =
                  ((segStart.getTime() - dayStart.getTime()) / 3600000) *
                  HOUR_HEIGHT;
                const durH = Math.max(
                  0.5,
                  (segEnd.getTime() - segStart.getTime()) / 3600000,
                );
                const height = Math.max(22, durH * HOUR_HEIGHT - 2);
                return (
                  <Pressable
                    key={ev.id}
                    onPress={() => onPressEvent(ev.id)}
                    style={[
                      styles.eventBlock,
                      {
                        top,
                        height,
                        backgroundColor: withAlpha(ev.color, "2E"),
                        borderLeftColor: ev.color,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: colors.foreground,
                        fontSize: 11,
                        fontFamily: "Inter_600SemiBold",
                      }}
                    >
                      {ev.title}
                    </Text>
                    {height > 34 ? (
                      <Text
                        numberOfLines={1}
                        style={{
                          color: colors.mutedForeground,
                          fontSize: 10,
                          fontFamily: "Inter_400Regular",
                          marginTop: 1,
                        }}
                      >
                        {format(s, timeFormat === "12h" ? "h:mm a" : "HH:mm")}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}

              {isToday(d) ? <NowLine color={colors.destructive} /> : null}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  dayHeader: {
    flexDirection: "row",
    borderBottomWidth: 1,
    paddingBottom: 8,
    paddingTop: 2,
  },
  dayHeaderCell: { flex: 1, alignItems: "center" },
  dayHeaderDow: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  dayHeaderNum: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  allDayStrip: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 6,
    paddingRight: 6,
    borderBottomWidth: 1,
  },
  allDayLabel: {
    width: GUTTER,
    fontFamily: "Inter_400Regular",
    fontSize: 9,
    textAlign: "center",
    paddingTop: 4,
  },
  allDayPill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginHorizontal: 2,
  },
  hourLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    textAlign: "center",
    marginTop: -6,
  },
  hourCell: {
    borderTopWidth: 1,
  },
  eventBlock: {
    position: "absolute",
    left: 3,
    right: 3,
    borderRadius: 7,
    borderLeftWidth: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    overflow: "hidden",
  },
  nowLine: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  nowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: -4,
  },
  nowBar: {
    flex: 1,
    height: 1.5,
  },
});
