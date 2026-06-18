/**
 * AsyncStorage-backed bridge between the app and the home-screen widgets.
 *
 * Safe to import on every platform: it only touches AsyncStorage and never
 * pulls in native widget code. The Android headless task and the app both read
 * and write through these helpers.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  DEFAULT_WIDGET_STATE,
  WIDGET_EVENTS_KEY,
  WIDGET_STATE_KEY,
  type WidgetEvent,
  type WidgetState,
} from "./widgetTypes";

export async function readWidgetEvents(): Promise<WidgetEvent[]> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WidgetEvent[]) : [];
  } catch {
    return [];
  }
}

export async function writeWidgetEvents(events: WidgetEvent[]): Promise<void> {
  try {
    await AsyncStorage.setItem(WIDGET_EVENTS_KEY, JSON.stringify(events));
  } catch {
    // best-effort; widgets simply show stale/empty data on failure
  }
}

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
