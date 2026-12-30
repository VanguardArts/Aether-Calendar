import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useBottomInset } from "@/components/common";
import { useCalendar } from "@/context/CalendarContext";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";

export function ToastBar() {
  const { toast } = useCalendar();
  const colors = useColors();
  const bottom = useBottomInset();
  const t = useT();
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottom + 92 }]}>
      <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.bar, { backgroundColor: colors.foreground }]}>
        <Text style={[styles.text, { color: colors.background, flexShrink: 1 }]}>{toast.message}</Text>
        {toast.undo ? (
          <Pressable onPress={toast.undo} hitSlop={12} accessibilityRole="button">
            <Text style={[styles.text, { color: colors.primary, fontFamily: "Inter_700Bold" }]}>{t("undo")}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 90, alignItems: "flex-start" },
  bar: { flexDirection: "row", gap: 18, alignItems: "center", paddingHorizontal: 18, paddingVertical: 13, borderRadius: 14, elevation: 6 },
  text: { fontFamily: "Inter_500Medium", fontSize: 14 },
});
