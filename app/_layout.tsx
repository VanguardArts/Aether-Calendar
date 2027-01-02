import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Incoming } from "@/components/Incoming";
import { LockGate } from "@/components/LockGate";
import { ToastBar } from "@/components/ToastBar";
import { UpdateCheck } from "@/components/UpdateCheck";
import { CalendarProvider } from "@/context/CalendarContext";
import { SettingsProvider } from "@/context/SettingsContext";
import { cleanShared } from "@/lib/files";

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="details" options={{ presentation: "modal", headerShown: false }} />
      <Stack.Screen
        name="event"
        options={{ presentation: "modal", headerShown: false, gestureEnabled: false }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(cleanShared, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <ErrorBoundary>
          <GestureHandlerRootView>
            <KeyboardProvider>
              <SettingsProvider>
                <LockGate>
                  <CalendarProvider>
                    <RootLayoutNav />
                    <ToastBar />
                    <UpdateCheck />
                    <Incoming />
                  </CalendarProvider>
                </LockGate>
              </SettingsProvider>
            </KeyboardProvider>
          </GestureHandlerRootView>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
