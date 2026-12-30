import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import {
  addMonths,
  eventsForDay,
  format,
  isSameMonth,
  isToday,
  monthMatrix,
  weekdayLabels,
} from "@/lib/dateUtils";

export function MonthWidget() {
  const colors = useColors();
  const router = useRouter();
  const { events, setFocusDate } = useCalendar();
  const { weekStartsOn } = useSettings();
  const [month, setMonth] = useState(new Date());

  const weeks = useMemo(
    () => monthMatrix(month, weekStartsOn),
    [month, weekStartsOn],
  );
  const labels = useMemo(() => weekdayLabels(weekStartsOn), [weekStartsOn]);

  const jumpTo = (day: Date) => {
    setFocusDate(day);
    router.navigate("/");
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          {format(month, "MMMM yyyy")}
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            hitSlop={8}
            onPress={() => router.navigate("/search")}
            style={styles.iconBtn}
          >
            <Feather name="search" size={15} color={colors.mutedForeground} />
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => setMonth(addMonths(month, -1))}
            style={styles.iconBtn}
          >
            <Feather
              name="chevron-left"
              size={17}
              color={colors.mutedForeground}
            />
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => setMonth(addMonths(month, 1))}
            style={styles.iconBtn}
          >
            <Feather
              name="chevron-right"
              size={17}
              color={colors.mutedForeground}
            />
          </Pressable>
        </View>
      </View>

      <View style={styles.weekRow}>
        {labels.map((l, i) => (
          <Text
            key={i}
            style={[styles.weekLabel, { color: colors.mutedForeground }]}
          >
            {l}
          </Text>
        ))}
      </View>

      {weeks.map((week, wi) => (
        <View key={wi} style={styles.row}>
          {week.map((day) => {
            const inMonth = isSameMonth(day, month);
            const today = isToday(day);
            const dayEvents = eventsForDay(events, day);
            return (
              <Pressable
                key={day.toISOString()}
                style={styles.cell}
                onPress={() => jumpTo(day)}
              >
                <View
                  style={[
                    styles.bubble,
                    today && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontFamily: today ? "Inter_700Bold" : "Inter_500Medium",
                      color: today
                        ? colors.primaryForeground
                        : inMonth
                          ? colors.foreground
                          : colors.mutedForeground,
                      opacity: inMonth ? 1 : 0.4,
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
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  iconBtn: {
    padding: 4,
  },
  weekRow: { flexDirection: "row", marginBottom: 2 },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    textTransform: "uppercase",
  },
  row: { flexDirection: "row" },
  cell: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 2,
  },
  bubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dotRow: {
    flexDirection: "row",
    height: 5,
    gap: 2,
    marginTop: 1,
  },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
