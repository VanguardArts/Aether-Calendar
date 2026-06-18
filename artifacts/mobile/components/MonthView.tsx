import React, { useMemo, useRef } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { useColors } from "@/hooks/useColors";
import type { AetherEvent } from "@/lib/calendar/types";
import {
  addMonths,
  eventsForDay,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  monthMatrix,
  weekdayLabels,
  type WeekStart,
} from "@/lib/dateUtils";

export function MonthView({
  month,
  events,
  weekStartsOn,
  selectedDay,
  onSelectDay,
  onChangeMonth,
}: {
  month: Date;
  events: AetherEvent[];
  weekStartsOn: WeekStart;
  selectedDay: Date | null;
  onSelectDay: (day: Date) => void;
  onChangeMonth: (month: Date) => void;
}) {
  const colors = useColors();
  const weeks = useMemo(
    () => monthMatrix(month, weekStartsOn),
    [month, weekStartsOn],
  );
  const labels = useMemo(() => weekdayLabels(weekStartsOn), [weekStartsOn]);
  const monthKey = format(month, "yyyy-MM");

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -40) onChangeMonth(addMonths(month, 1));
        else if (g.dx > 40) onChangeMonth(addMonths(month, -1));
      },
    }),
  );
  // Keep the responder closure in sync with the current month.
  pan.current = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -40) onChangeMonth(addMonths(month, 1));
          else if (g.dx > 40) onChangeMonth(addMonths(month, -1));
        },
      }),
    [month, onChangeMonth],
  );

  return (
    <View style={styles.root} {...pan.current.panHandlers}>
      <View style={styles.weekHeader}>
        {labels.map((l, i) => (
          <Text
            key={i}
            style={[styles.weekLabel, { color: colors.mutedForeground }]}
          >
            {l}
          </Text>
        ))}
      </View>

      <Animated.View
        key={monthKey}
        entering={FadeIn.duration(220)}
        style={styles.grid}
      >
        {weeks.map((week, wi) => (
          <View key={wi} style={styles.weekRow}>
            {week.map((day) => {
              const dayEvents = eventsForDay(events, day);
              const inMonth = isSameMonth(day, month);
              const today = isToday(day);
              const selected = selectedDay
                ? isSameDay(day, selectedDay)
                : false;
              return (
                <Pressable
                  key={day.toISOString()}
                  style={styles.cell}
                  onPress={() => onSelectDay(day)}
                >
                  <View
                    style={[
                      styles.dayBubble,
                      selected && { backgroundColor: colors.primary },
                      today && !selected && {
                        borderWidth: 1.5,
                        borderColor: colors.accent,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: today ? "Inter_700Bold" : "Inter_500Medium",
                        fontSize: 14,
                        color: selected
                          ? colors.primaryForeground
                          : today
                            ? colors.accent
                            : inMonth
                              ? colors.foreground
                              : colors.mutedForeground,
                        opacity: inMonth ? 1 : 0.45,
                      }}
                    >
                      {format(day, "d")}
                    </Text>
                  </View>
                  <View style={styles.dotRow}>
                    {dayEvents.slice(0, 3).map((e) => (
                      <View
                        key={e.id}
                        style={[styles.dot, { backgroundColor: e.color }]}
                      />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  weekHeader: {
    flexDirection: "row",
    paddingVertical: 8,
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
  },
  grid: { flex: 1 },
  weekRow: { flex: 1, flexDirection: "row" },
  cell: {
    flex: 1,
    alignItems: "center",
    paddingTop: 6,
  },
  dayBubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  dotRow: {
    flexDirection: "row",
    marginTop: 4,
    height: 6,
    gap: 3,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
});
