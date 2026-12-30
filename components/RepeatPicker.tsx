import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Chip, IconButton } from "@/components/common";
import { DateTimePickerSheet } from "@/components/DateTimePickerSheet";
import { Hint, Label } from "@/components/ui";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { formatSimpleRule, parseSimpleRule, WEEKDAYS, type Freq, type SimpleRule } from "@/lib/core/rrule";
import { nthWeekday } from "@/lib/core/series";
import { addDaysToDay, localDay, wallToLocalDate } from "@/lib/core/tz";
import { addDays, format, startOfWeek } from "@/lib/dateUtils";
import { t } from "@/lib/i18n";

const FREQS: { freq: Freq; key: "daily" | "weekly" | "monthly" | "yearly" }[] = [
  { freq: "DAILY", key: "daily" }, { freq: "WEEKLY", key: "weekly" }, { freq: "MONTHLY", key: "monthly" }, { freq: "YEARLY", key: "yearly" },
];

function Stepper({ value, min, onChange, label }: { value: number; min: number; onChange: (n: number) => void; label: string }) {
  const colors = useColors();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ now: value, min }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(a) => onChange(Math.max(min, value + (a.nativeEvent.actionName === "increment" ? 1 : -1)))}
    >
      <IconButton name="minus" label={`${label} −`} size={16} bg={colors.secondary} onPress={() => onChange(Math.max(min, value - 1))} />
      <Text style={[styles.number, { color: colors.foreground }]}>{value}</Text>
      <IconButton name="plus" label={`${label} +`} size={16} bg={colors.secondary} onPress={() => onChange(Math.min(999, value + 1))} />
    </View>
  );
}

export function RepeatPicker({ value, start, timeZone, onChange }: {
  value: string | null;
  /** Wall-clock start of the event, which decides the weekday. */
  start: string;
  timeZone: string | null;
  onChange: (rrule: string | null) => void;
}) {
  const colors = useColors();
  const { weekStartsOn, timeFormat } = useSettings();
  const [picking, setPicking] = useState(false);
  const rule = value ? parseSimpleRule(value, timeZone) : null;
  const custom = !!value && !rule;
  const day = start.slice(0, 10);
  const weekday = WEEKDAYS[wallToLocalDate(day).getDay()];
  const set = (r: SimpleRule) => onChange(formatSimpleRule(r, start, timeZone));
  const base = startOfWeek(new Date(), { weekStartsOn });
  const days = Array.from({ length: 7 }, (_, i) => addDays(base, i));

  return (
    <View>
      <View style={styles.wrap}>
        <Chip label={t("never")} selected={!value} onPress={() => onChange(null)} />
        {FREQS.map((f) => (
          <Chip
            key={f.freq}
            label={t(f.key)}
            selected={rule?.freq === f.freq}
            onPress={() => set({ freq: f.freq, interval: 1, byDay: f.freq === "WEEKLY" ? [weekday] : [], until: rule?.until, count: rule?.count })}
          />
        ))}
        {custom ? <Chip label={t("custom")} selected onPress={() => {}} /> : null}
      </View>
      {custom ? <Hint>{t("customRule")}</Hint> : null}
      {rule ? (
        <View style={[styles.box, { backgroundColor: colors.card }]}>
          <View style={styles.line}>
            <Text style={[styles.text, { color: colors.foreground }]}>{t("every")}</Text>
            <Stepper value={rule.interval} min={1} label={t("every")} onChange={(interval) => set({ ...rule, interval })} />
            <Text style={[styles.text, { color: colors.foreground }]}>{t(`unit${rule.freq}`)}</Text>
          </View>
          {rule.freq === "WEEKLY" ? (
            <View style={styles.week} accessibilityLabel={t("onDays")}>
              {days.map((d) => {
                const code = WEEKDAYS[d.getDay()];
                const chosen = rule.byDay.length ? rule.byDay : [weekday];
                const on = chosen.includes(code);
                return (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={format(d, "EEEE")}
                    onPress={() => {
                      const next = on ? chosen.filter((x) => x !== code) : [...chosen, code];
                      if (next.length) set({ ...rule, byDay: WEEKDAYS.filter((x) => next.includes(x)) });
                    }}
                    style={[styles.day, { backgroundColor: on ? colors.primary : colors.secondary }]}
                  >
                    <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: on ? colors.primaryForeground : colors.foreground }}>{format(d, "EEEEE")}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {rule.freq === "MONTHLY" ? (
            <View style={styles.wrap}>
              <Chip label={t("sameDate")} selected={!rule.byDay.length} onPress={() => set({ ...rule, byDay: [] })} />
              <Chip label={t("sameWeekday")} selected={!!rule.byDay.length} onPress={() => set({ ...rule, byDay: [nthWeekday(day)] })} />
            </View>
          ) : null}
          <Label>{t("endsRepeat")}</Label>
          <View style={styles.wrap}>
            <Chip label={t("never")} selected={!rule.until && !rule.count} onPress={() => set({ ...rule, until: undefined, count: undefined })} />
            <Chip
              label={rule.until ? format(wallToLocalDate(rule.until), "d MMM yyyy") : t("onDate")}
              selected={!!rule.until}
              onPress={() => {
                if (!rule.until) set({ ...rule, count: undefined, until: addDaysToDay(day, 30) });
                setPicking(true);
              }}
            />
            <Chip label={t("afterTimes")} selected={!!rule.count} onPress={() => set({ ...rule, until: undefined, count: rule.count ?? 10 })} />
          </View>
          {rule.count ? (
            <View style={[styles.line, { marginTop: 10 }]}>
              <Stepper value={rule.count} min={1} label={t("times")} onChange={(count) => set({ ...rule, count })} />
              <Text style={[styles.text, { color: colors.foreground }]}>{t("times")}</Text>
            </View>
          ) : null}
          <DateTimePickerSheet
            visible={picking}
            value={wallToLocalDate(rule.until ?? day)}
            showTime={false}
            timeFormat={timeFormat}
            weekStartsOn={weekStartsOn}
            title={t("endsRepeat")}
            onChange={(d) => set({ ...rule, count: undefined, until: localDay(d) < day ? day : localDay(d) })}
            onClose={() => setPicking(false)}
          />
        </View>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  box: { borderRadius: 16, padding: 14, marginTop: 10, gap: 12 },
  line: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { fontFamily: "Inter_500Medium", fontSize: 15 },
  number: { fontFamily: "Inter_700Bold", fontSize: 16, minWidth: 26, textAlign: "center" },
  week: { flexDirection: "row", justifyContent: "space-between" },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
