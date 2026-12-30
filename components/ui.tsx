import { Feather } from "@expo/vector-icons";
import React, { useCallback, useRef, useState } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLocked } from "@/components/LockGate";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";

export function Sheet({ visible, title, onClose, children, action }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Replaces the "Done" button. */
  action?: { label: string; onPress: () => void; disabled?: boolean };
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const locked = useLocked();
  const t = useT();
  return (
    <Modal visible={visible && !locked} transparent animationType={Platform.OS === "web" ? "none" : "slide"} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Pressable style={[styles.fill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel={t("close")} accessibilityRole="button" />
        <View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16, maxHeight: height * 0.88 }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.sheetHeader}>
            <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.foreground }]}>{title}</Text>
            <Pressable
              onPress={action?.onPress ?? onClose}
              disabled={action?.disabled}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!action?.disabled }}
            >
              <Text style={[styles.done, { color: colors.primary, opacity: action?.disabled ? 0.4 : 1 }]}>{action?.label ?? t("done")}</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface Question<T extends string> {
  title: string;
  message?: string;
  options: { label: string; value: T; destructive?: boolean }[];
}
/**
 * Asks something and waits for the answer (null when dismissed). Used in
 * place of Alert, which does nothing at all in a browser. `dialog` must be
 * rendered by the screen that asks.
 */
export function useAsk() {
  const [q, setQ] = useState<Question<string> | null>(null);
  const resolve = useRef<(v: string | null) => void>(undefined);
  const ask = useCallback(<T extends string>(question: Question<T>) => {
    resolve.current?.(null);
    setQ(question);
    return new Promise<T | null>((r) => {
      resolve.current = r as (v: string | null) => void;
    });
  }, []);
  const answer = (v: string | null) => {
    setQ(null);
    resolve.current?.(v);
    resolve.current = undefined;
  };
  return { ask, dialog: <Dialog question={q} answer={answer} /> };
}

function Dialog({ question, answer }: { question: Question<string> | null; answer: (v: string | null) => void }) {
  const colors = useColors();
  const locked = useLocked();
  const t = useT();
  return (
    <Modal visible={!!question && !locked} transparent animationType={Platform.OS === "web" ? "none" : "fade"} onRequestClose={() => answer(null)}>
      <View style={[styles.center, { backgroundColor: colors.overlay }]}>
        <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.card }]}>
          <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.foreground }]}>{question?.title}</Text>
          {question?.message ? <Text style={[styles.hint, { color: colors.mutedForeground, marginTop: 8 }]}>{question.message}</Text> : null}
          <View style={{ marginTop: 16, gap: 8 }}>
            {question?.options.map((o) => (
              <Button key={o.value} label={o.label} kind={o.destructive ? "danger" : "soft"} onPress={() => answer(o.value)} />
            ))}
            <Button label={question?.options.length ? t("cancel") : t("close")} kind="plain" onPress={() => answer(null)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function Button({ label, onPress, kind = "primary", icon, disabled }: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "soft" | "plain" | "danger";
  icon?: React.ComponentProps<typeof Feather>["name"];
  disabled?: boolean;
}) {
  const colors = useColors();
  const bg = { primary: colors.primary, soft: colors.secondary, plain: "transparent", danger: colors.secondary }[kind];
  const fg = { primary: colors.primaryForeground, soft: colors.foreground, plain: colors.mutedForeground, danger: colors.destructive }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}
    >
      {icon ? <Feather name={icon} size={17} color={fg} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ marginTop: 22 }}>
      <Text accessibilityRole="header" style={[styles.label, { color: colors.mutedForeground }]}>{title}</Text>
      <View style={[styles.card, { backgroundColor: colors.card }]}>{children}</View>
    </View>
  );
}

/** A line in a card: a link when it has `onPress`. */
export function Row({ label, sub, value, dot, onPress, children, first, danger }: {
  label: string;
  sub?: string;
  value?: string;
  dot?: string;
  onPress?: () => void;
  children?: React.ReactNode;
  first?: boolean;
  danger?: boolean;
}) {
  const colors = useColors();
  const line = !first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border };
  const body = (
    <>
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: danger ? colors.destructive : colors.foreground }]}>{label}</Text>
        {sub ? <Text style={[styles.hint, { color: colors.mutedForeground, marginTop: 2 }]}>{sub}</Text> : null}
      </View>
      {value ? <Text style={[styles.rowValue, { color: colors.primary }]}>{value}</Text> : null}
      {children}
    </>
  );
  if (!onPress) return <View style={[styles.row, line]}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, line, { opacity: pressed ? 0.6 : 1 }]}>
      {body}
    </Pressable>
  );
}

export function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      trackColor={{ false: colors.border, true: colors.primary }}
      thumbColor="#FFFFFF"
      {...(Platform.OS === "web" ? { activeThumbColor: "#FFFFFF" } : {})}
    />
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const colors = useColors();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={colors.mutedForeground}
      style={[styles.field, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }, style]}
      {...props}
    />
  );
}

export function Hint({ children, error }: { children: React.ReactNode; error?: boolean }) {
  const colors = useColors();
  return (
    <Text accessibilityLiveRegion={error ? "polite" : "none"} style={[styles.hint, { color: error ? colors.destructive : colors.mutedForeground, marginVertical: 8 }]}>
      {children}
    </Text>
  );
}

export function Label({ children }: { children: string }) {
  const colors = useColors();
  return <Text style={[styles.label, { color: colors.mutedForeground, marginTop: 20 }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, width: "100%", maxWidth: 640, alignSelf: "center" },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: 10 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12, gap: 12 },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 18, flexShrink: 1 },
  done: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  dialog: { width: "100%", maxWidth: 380, borderRadius: 22, padding: 20 },
  button: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingVertical: 13, paddingHorizontal: 18, borderRadius: 13 },
  buttonText: { fontFamily: "Inter_600SemiBold", fontSize: 15, textAlign: "center" },
  label: { fontFamily: "Inter_600SemiBold", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 8, marginLeft: 4 },
  card: { borderRadius: 16, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13, minHeight: 50 },
  rowLabel: { fontFamily: "Inter_500Medium", fontSize: 15 },
  rowValue: { fontFamily: "Inter_600SemiBold", fontSize: 14, flexShrink: 1, textAlign: "right" },
  hint: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  field: { fontFamily: "Inter_400Regular", fontSize: 16, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 10 },
});
