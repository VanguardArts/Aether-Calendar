import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useRef, useState } from "react";
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import type { AetherEvent } from "@/lib/calendar/types";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  eventsForDay,
  format,
  formatTime,
  startOfMonth,
  weekDays,
} from "@/lib/dateUtils";
import { SegmentedControl } from "@/components/common";

type Mode = "day" | "week" | "month";

export function TaskWidget() {
  const colors = useColors();
  const router = useRouter();
  const { events } = useCalendar();
  const { weekStartsOn, timeFormat } = useSettings();
  const [mode, setMode] = useState<Mode>("day");
  const [anchor, setAnchor] = useState(new Date());

  const shift = (dir: 1 | -1) => {
    if (mode === "day") setAnchor((a) => addDays(a, dir));
    else if (mode === "week") setAnchor((a) => addWeeks(a, dir));
    else setAnchor((a) => addMonths(a, dir));
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: () => false,
    }),
  );
  pan.current = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -40) shift(1);
          else if (g.dx > 40) shift(-1);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode],
  );

  const label = useMemo(() => {
    if (mode === "day") return format(anchor, "EEEE, MMM d");
    if (mode === "week") {
      const days = weekDays(anchor, weekStartsOn);
      return `${format(days[0], "MMM d")} – ${format(days[6], "MMM d")}`;
    }
    return format(anchor, "MMMM yyyy");
  }, [mode, anchor, weekStartsOn]);

  const groups = useMemo(() => {
    let days: Date[] = [];
    if (mode === "day") days = [anchor];
    else if (mode === "week") days = weekDays(anchor, weekStartsOn);
    else {
      const start = startOfMonth(anchor);
      const end = endOfMonth(anchor);
      const out: Date[] = [];
      for (let d = start; d <= end; d = addDays(d, 1)) out.push(new Date(d));
      days = out;
    }
    return days
      .map((d) => ({ day: d, items: eventsForDay(events, d) }))
      .filter((g) => g.items.length > 0);
  }, [mode, anchor, weekStartsOn, events]);

  const totalCount = groups.reduce((n, g) => n + g.items.length, 0);

  const openEvent = (e: AetherEvent) => {
    router.push({ pathname: "/event", params: { id: e.id } });
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <View style={styles.header}>
        <Pressable
          hitSlop={8}
          onPress={() => router.navigate("/search")}
          style={styles.iconBtn}
        >
          <Feather name="search" size={15} color={colors.mutedForeground} />
        </Pressable>
        <Text
          numberOfLines={1}
          style={[styles.title, { color: colors.foreground }]}
        >
          {label}
        </Text>
        <View style={styles.navGroup}>
          <Pressable hitSlop={8} onPress={() => shift(-1)} style={styles.iconBtn}>
            <Feather
              name="chevron-left"
              size={17}
              color={colors.mutedForeground}
            />
          </Pressable>
          <Pressable hitSlop={8} onPress={() => shift(1)} style={styles.iconBtn}>
            <Feather
              name="chevron-right"
              size={17}
              color={colors.mutedForeground}
            />
          </Pressable>
        </View>
      </View>

      <View style={{ marginBottom: 12 }}>
        <SegmentedControl<Mode>
          small
          value={mode}
          onChange={setMode}
          options={[
            { label: "Day", value: "day" },
            { label: "Week", value: "week" },
            { label: "Month", value: "month" },
          ]}
        />
      </View>

      <View {...pan.current.panHandlers}>
        {totalCount === 0 ? (
          <View style={styles.emptyRow}>
            <Feather name="check-circle" size={18} color={colors.accent} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              Nothing scheduled
            </Text>
          </View>
        ) : (
          <ScrollView
            style={{ maxHeight: 230 }}
            showsVerticalScrollIndicator={false}
          >
            {groups.map((g) => (
              <View key={g.day.toISOString()} style={{ marginBottom: 10 }}>
                {mode !== "day" ? (
                  <Text
                    style={[styles.groupLabel, { color: colors.mutedForeground }]}
                  >
                    {format(g.day, "EEE, MMM d")}
                  </Text>
                ) : null}
                {g.items.map((e) => (
                  <Pressable
                    key={e.id}
                    onPress={() => openEvent(e)}
                    style={({ pressed }) => [
                      styles.eventRow,
                      {
                        backgroundColor: colors.secondary,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[styles.rail, { backgroundColor: e.color }]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[styles.eventTitle, { color: colors.foreground }]}
                      >
                        {e.title}
                      </Text>
                      <Text
                        style={[
                          styles.eventTime,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        {e.allDay
                          ? "All day"
                          : formatTime(e.startDate, timeFormat)}
                        {e.location ? ` · ${e.location}` : ""}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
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
    gap: 8,
    marginBottom: 12,
  },
  title: {
    flex: 1,
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    textAlign: "center",
  },
  navGroup: { flexDirection: "row", alignItems: "center", gap: 2 },
  iconBtn: { padding: 4 },
  groupLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  eventRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    padding: 10,
    marginBottom: 6,
  },
  rail: {
    width: 4,
    alignSelf: "stretch",
    borderRadius: 2,
    marginRight: 10,
  },
  eventTitle: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  eventTime: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    marginTop: 2,
  },
  emptyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 24,
  },
  emptyText: { fontFamily: "Inter_500Medium", fontSize: 13 },
});
