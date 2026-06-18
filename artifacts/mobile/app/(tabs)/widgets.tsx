import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { MonthWidget } from "@/components/MonthWidget";
import { TaskWidget } from "@/components/TaskWidget";
import { useBottomInset, useTopInset } from "@/components/common";
import { useColors } from "@/hooks/useColors";

export default function WidgetsScreen() {
  const colors = useColors();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();

  return (
    <LinearGradient
      colors={[colors.gradientStart, colors.gradientEnd]}
      style={styles.root}
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: topInset + 8,
          paddingHorizontal: 18,
          paddingBottom: bottomInset + 100,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: colors.foreground }]}>Widgets</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          A live preview of your home-screen widgets. Add them to your launcher
          for at-a-glance access.
        </Text>

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Feather name="grid" size={15} color={colors.accent} />
            <Text style={[styles.sectionLabel, { color: colors.foreground }]}>
              Month
            </Text>
          </View>
          <MonthWidget />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Feather name="list" size={15} color={colors.accent} />
            <Text style={[styles.sectionLabel, { color: colors.foreground }]}>
              Agenda
            </Text>
          </View>
          <TaskWidget />
        </View>

        <View style={[styles.note, { backgroundColor: colors.card }]}>
          <Feather name="info" size={16} color={colors.mutedForeground} />
          <Text style={[styles.noteText, { color: colors.mutedForeground }]}>
            Both widgets support navigation, a search shortcut, and the agenda
            widget toggles between day, week, and month — swipe sideways to move
            through time.
          </Text>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24 },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 8,
  },
  section: { marginTop: 20 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 10,
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  note: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    marginTop: 24,
  },
  noteText: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
  },
});
