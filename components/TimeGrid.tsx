import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector, ScrollView } from "react-native-gesture-handler";

import { useColors } from "@/hooks/useColors";
import { useNow } from "@/hooks/useNow";
import { useSwipe } from "@/hooks/useSwipe";
import { layoutOverlaps } from "@/lib/core/layout";
import type { AetherEvent } from "@/lib/core/types";
import { addDays, endMs, eventsForDay, format, formatTime, hourLabel, isSameDay, startMs, startOfDay, type TimeFormat } from "@/lib/dateUtils";
import { withAlpha } from "@/lib/eventColors";
import { useT } from "@/lib/i18n";

const HOUR = 56;
const GUTTER = 52;
const SNAP = 15;
const MIN_HEIGHT = 22;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
/** Where the wall clock is, so that a daylight-saving day still lines up. */
const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

export function TimeGrid({ days, events, timeFormat, onPressEvent, onCreateAt, onMove, onSwipe }: {
  days: Date[];
  events: AetherEvent[];
  timeFormat: TimeFormat;
  onPressEvent: (e: AetherEvent) => void;
  onCreateAt: (date: Date) => void;
  onMove: (e: AetherEvent, deltaMs: number) => void;
  onSwipe: (direction: 1 | -1) => void;
}) {
  const colors = useColors();
  const t = useT();
  const now = useNow();
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<{ key: string; day: number; minutes: number; days: number } | null>(null);
  const scroll = useRef<ScrollView>(null);
  const colWidth = Math.max(0, (width - GUTTER) / days.length);
  const swipe = useSwipe(onSwipe);

  useEffect(() => {
    const y = Math.max(0, (new Date().getHours() - 1) * HOUR);
    const timer = setTimeout(() => scroll.current?.scrollTo({ y, animated: false }), 60);
    return () => clearTimeout(timer);
  }, []);

  const perDay = useMemo(
    () =>
      days.map((d) => {
        const from = startOfDay(d), to = addDays(from, 1);
        const all = eventsForDay(events, d);
        const long = (e: AetherEvent) => e.allDay || endMs(e) - startMs(e) >= 86400000;
        const box = (e: AetherEvent): [number, number] => {
          const top = startMs(e) <= from.getTime() ? 0 : minuteOfDay(new Date(startMs(e)));
          const bottom = endMs(e) >= to.getTime() ? 1440 : minuteOfDay(new Date(endMs(e)));
          return [top, Math.max(bottom, top + (MIN_HEIGHT / HOUR) * 60)];
        };
        return { allDay: all.filter(long), timed: layoutOverlaps(all.filter((e) => !long(e)), box).map((p) => ({ ...p, box: box(p.item) })) };
      }),
    [days, events],
  );

  const dragging = (e: AetherEvent, day: number) =>
    Gesture.Pan()
      .runOnJS(true)
      .enabled(!e.readOnly)
      .activateAfterLongPress(350)
      .onStart(() => {
        if (Platform.OS !== "web") void Haptics.selectionAsync().catch(() => {});
        setDrag({ key: e.key, day, minutes: 0, days: 0 });
      })
      .onUpdate((g) => {
        const minutes = Math.round((g.translationY / HOUR) * (60 / SNAP)) * SNAP;
        const by = days.length > 1 && colWidth ? Math.min(days.length - 1 - day, Math.max(-day, Math.round(g.translationX / colWidth))) : 0;
        setDrag((d) => (d && d.minutes === minutes && d.days === by ? d : { key: e.key, day, minutes, days: by }));
      })
      .onEnd(() => {
        if (drag && (drag.minutes || drag.days)) {
          const s = new Date(startMs(e)), to = new Date(s);
          to.setDate(to.getDate() + drag.days);
          to.setMinutes(to.getMinutes() + drag.minutes);
          onMove(e, to.getTime() - s.getTime());
        }
      })
      .onFinalize(() => setDrag(null));

  const time = (e: AetherEvent) => `${formatTime(new Date(startMs(e)), timeFormat)} – ${formatTime(new Date(endMs(e)), timeFormat)}`;

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.dayHeader, { borderColor: colors.border }]}>
        <View style={{ width: GUTTER }} />
        {days.map((d) => {
          const today = isSameDay(d, now);
          return (
            <View key={d.toISOString()} style={styles.dayHeaderCell} accessible accessibilityRole="header" accessibilityLabel={format(d, "EEEE d MMMM")}>
              {days.length > 1 ? <Text style={[styles.dow, { color: colors.mutedForeground }]}>{format(d, "EEE")}</Text> : null}
              <View style={[styles.dayNumber, today && { backgroundColor: colors.primary }]}>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: today ? colors.primaryForeground : colors.foreground }}>
                  {format(d, days.length > 1 ? "d" : "EEEE d MMM")}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {perDay.some((p) => p.allDay.length) ? (
        <ScrollView style={[styles.allDay, { borderColor: colors.border }]}>
          <View style={{ flexDirection: "row" }}>
            <Text style={[styles.allDayLabel, { color: colors.mutedForeground }]}>{t("allDay")}</Text>
            {perDay.map((p, i) => (
              <View key={i} style={{ flex: 1, gap: 3 }}>
                {p.allDay.map((e) => (
                  <Pressable
                    key={e.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${e.title || t("noTitle")}, ${t("allDay")}`}
                    onPress={() => onPressEvent(e)}
                    style={[styles.pill, { backgroundColor: withAlpha(e.color, "44") }]}
                  >
                    <Text numberOfLines={1} style={[styles.eventTitle, { color: colors.foreground }, e.reply === "declined" && styles.declined]}>{e.title || t("noTitle")}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}

      <GestureDetector gesture={swipe}>
        <ScrollView ref={scroll} scrollEnabled={!drag} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120, paddingTop: 8 }}>
          <View style={{ flexDirection: "row", height: HOUR * 24 }}>
            <View style={{ width: GUTTER }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {HOURS.map((h) => (
                <Text key={h} style={[styles.hourLabel, { color: colors.mutedForeground }]}>{h ? hourLabel(h, timeFormat) : ""}</Text>
              ))}
            </View>
            {days.map((d, di) => (
              <View key={d.toISOString()} style={{ width: colWidth, borderLeftWidth: 1, borderColor: colors.border, zIndex: drag?.day === di ? 2 : 1 }}>
                {HOURS.map((h) => {
                  const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h);
                  return (
                    <Pressable
                      key={h}
                      onPress={() => onCreateAt(at)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t("newEvent")}, ${format(d, "EEEE")} ${hourLabel(h, timeFormat)}`}
                      style={{ height: HOUR, borderTopWidth: 1, borderColor: colors.border }}
                    />
                  );
                })}
                {perDay[di].timed.map(({ item: e, box: [top, bottom], column, columns }) => {
                  const active = drag?.key === e.key && drag.day === di;
                  const height = Math.max(MIN_HEIGHT, ((bottom - top) / 60) * HOUR - 2);
                  const w = (colWidth - 5) / columns;
                  return (
                    <GestureDetector key={e.key} gesture={dragging(e, di)}>
                      <Pressable
                        onPress={() => onPressEvent(e)}
                        accessibilityRole="button"
                        accessibilityLabel={`${e.title || t("noTitle")}, ${time(e)}${e.location ? `, ${e.location}` : ""}`}
                        accessibilityActions={e.readOnly ? [] : [{ name: "earlier", label: t("moveEarlier") }, { name: "later", label: t("moveLater") }]}
                        onAccessibilityAction={(a) => onMove(e, (a.nativeEvent.actionName === "earlier" ? -1 : 1) * SNAP * 60000)}
                        style={[styles.event, {
                          top: ((top + (active ? drag.minutes : 0)) / 60) * HOUR,
                          left: 2 + column * w + (active ? drag.days * colWidth : 0),
                          width: w - 2, height, borderLeftColor: e.color, backgroundColor: colors.background,
                          ...(active ? { zIndex: 10, elevation: 6, opacity: 0.9 } : {}),
                        }]}
                      >
                        <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(e.color, active ? "66" : "33") }]} />
                        <Text numberOfLines={w < 60 ? 1 : Math.max(1, Math.floor((height - 18) / 14))} ellipsizeMode={days.length > 1 ? "clip" : "tail"} style={[styles.eventTitle, { color: colors.foreground, fontSize: days.length > 1 ? 10 : 12 }, e.reply === "declined" && styles.declined]}>{e.title || t("noTitle")}</Text>
                        {height > 34 && (days.length === 1 || active) ? (
                          <Text numberOfLines={1} style={[styles.eventTime, { color: colors.mutedForeground }]}>
                            {active ? formatTime(new Date(startMs(e) + drag.minutes * 60000), timeFormat) : time(e)}
                          </Text>
                        ) : null}
                      </Pressable>
                    </GestureDetector>
                  );
                })}
                {isSameDay(d, now) ? (
                  <View style={[styles.now, { top: (minuteOfDay(now) / 60) * HOUR }]} pointerEvents="none">
                    <View style={[styles.nowDot, { backgroundColor: colors.destructive }]} />
                    <View style={{ flex: 1, height: 1.5, backgroundColor: colors.destructive }} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </ScrollView>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  declined: { textDecorationLine: "line-through", opacity: 0.6 },
  dayHeader: { flexDirection: "row", borderBottomWidth: 1, paddingBottom: 8, paddingTop: 2 },
  dayHeaderCell: { flex: 1, alignItems: "center" },
  dow: { fontFamily: "Inter_500Medium", fontSize: 11, marginBottom: 4 },
  dayNumber: { minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  allDay: { flexGrow: 0, maxHeight: 110, paddingVertical: 6, borderBottomWidth: 1 },
  allDayLabel: { width: GUTTER, fontFamily: "Inter_400Regular", fontSize: 9, textAlign: "center", paddingTop: 4 },
  pill: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, marginHorizontal: 2 },
  hourLabel: { height: HOUR, fontFamily: "Inter_400Regular", fontSize: 10, textAlign: "center", marginTop: 0, transform: [{ translateY: -6 }] },
  event: { position: "absolute", borderRadius: 7, borderLeftWidth: 3, paddingHorizontal: 4, paddingVertical: 3, overflow: "hidden" },
  eventTitle: { fontFamily: "Inter_600SemiBold", fontSize: 11 },
  eventTime: { fontFamily: "Inter_400Regular", fontSize: 10, marginTop: 1 },
  now: { position: "absolute", left: 0, right: 0, flexDirection: "row", alignItems: "center", marginTop: -4, zIndex: 5 },
  nowDot: { width: 8, height: 8, borderRadius: 4, marginLeft: -4 },
});
