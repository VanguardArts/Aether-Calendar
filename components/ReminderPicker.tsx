import React from "react";
import { View } from "react-native";

import { Chip } from "@/components/common";
import { t } from "@/lib/i18n";

const TIMED = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];
const ALL_DAY = [0, 1440, 2880, 10080];

export function reminderLabel(m: number, allDay: boolean): string {
  if (m === 0) return allDay ? t("sameDay9") : t("atStart");
  if (m % 1440 === 0) return t("daysBefore", { n: m / 1440 });
  if (m % 60 === 0) return t("hoursBefore", { n: m / 60 });
  return t("minBefore", { n: m });
}

/** Tap to add or remove; anything unusual already set stays in the list. */
export function ReminderPicker({ value, allDay, onChange }: { value: number[]; allDay: boolean; onChange: (v: number[]) => void }) {
  const options = [...new Set([...(allDay ? ALL_DAY : TIMED), ...value])].sort((a, b) => a - b);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <Chip label={t("none")} selected={!value.length} onPress={() => onChange([])} />
      {options.map((m) => (
        <Chip key={m} label={reminderLabel(m, allDay)} selected={value.includes(m)} onPress={() => onChange(value.includes(m) ? value.filter((x) => x !== m) : [...value, m])} />
      ))}
    </View>
  );
}
