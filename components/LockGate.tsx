import { Feather } from "@expo/vector-icons";
import * as LocalAuthentication from "expo-local-authentication";
import * as ScreenCapture from "expo-screen-capture";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

import { useSettings } from "@/context/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { t, useT } from "@/lib/i18n";

const isNative = Platform.OS !== "web";
const LockContext = createContext(false);
/** Pop-ups are windows of their own, so they must hide while locked. */
export const useLocked = () => useContext(LockContext);

type Result = "ok" | "failed" | "unavailable";
export async function authenticate(): Promise<Result> {
  try {
    if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return "unavailable";
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: t("unlockPrompt"), cancelLabel: t("cancel") });
    return r.success ? "ok" : "failed";
  } catch {
    return "failed"; // whatever went wrong, it is not a reason to open
  }
}

export function LockGate({ children }: { children: React.ReactNode }) {
  const enabled = useSettings().biometricLock && isNative;
  const colors = useColors();
  const tr = useT();
  const [locked, setLocked] = useState(enabled);
  // iOS shows the app in the switcher while it is only "inactive".
  const [covered, setCovered] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [opened, setOpened] = useState(!enabled);
  const asking = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const r = await authenticate();
    asking.current = false;
    setUnavailable(r === "unavailable");
    if (r !== "ok") return;
    setLocked(false);
    setOpened(true);
  }, []);

  useEffect(() => {
    if (enabled) void unlock();
    // Only at launch: turning the setting on already asked once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLocked(false);
      setCovered(false);
      setOpened(true);
      return;
    }
    void ScreenCapture.preventScreenCaptureAsync("lock").catch(() => {});
    let left = false;
    const sub = AppState.addEventListener("change", (s) => {
      setCovered(s !== "active");
      // The system's own unlock screen can also send us to the background.
      if (s === "background" && !asking.current) {
        left = true;
        setLocked(true);
      } else if (s === "active" && left) {
        left = false;
        void unlock();
      }
    });
    return () => {
      sub.remove();
      void ScreenCapture.allowScreenCaptureAsync("lock").catch(() => {});
    };
  }, [enabled, unlock]);

  const closed = locked || covered;
  const screen = (
    <View style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: colors.background }]} accessibilityViewIsModal>
      <View style={[styles.badge, { backgroundColor: colors.secondary }]}>
        <Feather name="lock" size={34} color={colors.primary} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{tr("locked")}</Text>
      {unavailable ? <Text style={[styles.sub, { color: colors.mutedForeground }]}>{tr("lockNeedsScreenLock")}</Text> : null}
      {locked ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (unavailable) void Linking.openSettings().catch(() => {});
            void unlock();
          }}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.primary, opacity: pressed ? 0.7 : 1 }]}
        >
          <Feather name="unlock" size={18} color={colors.primaryForeground} />
          <Text style={[styles.buttonText, { color: colors.primaryForeground }]}>{unavailable ? tr("openSettings") : tr("unlock")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
  return (
    <LockContext.Provider value={closed}>
      {/* Stay mounted once opened, so locking never loses a half-written event.
          Hidden, not just covered: accessibility services can read covered views. */}
      <View
        style={{ flex: 1, display: locked ? "none" : "flex" }}
        accessibilityElementsHidden={closed}
        importantForAccessibility={closed ? "no-hide-descendants" : "auto"}
      >
        {opened ? children : null}
      </View>
      {closed ? Platform.OS === "ios" ? <FullWindowOverlay>{screen}</FullWindowOverlay> : screen : null}
    </LockContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center", justifyContent: "center", padding: 32, zIndex: 100, elevation: 100 },
  badge: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", marginBottom: 24 },
  title: { fontFamily: "Inter_700Bold", fontSize: 22 },
  sub: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 8, textAlign: "center", lineHeight: 20 },
  button: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 14, marginTop: 32 },
  buttonText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
