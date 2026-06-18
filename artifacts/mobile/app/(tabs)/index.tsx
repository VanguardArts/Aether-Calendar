import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { MonthView } from "@/components/MonthView";
import { TimeGrid } from "@/components/TimeGrid";
import { IconButton, SegmentedControl, useBottomInset, useTopInset } from "@/components/common";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings, type CalendarView } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import {
  addDays,
  addMonths,
  addWeeks,
  format,
  setHours,
  setMinutes,
  startOfDay,
  weekDays,
} from "@/lib/dateUtils";

export default function CalendarScreen() {
  const colors = useColors();
  const router = useRouter();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const { events, loading, permission, requestPermission, isNative, focusDate, setFocusDate } =
    useCalendar();
  const { defaultView, weekStartsOn, timeFormat } = useSettings();

  const [view, setView] = useState<CalendarView>(defaultView);
  const [cursor, setCursor] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<Date>(startOfDay(new Date()));

  // Deep link from the month home-screen widget: mobile:///?date=YYYY-MM-DD
  const params = useLocalSearchParams<{ date?: string }>();
  useEffect(() => {
    if (!params.date) return;
    const [y, m, d] = params.date.split("-").map(Number);
    if (!y || !m || !d) return;
    const target = new Date(y, m - 1, d);
    if (Number.isNaN(target.getTime())) return;
    setCursor(target);
    setSelectedDay(startOfDay(target));
    setView("day");
  }, [params.date]);

  useFocusEffect(
    useCallback(() => {
      if (focusDate) {
        setCursor(focusDate);
        setSelectedDay(startOfDay(focusDate));
        setView("day");
        setFocusDate(null);
      }
    }, [focusDate, setFocusDate]),
  );

  const title = useMemo(() => {
    if (view === "month") return format(cursor, "MMMM yyyy");
    if (view === "week") {
      const days = weekDays(cursor, weekStartsOn);
      return `${format(days[0], "MMM d")} – ${format(days[6], "MMM d")}`;
    }
    return format(cursor, "EEEE, MMM d");
  }, [view, cursor, weekStartsOn]);

  const goToday = () => {
    const now = new Date();
    setCursor(now);
    setSelectedDay(startOfDay(now));
  };

  const step = (dir: 1 | -1) => {
    if (view === "month") setCursor((c) => addMonths(c, dir));
    else if (view === "week") setCursor((c) => addWeeks(c, dir));
    else setCursor((c) => addDays(c, dir));
  };

  const openNew = (date: Date) => {
    router.push({ pathname: "/event", params: { date: date.toISOString() } });
  };

  const openEvent = (id: string) => {
    router.push({ pathname: "/event", params: { id } });
  };

  const days = useMemo(() => {
    if (view === "week") return weekDays(cursor, weekStartsOn);
    if (view === "day") return [cursor];
    return [];
  }, [view, cursor, weekStartsOn]);

  if (isNative && permission === "denied") {
    return (
      <View
        style={[styles.permission, { backgroundColor: colors.background, paddingTop: topInset + 40 }]}
      >
        <Feather name="calendar" size={40} color={colors.primary} />
        <Text style={[styles.permTitle, { color: colors.foreground }]}>
          Calendar access needed
        </Text>
        <Text style={[styles.permSub, { color: colors.mutedForeground }]}>
          Aether reads and writes events directly on your device. No data ever
          leaves your phone.
        </Text>
        <Pressable
          onPress={requestPermission}
          style={[styles.permBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={{ color: colors.primaryForeground, fontFamily: "Inter_600SemiBold" }}>
            Grant access
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <View style={styles.headerTop}>
          <View>
            <Text style={[styles.kicker, { color: colors.primary }]}>AETHER</Text>
            <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={goToday}
              style={[styles.todayBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>
                Today
              </Text>
            </Pressable>
            <IconButton name="chevron-left" onPress={() => step(-1)} bg={colors.secondary} />
            <IconButton name="chevron-right" onPress={() => step(1)} bg={colors.secondary} />
          </View>
        </View>

        <View style={{ marginTop: 14 }}>
          <SegmentedControl<CalendarView>
            value={view}
            onChange={setView}
            options={[
              { label: "Month", value: "month" },
              { label: "Week", value: "week" },
              { label: "Day", value: "day" },
            ]}
          />
        </View>
      </View>

      <View style={styles.body}>
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : view === "month" ? (
          <MonthView
            month={cursor}
            events={events}
            weekStartsOn={weekStartsOn}
            selectedDay={selectedDay}
            onSelectDay={(day) => {
              setSelectedDay(day);
              setCursor(day);
              setView("day");
            }}
            onChangeMonth={setCursor}
          />
        ) : (
          <TimeGrid
            days={days}
            events={events}
            timeFormat={timeFormat}
            onPressEvent={openEvent}
            onCreateAt={(d) => openNew(setMinutes(setHours(d, d.getHours()), 0))}
            onSwipe={step}
          />
        )}
      </View>

      <Pressable
        onPress={() =>
          openNew(setMinutes(setHours(cursor, new Date().getHours() + 1), 0))
        }
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: colors.primary,
            bottom: bottomInset + (Platform.OS === "ios" ? 96 : 84),
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Feather name="plus" size={26} color={colors.primaryForeground} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  kicker: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 2,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 24 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  todayBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 2,
  },
  body: { flex: 1, paddingHorizontal: 12 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  fab: {
    position: "absolute",
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  permission: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 36,
    gap: 14,
  },
  permTitle: { fontFamily: "Inter_700Bold", fontSize: 20, marginTop: 8 },
  permSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  permBtn: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 8,
  },
});
