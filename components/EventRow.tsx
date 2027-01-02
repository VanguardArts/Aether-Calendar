import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import type { AetherEvent } from "@/lib/core/types";
import { addDays, endMs, format, formatTime, isSameDay, startMs } from "@/lib/dateUtils";
import { useT } from "@/lib/i18n";

/** An event in a list. `day` is left out where rows are not grouped by day. */
export function EventRow({ event: e, day, onPress }: { event: AetherEvent; day?: Date; onPress: () => void }) {
  const colors = useColors();
  const t = useT();
  const { timeFormat } = useSettings();
  const s = new Date(startMs(e)), en = new Date(endMs(e));
  const last = e.allDay ? addDays(en, -1) : en;
  const several = !isSameDay(s, last) && endMs(e) - startMs(e) > 86400000;
  const date = (d: Date) => format(d, "EEE d MMM");
  let when = e.allDay ? t("allDay") : `${formatTime(s, timeFormat)} – ${formatTime(en, timeFormat)}`;
  if (several) when = `${date(s)} – ${date(last)}`;
  else if (!day) when = `${format(s, "EEE d MMM yyyy")} · ${when}`;
  const answer = e.reply === "declined" || e.reply === "pending" ? t(e.reply) : null;
  const sub = [answer, when, e.location].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${e.title || t("noTitle")}, ${sub}`}
      style={({ pressed }) => [styles.row, { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.stripe, { backgroundColor: e.color }]} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={[styles.title, { color: colors.foreground }, e.reply === "declined" && styles.declined]}>{e.title || t("noTitle")}</Text>
        <Text numberOfLines={1} style={[styles.sub, { color: colors.mutedForeground }]}>{sub}</Text>
      </View>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  declined: { textDecorationLine: "line-through", opacity: 0.6 },
  row: { flexDirection: "row", gap: 12, borderRadius: 14, padding: 12, marginBottom: 8 },
  stripe: { width: 4, borderRadius: 2 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 12.5, marginTop: 3 },
});
