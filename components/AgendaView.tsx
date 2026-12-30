import React, { useMemo } from "react";
import { SectionList, StyleSheet, Text } from "react-native";

import { EmptyState } from "@/components/common";
import { EventRow } from "@/components/EventRow";
import { Button } from "@/components/ui";
import { useColors } from "@/hooks/useColors";
import type { AetherEvent } from "@/lib/core/types";
import { addDays, eventsForDay, format, isToday } from "@/lib/dateUtils";
import { useT } from "@/lib/i18n";

export function AgendaView({ from, days, events, loaded, onPressEvent, onMore }: {
  from: Date;
  days: number;
  events: AetherEvent[];
  loaded: boolean;
  onPressEvent: (e: AetherEvent) => void;
  onMore: () => void;
}) {
  const colors = useColors();
  const t = useT();
  const sections = useMemo(
    () => Array.from({ length: days }, (_, i) => addDays(from, i)).map((day) => ({ day, data: eventsForDay(events, day) })).filter((s) => s.data.length),
    [from, days, events],
  );
  return (
    <SectionList
      initialNumToRender={24}
      sections={sections}
      keyExtractor={(e) => e.key}
      contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: 130 }}
      stickySectionHeadersEnabled
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" style={[styles.day, { color: isToday(section.day) ? colors.primary : colors.mutedForeground, backgroundColor: colors.background }]}>
          {isToday(section.day) ? `${t("today")} · ` : ""}{format(section.day, "EEEE d MMMM yyyy")}
        </Text>
      )}
      renderItem={({ item, section }) => <EventRow event={item} day={section.day} onPress={() => onPressEvent(item)} />}
      ListEmptyComponent={loaded ? <EmptyState icon="calendar" title={t("noEvents")} subtitle={t("noEventsSub")} /> : null}
      ListFooterComponent={loaded ? <Button kind="soft" label={t("showMore")} onPress={onMore} /> : null}
    />
  );
}
const styles = StyleSheet.create({ day: { fontFamily: "Inter_600SemiBold", fontSize: 13, paddingVertical: 10, paddingHorizontal: 4 } });
