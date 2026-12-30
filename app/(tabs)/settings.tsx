import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";

import { SegmentedControl, useBottomInset, useTopInset } from "@/components/common";
import { useCalendar } from "@/context/CalendarContext";
import {
  useSettings,
  type CalendarView,
} from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import type { TimeFormat, WeekStart } from "@/lib/dateUtils";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
        {title}
      </Text>
      <View style={[styles.sectionBody, { backgroundColor: colors.card }]}>
        {children}
      </View>
    </View>
  );
}

function Row({
  label,
  children,
  last,
}: {
  label: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.rowLabel, { color: colors.foreground }]}>{label}</Text>
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const { calendars, isNative } = useCalendar();
  const {
    defaultView,
    weekStartsOn,
    timeFormat,
    biometricLock,
    setDefaultView,
    setWeekStartsOn,
    setTimeFormat,
    setBiometricLock,
  } = useSettings();

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: topInset + 8,
          paddingHorizontal: 18,
          paddingBottom: bottomInset + 100,
        }}
      >
        <Text style={[styles.title, { color: colors.foreground }]}>Settings</Text>

        <Section title="Calendar">
          <View style={styles.stackRow}>
            <Text style={[styles.rowLabel, { color: colors.foreground }]}>
              Default view
            </Text>
            <View style={{ marginTop: 10 }}>
              <SegmentedControl<CalendarView>
                value={defaultView}
                onChange={setDefaultView}
                options={[
                  { label: "Month", value: "month" },
                  { label: "Week", value: "week" },
                  { label: "Day", value: "day" },
                ]}
              />
            </View>
          </View>
          <View
            style={[
              styles.stackRow,
              { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.rowLabel, { color: colors.foreground }]}>
              Week starts on
            </Text>
            <View style={{ marginTop: 10 }}>
              <SegmentedControl<string>
                value={String(weekStartsOn)}
                onChange={(v) => setWeekStartsOn(Number(v) as WeekStart)}
                options={[
                  { label: "Sunday", value: "0" },
                  { label: "Monday", value: "1" },
                ]}
              />
            </View>
          </View>
          <View
            style={[
              styles.stackRow,
              { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.rowLabel, { color: colors.foreground }]}>
              Time format
            </Text>
            <View style={{ marginTop: 10 }}>
              <SegmentedControl<TimeFormat>
                value={timeFormat}
                onChange={setTimeFormat}
                options={[
                  { label: "12-hour", value: "12h" },
                  { label: "24-hour", value: "24h" },
                ]}
              />
            </View>
          </View>
        </Section>

        <Section title="Privacy">
          <Row label="Biometric lock" last>
            <Switch
              value={biometricLock}
              onValueChange={setBiometricLock}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </Row>
          {!isNative ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
              <Text style={[styles.hint, { color: colors.mutedForeground }]}>
                Biometric unlock activates on your device.
              </Text>
            </View>
          ) : null}
        </Section>

        <Section title="Calendars">
          {calendars.length === 0 ? (
            <View style={{ padding: 16 }}>
              <Text style={[styles.hint, { color: colors.mutedForeground }]}>
                No calendars found.
              </Text>
            </View>
          ) : (
            calendars.map((c, i) => (
              <Row key={c.id} label={c.title} last={i === calendars.length - 1}>
                <View style={[styles.calDot, { backgroundColor: c.color }]} />
              </Row>
            ))
          )}
        </Section>

        <View style={styles.about}>
          <View style={[styles.aboutBadge, { backgroundColor: colors.secondary }]}>
            <Feather name="shield" size={18} color={colors.accent} />
          </View>
          <Text style={[styles.aboutTitle, { color: colors.foreground }]}>
            Aether Calendar
          </Text>
          <Text style={[styles.aboutText, { color: colors.mutedForeground }]}>
            Private and open. Your events stay on your device using the native
            calendar — no accounts, no tracking, no Google services.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, marginBottom: 8 },
  section: { marginTop: 22 },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionBody: { borderRadius: 16, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  stackRow: { paddingHorizontal: 16, paddingVertical: 14 },
  rowLabel: { fontFamily: "Inter_500Medium", fontSize: 15 },
  hint: { fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 18 },
  calDot: { width: 16, height: 16, borderRadius: 8 },
  about: { alignItems: "center", marginTop: 36, paddingHorizontal: 24 },
  aboutBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  aboutTitle: { fontFamily: "Inter_700Bold", fontSize: 16 },
  aboutText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 6,
  },
});
