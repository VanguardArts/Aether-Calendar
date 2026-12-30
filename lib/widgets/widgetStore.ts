/**
 * Persists the home-screen widgets' presentation state (which month / agenda
 * range is currently shown). Event data is NOT stored here — widgets read the
 * calendar directly. Safe to import on every platform: only touches
 * AsyncStorage, never native widget code.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  DEFAULT_WIDGET_STATE,
  WIDGET_STATE_KEY,
  type WidgetState,
} from "./widgetTypes";

export async function readWidgetState(): Promise<WidgetState> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_STATE_KEY);
    if (!raw) return { ...DEFAULT_WIDGET_STATE };
    return { ...DEFAULT_WIDGET_STATE, ...(JSON.parse(raw) as WidgetState) };
  } catch {
    return { ...DEFAULT_WIDGET_STATE };
  }
}

export async function writeWidgetState(state: WidgetState): Promise<void> {
  try {
    await AsyncStorage.setItem(WIDGET_STATE_KEY, JSON.stringify(state));
  } catch {
    // best-effort
  }
}

export async function patchWidgetState(
  patch: Partial<WidgetState>,
): Promise<WidgetState> {
  const current = await readWidgetState();
  const next = { ...current, ...patch };
  await writeWidgetState(next);
  return next;
}
