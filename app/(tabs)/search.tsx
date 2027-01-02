import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, SectionList, StyleSheet, Text, TextInput, View } from "react-native";

import { EmptyState, useBottomInset, useTopInset } from "@/components/common";
import { EventRow } from "@/components/EventRow";
import { useEvents } from "@/context/CalendarContext";
import { useColors } from "@/hooks/useColors";
import { parseDateQuery } from "@/lib/core/quickAdd";
import type { AetherEvent } from "@/lib/core/types";
import { localDay } from "@/lib/core/tz";
import { addMonths, endMs, format, startOfDay } from "@/lib/dateUtils";
import { language, useT } from "@/lib/i18n";
import { editorOpens } from "@/lib/nav";

const LIMIT = 60;

export default function SearchScreen() {
  const colors = useColors();
  const t = useT();
  const router = useRouter();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 200);
    return () => clearTimeout(timer);
  }, [text]);

  // Ten years back, five ahead.
  const [from, to] = useMemo(() => {
    const today = startOfDay(new Date());
    return [addMonths(today, -120), addMonths(today, 60)];
  }, []);
  const { events, loaded } = useEvents(from, to, query);
  const jump = useMemo(() => (query ? parseDateQuery(query, language()) : null), [query]);
  const sections = useMemo(() => {
    if (!query) return [];
    const now = Date.now();
    const next = events.filter((e) => endMs(e) >= now).slice(0, LIMIT);
    const past = events.filter((e) => endMs(e) < now).slice(-LIMIT).reverse();
    return [{ title: t("upcoming"), data: next }, { title: t("past"), data: past }].filter((s) => s.data.length);
  }, [events, query, t]);

  const open = (event: AetherEvent) => {
    editorOpens({ event });
    router.push("/details");
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{t("search")}</Text>
        <View style={[styles.bar, { backgroundColor: colors.secondary }]}>
          <Feather name="search" size={18} color={colors.mutedForeground} />
          <TextInput
            value={text}
            onChangeText={setText}
            accessibilityLabel={t("search")}
            placeholder={t("searchHint")}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { color: colors.foreground }]}
            autoCorrect={false}
            returnKeyType="search"
          />
          {text ? (
            <Pressable onPress={() => setText("")} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("clear")}>
              <Feather name="x" size={18} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <SectionList
        initialNumToRender={24}
        sections={sections}
        keyExtractor={(e) => e.key}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: bottomInset + 110 }}
        ListHeaderComponent={jump ? (
          <Pressable
            onPress={() => router.navigate({ pathname: "/", params: { date: localDay(jump) } })}
            accessibilityRole="button"
            style={[styles.jump, { backgroundColor: colors.primary }]}
          >
            <Feather name="calendar" size={20} color={colors.primaryForeground} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: colors.primaryForeground }}>{t("jumpTo")}</Text>
              <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 16, color: colors.primaryForeground }}>{format(jump, "EEEE d MMMM yyyy")}</Text>
            </View>
            <Feather name="arrow-right" size={20} color={colors.primaryForeground} />
          </Pressable>
        ) : null}
        renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={[styles.section, { color: colors.mutedForeground }]}>{section.title}</Text>}
        renderItem={({ item }) => <EventRow event={item} onPress={() => open(item)} />}
        ListEmptyComponent={
          !query ? <EmptyState icon="search" title={t("findAnything")} subtitle={t("findAnythingSub")} />
          : loaded && !jump ? <EmptyState icon="inbox" title={t("noMatches")} /> : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 18, paddingBottom: 12 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, marginBottom: 12 },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderRadius: 14, height: 48 },
  input: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 15, padding: 0, height: 48 },
  jump: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 16, marginBottom: 14 },
  section: { fontFamily: "Inter_600SemiBold", fontSize: 13, marginTop: 8, marginBottom: 8 },
});
