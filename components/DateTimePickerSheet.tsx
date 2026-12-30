import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import {
  addMonths,
  format,
  isSameDay,
  isSameMonth,
  monthMatrix,
  setHours,
  setMinutes,
  weekdayLabels,
  type TimeFormat,
  type WeekStart,
} from "@/lib/dateUtils";

const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export function DateTimePickerSheet({
  visible,
  value,
  showTime,
  timeFormat,
  weekStartsOn,
  title,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: Date;
  showTime: boolean;
  timeFormat: TimeFormat;
  weekStartsOn: WeekStart;
  title: string;
  onChange: (date: Date) => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [viewMonth, setViewMonth] = useState(value);

  const weeks = useMemo(
    () => monthMatrix(viewMonth, weekStartsOn),
    [viewMonth, weekStartsOn],
  );
  const labels = useMemo(() => weekdayLabels(weekStartsOn), [weekStartsOn]);

  const is12h = timeFormat === "12h";
  const hours24 = value.getHours();
  const displayHours = is12h
    ? Array.from({ length: 12 }, (_, i) => i + 1)
    : Array.from({ length: 24 }, (_, i) => i);
  const isPM = hours24 >= 12;
  const selectedHourDisplay = is12h
    ? hours24 % 12 === 0
      ? 12
      : hours24 % 12
    : hours24;

  const pickDay = (day: Date) => {
    const next = new Date(value);
    next.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
    onChange(next);
  };

  const pickHour = (h: number) => {
    let next24 = h;
    if (is12h) {
      const base = h % 12;
      next24 = isPM ? base + 12 : base;
    }
    onChange(setHours(value, next24));
  };

  const pickMinute = (m: number) => onChange(setMinutes(value, m));

  const setMeridiem = (pm: boolean) => {
    const base = hours24 % 12;
    onChange(setHours(value, pm ? base + 12 : base));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.card,
            paddingBottom: insets.bottom + 16,
          },
        ]}
      >
        <View style={styles.handleWrap}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
        </View>

        <View style={styles.sheetHeader}>
          <Text style={[styles.sheetTitle, { color: colors.foreground }]}>
            {title}
          </Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={[styles.done, { color: colors.primary }]}>Done</Text>
          </Pressable>
        </View>

        <View style={styles.monthNav}>
          <Pressable
            hitSlop={10}
            onPress={() => setViewMonth(addMonths(viewMonth, -1))}
          >
            <Feather name="chevron-left" size={22} color={colors.foreground} />
          </Pressable>
          <Text style={[styles.monthLabel, { color: colors.foreground }]}>
            {format(viewMonth, "MMMM yyyy")}
          </Text>
          <Pressable
            hitSlop={10}
            onPress={() => setViewMonth(addMonths(viewMonth, 1))}
          >
            <Feather name="chevron-right" size={22} color={colors.foreground} />
          </Pressable>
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
              const selected = isSameDay(day, value);
              const inMonth = isSameMonth(day, viewMonth);
              return (
                <Pressable
                  key={day.toISOString()}
                  style={styles.cell}
                  onPress={() => pickDay(day)}
                >
                  <View
                    style={[
                      styles.dayBubble,
                      selected && { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontFamily: selected
                          ? "Inter_600SemiBold"
                          : "Inter_400Regular",
                        color: selected
                          ? colors.primaryForeground
                          : colors.foreground,
                        opacity: inMonth ? 1 : 0.35,
                      }}
                    >
                      {format(day, "d")}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}

        {showTime ? (
          <View style={styles.timeSection}>
            <View style={styles.timeBlock}>
              <Text style={[styles.timeLabel, { color: colors.mutedForeground }]}>
                Hour
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {displayHours.map((h) => {
                  const active = h === selectedHourDisplay;
                  return (
                    <Pressable
                      key={h}
                      onPress={() => pickHour(h)}
                      style={[
                        styles.timePill,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.secondary,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active
                            ? colors.primaryForeground
                            : colors.foreground,
                          fontFamily: "Inter_500Medium",
                          fontSize: 13,
                        }}
                      >
                        {is12h ? h : String(h).padStart(2, "0")}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.timeBlock}>
              <Text style={[styles.timeLabel, { color: colors.mutedForeground }]}>
                Minute
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {MINUTES.map((m) => {
                  const active = m === value.getMinutes();
                  return (
                    <Pressable
                      key={m}
                      onPress={() => pickMinute(m)}
                      style={[
                        styles.timePill,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.secondary,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active
                            ? colors.primaryForeground
                            : colors.foreground,
                          fontFamily: "Inter_500Medium",
                          fontSize: 13,
                        }}
                      >
                        {String(m).padStart(2, "0")}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {is12h ? (
              <View style={styles.meridiemRow}>
                {[
                  { label: "AM", pm: false },
                  { label: "PM", pm: true },
                ].map((opt) => {
                  const active = opt.pm === isPM;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => setMeridiem(opt.pm)}
                      style={[
                        styles.meridiem,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.secondary,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active
                            ? colors.primaryForeground
                            : colors.foreground,
                          fontFamily: "Inter_600SemiBold",
                          fontSize: 13,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  handleWrap: { alignItems: "center", paddingVertical: 8 },
  handle: { width: 40, height: 4, borderRadius: 2 },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  done: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  monthLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  weekRow: { flexDirection: "row", marginBottom: 4 },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    textTransform: "uppercase",
  },
  row: { flexDirection: "row" },
  cell: { flex: 1, alignItems: "center", paddingVertical: 3 },
  dayBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  timeSection: { marginTop: 16 },
  timeBlock: { marginBottom: 14 },
  timeLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  timePill: {
    minWidth: 42,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    marginRight: 8,
    alignItems: "center",
  },
  meridiemRow: { flexDirection: "row", gap: 10 },
  meridiem: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: "center",
  },
});
