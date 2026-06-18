import { Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";

const isNative = Platform.OS !== "web";

export function LockGate({ children }: { children: React.ReactNode }) {
  const { biometricLock, loaded } = useSettings();
  const colors = useColors();
  const [locked, setLocked] = useState(false);
  const [authing, setAuthing] = useState(false);

  const authenticate = useCallback(async () => {
    if (!isNative) {
      setLocked(false);
      return;
    }
    setAuthing(true);
    try {
      const LocalAuthentication = await import("expo-local-authentication");
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        setLocked(false);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock Aether Calendar",
        fallbackLabel: "Use passcode",
      });
      if (result.success) setLocked(false);
    } catch {
      setLocked(false);
    } finally {
      setAuthing(false);
    }
  }, []);

  // Lock when the setting turns on / settings finish loading.
  useEffect(() => {
    if (!loaded) return;
    if (biometricLock && isNative) setLocked(true);
    else setLocked(false);
  }, [biometricLock, loaded]);

  // Prompt automatically whenever we become locked.
  useEffect(() => {
    if (locked) authenticate();
  }, [locked, authenticate]);

  // Re-lock when the app goes to the background.
  useEffect(() => {
    if (!biometricLock || !isNative) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" || state === "inactive") setLocked(true);
    });
    return () => sub.remove();
  }, [biometricLock]);

  if (!locked) return <>{children}</>;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.badge, { backgroundColor: colors.secondary }]}>
        <Feather name="lock" size={34} color={colors.primary} />
      </View>
      <Text style={[styles.title, { color: colors.foreground }]}>
        Aether is locked
      </Text>
      <Text style={[styles.sub, { color: colors.mutedForeground }]}>
        Authenticate to view your calendar
      </Text>
      <Pressable
        onPress={authenticate}
        disabled={authing}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.primary, opacity: pressed || authing ? 0.7 : 1 },
        ]}
      >
        <Feather name="unlock" size={18} color={colors.primaryForeground} />
        <Text style={[styles.buttonText, { color: colors.primaryForeground }]}>
          Unlock
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  badge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
  },
  sub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    marginTop: 8,
    textAlign: "center",
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 32,
  },
  buttonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
});
