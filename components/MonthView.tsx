import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";

import { useColors } from "@/hooks/useColors";
import { useSwipe } from "@/hooks/useSwipe";
import { weekLanes } from "@/lib/core/monthLayout";
import type { AetherEvent } from "@/lib/core/types";
import { compareEvents, endMs, format, isSameDay, isSameMonth, isToday, monthMatrix, startMs, weekdayLabels, type WeekStart } from "@/lib/dateUtils";
import { withAlpha } from "@/lib/eventColors";
import { useT } from "@/lib/i18n";

const NUMBER = 32;
const LINE = 16;

/** The day columns an event touches in this week. */
function columns(e: AetherEvent, week: Date[]): [number, number] {
  const s = startMs(e), end = Math.max(s, endMs(e) - 1);
  const col = (ms: number) => {
    let i = -1;
    while (i < 6 && week[i + 1].getTime() <= ms) i++;
    return i;
  };
  const after = new Date(week[6]);
  after.setDate(after.getDate() + 1);
  if (s >= after.getTime() || end < week[0].getTime()) return [1, 0];
  return [col(s), col(end)];
}

export function MonthView({ month, events, weekStartsOn, selectedDay, onSelectDay, onSwipe }: {
  month: Date;
  events: AetherEvent[];
  weekStartsOn: WeekStart;
  selectedDay: Date;
  onSelectDay: (day: Date) => void;
  onSwipe: (dir: 1 | -1) => void;
}) {
  const colors = useColors();
  const t = useT();
  const [rowHeight, setRowHeight] = useState(0);
  const weeks = useMemo(() => monthMatrix(month, weekStartsOn), [month, weekStartsOn]);
  const lanes = useMemo(() => {
    const sorted = [...events].sort(compareEvents);
    return weeks.map((w) => weekLanes(sorted, (e) => columns(e, w)));
  }, [weeks, events]);
  const swipe = useSwipe(onSwipe);
  const room = Math.max(0, Math.floor((rowHeight - NUMBER - 6) / LINE));

  return (
    <GestureDetector gesture={swipe}>
      <View style={{ flex: 1 }}>
        <View style={styles.weekHeader}>
          {weekdayLabels(weekStartsOn, "EEE").map((l) => (
            <Text key={l} numberOfLines={1} style={[styles.weekLabel, { color: colors.mutedForeground }]}>{l}</Text>
          ))}
        </View>
        {weeks.map((week, wi) => {
          // Where not everything fits, a day's last line counts the rest.
          const perDay = week.map((_, di) => lanes[wi].filter((l) => l.from <= di && l.to >= di));
          const fits = perDay.map((here) => (here.every((l) => l.lane < room) ? room : room - 1));
          const visible = (l: (typeof perDay)[0][0]) => fits.slice(l.from, l.to + 1).every((n) => l.lane < n);
          return (
            <View key={week[0].toISOString()} style={[styles.week, { borderColor: colors.border }]} onLayout={wi === 0 ? (e) => setRowHeight(e.nativeEvent.layout.height) : undefined}>
              {week.map((day, di) => {
                const inMonth = isSameMonth(day, month);
                const today = isToday(day);
                const selected = isSameDay(day, selectedDay);
                const more = perDay[di].filter((l) => !visible(l)).length;
                const names = perDay[di].slice(0, 3).map((l) => l.item.title || t("noTitle")).join(", ");
                return (
                  <Pressable
                    key={day.toISOString()}
                    style={styles.cell}
                    onPress={() => onSelectDay(day)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${format(day, "EEEE d MMMM")}, ${perDay[di].length ? `${perDay[di].length} · ${names}` : t("noEvents")}`}
                  >
                    <View style={[styles.bubble, selected && { backgroundColor: colors.primary }, today && !selected && { borderWidth: 1.5, borderColor: colors.accent }]}>
                      <Text style={{
                        fontFamily: today ? "Inter_700Bold" : "Inter_500Medium", fontSize: 13, opacity: inMonth ? 1 : 0.5,
                        color: selected ? colors.primaryForeground : today ? colors.accent : inMonth ? colors.foreground : colors.mutedForeground,
                      }}>
                        {format(day, "d")}
                      </Text>
                    </View>
                    {more > 0 && room > 0 ? <Text style={[styles.more, { top: NUMBER + 2 + fits[di] * LINE, color: colors.mutedForeground }]}>+{more}</Text> : null}
                  </Pressable>
                );
              })}
              <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {lanes[wi].filter(visible).map(({ item, lane, from, to }) => (
                  <View
                    key={item.key}
                    style={[styles.bar, {
                      top: NUMBER + 2 + lane * LINE, left: `${(from / 7) * 100}%`, width: `${((to - from + 1) / 7) * 100}%`,
                      opacity: isSameMonth(week[from], month) || isSameMonth(week[to], month) ? 1 : 0.5,
                    }]}
                  >
                    <View style={[styles.barBody, { backgroundColor: withAlpha(item.color, from === to && !item.allDay ? "2E" : "66"), borderLeftColor: item.color }]}>
                      <Text numberOfLines={1} ellipsizeMode="clip" style={[styles.barText, { color: colors.foreground }, item.reply === "declined" && styles.declined]}>{item.title || t("noTitle")}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  declined: { textDecorationLine: "line-through", opacity: 0.6 },
  weekHeader: { flexDirection: "row", paddingVertical: 6 },
  weekLabel: { flex: 1, textAlign: "center", fontFamily: "Inter_600SemiBold", fontSize: 11 },
  week: { flex: 1, flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, alignItems: "center", overflow: "hidden" },
  bubble: { width: 26, height: 26, borderRadius: 13, marginTop: 3, alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute", height: LINE - 2, paddingHorizontal: 1.5 },
  barBody: { flex: 1, justifyContent: "center", paddingLeft: 3, borderLeftWidth: 2, borderRadius: 4, overflow: "hidden" },
  barText: { fontFamily: "Inter_500Medium", fontSize: 9.5, lineHeight: 12 },
  more: { position: "absolute", fontFamily: "Inter_600SemiBold", fontSize: 10, lineHeight: 13 },
});
