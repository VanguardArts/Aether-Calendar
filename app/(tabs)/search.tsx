import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { EmptyState, useBottomInset, useTopInset } from "@/components/common";
import { useCalendar } from "@/context/CalendarContext";
import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import {
  addDays,
  format,
  parseISO,
  startOfDay,
} from "@/lib/dateUtils";

function tryParseDate(query: string): Date | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  if (q === "today") return startOfDay(new Date());
  if (q === "tomorrow") return startOfDay(addDays(new Date(), 1));
  if (q === "yesterday") return startOfDay(addDays(new Date(), -1));

  const formats = [
    "yyyy-MM-dd",
    "MM/dd/yyyy",
    "M/d/yyyy",
    "MMMM d, yyyy",
    "MMMM d",
    "MMM d",
    "d MMM",
    "d MMMM",
  ];
  // date-fns parse is heavy to import here; use Date parsing + format fallbacks.
  const native = new Date(query);
  if (!isNaN(native.getTime()) && /\d/.test(query)) return startOfDay(native);
  // try "MMM d" style with current year
  const withYear = new Date(`${query} ${new Date().getFullYear()}`);
  if (!isNaN(withYear.getTime()) && /[a-z]/i.test(query) && /\d/.test(query)) {
    return startOfDay(withYear);
  }
  void formats;
  return null;
}

export default function SearchScreen() {
  const colors = useColors();
  const router = useRouter();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const { events, setFocusDate } = useCalendar();
  const { timeFormat } = useSettings();
  const [query, setQuery] = useState("");

  const parsedDate = useMemo(() => tryParseDate(query), [query]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return events
      .filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          (e.notes ?? "").toLowerCase().includes(q) ||
          (e.location ?? "").toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          Math.abs(parseISO(a.startDate).getTime() - Date.now()) -
          Math.abs(parseISO(b.startDate).getTime() - Date.now()),
      )
      .slice(0, 40);
  }, [query, events]);

  const jumpToDate = (date: Date) => {
    setFocusDate(date);
    router.navigate("/");
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>Search</Text>
        <View style={[styles.searchBar, { backgroundColor: colors.secondary }]}>
          <Feather name="search" size={18} color={colors.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Events or a date (e.g. tomorrow, Aug 12)"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { color: colors.foreground }]}
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Feather name="x" size={18} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingBottom: bottomInset + 100,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {parsedDate ? (
          <Pressable
            onPress={() => jumpToDate(parsedDate)}
            style={[styles.jumpCard, { backgroundColor: colors.primary }]}
          >
            <Feather name="calendar" size={20} color={colors.primaryForeground} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.jumpLabel, { color: colors.primaryForeground }]}>
                Jump to date
              </Text>
              <Text style={[styles.jumpDate, { color: colors.primaryForeground }]}>
                {format(parsedDate, "EEEE, MMMM d, yyyy")}
              </Text>
            </View>
            <Feather
              name="arrow-right"
              size={20}
              color={colors.primaryForeground}
            />
          </Pressable>
        ) : null}

        {query.trim().length === 0 ? (
          <EmptyState
            icon="search"
            title="Find anything"
            subtitle="Search by event title, location, or jump straight to a date."
          />
        ) : results.length === 0 && !parsedDate ? (
          <EmptyState
            icon="inbox"
            title="No matches"
            subtitle={`Nothing found for "${query.trim()}"`}
          />
        ) : (
          results.map((e) => (
            <Pressable
              key={e.id}
              onPress={() => router.push({ pathname: "/event", params: { id: e.id } })}
              style={({ pressed }) => [
                styles.resultRow,
                { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={[styles.rail, { backgroundColor: e.color }]} />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={[styles.resultTitle, { color: colors.foreground }]}
                >
                  {e.title}
                </Text>
                <Text style={[styles.resultMeta, { color: colors.mutedForeground }]}>
                  {format(parseISO(e.startDate), "EEE, MMM d")}
                  {e.allDay
                    ? " · All day"
                    : ` · ${format(parseISO(e.startDate), timeFormat === "12h" ? "h:mm a" : "HH:mm")}`}
                  {e.location ? ` · ${e.location}` : ""}
                </Text>
              </View>
              <Feather
                name="chevron-right"
                size={18}
                color={colors.mutedForeground}
              />
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 18, paddingBottom: 12 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, marginBottom: 14 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
  },
  input: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 15, padding: 0 },
  jumpCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    marginBottom: 18,
  },
  jumpLabel: { fontFamily: "Inter_500Medium", fontSize: 12, opacity: 0.85 },
  jumpDate: { fontFamily: "Inter_700Bold", fontSize: 15, marginTop: 2 },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
  },
  rail: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  resultTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  resultMeta: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 3 },
});
