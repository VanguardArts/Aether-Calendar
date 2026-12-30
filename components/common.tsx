import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

export function useTopInset(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === "web" ? 12 : insets.top;
}

export function useBottomInset(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === "web" ? 0 : insets.bottom;
}

interface Option<T extends string> {
  label: string;
  value: T;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  small,
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  small?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.segmentWrap,
        { backgroundColor: colors.secondary, borderRadius: small ? 10 : 12 },
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.segment,
              {
                paddingVertical: small ? 5 : 8,
                borderRadius: small ? 8 : 10,
                backgroundColor: active ? colors.primary : "transparent",
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                color: active ? colors.primaryForeground : colors.mutedForeground,
                fontFamily: active ? "Inter_600SemiBold" : "Inter_500Medium",
                fontSize: small ? 12 : 13,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IconButton({
  name,
  label,
  onPress,
  color,
  bg,
  size = 20,
  style,
}: {
  name: React.ComponentProps<typeof Feather>["name"];
  /** Read aloud by screen readers. */
  label: string;
  onPress: () => void;
  color?: string;
  bg?: string;
  size?: number;
  style?: ViewStyle;
}) {
  const colors = useColors();
  const dim = size + 18;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          width: dim,
          height: dim,
          borderRadius: dim / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: bg ?? "transparent",
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      <Feather name={name} size={size} color={color ?? colors.foreground} />
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  dotColor,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  dotColor?: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.secondary,
          borderColor: selected ? colors.primary : colors.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {dotColor ? (
        <View style={[styles.chipDot, { backgroundColor: dotColor }, selected && { borderWidth: 1.5, borderColor: colors.primaryForeground }]} />
      ) : null}
      <Text
        style={{
          color: selected ? colors.primaryForeground : colors.secondaryForeground,
          fontFamily: selected ? "Inter_600SemiBold" : "Inter_500Medium",
          fontSize: 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ColorSwatch({
  color,
  label,
  selected,
  onPress,
}: {
  color: string;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} style={styles.swatchWrap}>
      <View
        style={[
          styles.swatch,
          {
            backgroundColor: color,
            borderColor: selected ? colors.foreground : "transparent",
          },
        ]}
      >
        {selected ? (
          <Feather name="check" size={16} color="#FFFFFF" />
        ) : null}
      </View>
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  subtitle?: string;
}) {
  const colors = useColors();
  return (
    <View style={styles.empty}>
      <View
        style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}
      >
        <Feather name={icon} size={26} color={colors.mutedForeground} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  segmentWrap: {
    flexDirection: "row",
    padding: 3,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginRight: 7,
  },
  swatchWrap: {
    marginRight: 12,
  },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    textAlign: "center",
  },
  emptySub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
});
