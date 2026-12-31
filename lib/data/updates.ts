import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

import { findUpdate, isNewer, type Release } from "../core/updates";

/** Only the Android app is downloaded from GitHub. */
export const canCheckUpdates = Platform.OS === "android";
export const currentVersion = Constants.expoConfig?.version ?? "0.0.0";

const KEY = "aether.updates.v1";
const EVERY_MS = 24 * 3600_000;
const RETRY_MS = 3600_000;

interface Saved {
  checked: number;
  found: Release | null;
  /** The version that was already announced. */
  announced?: string;
}
export interface UpdateState {
  status: "idle" | "checking" | "current" | "failed";
  found: Release | null;
}

let state: UpdateState = { status: "idle", found: null };
let lastTry = 0;
const listeners = new Set<() => void>();
const set = (next: UpdateState) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const useUpdateState = () => useSyncExternalStore(subscribe, () => state, () => state);

async function read(): Promise<Saved> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "") as Saved;
    // After an update, what was found before is what is running now.
    return { ...saved, found: saved.found && isNewer(saved.found.version, currentVersion) ? saved.found : null };
  } catch {
    return { checked: 0, found: null };
  }
}
const write = (s: Saved) => AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});

export async function checkNow(): Promise<void> {
  if (state.status === "checking") return;
  set({ ...state, status: "checking" });
  try {
    const found = await findUpdate(currentVersion);
    await write({ ...(await read()), checked: Date.now(), found });
    set({ status: found ? "idle" : "current", found });
  } catch {
    set({ ...state, status: "failed" });
  }
}

/** At most once a day. Returns a version that has not been announced yet. */
export async function checkQuietly(): Promise<string | null> {
  const saved = await read();
  const now = Date.now();
  // A clock that was set back must not stop the checks.
  const due = now - saved.checked > EVERY_MS || saved.checked > now;
  if (due && now - lastTry > RETRY_MS) {
    lastTry = now;
    await checkNow();
    if (state.status === "failed") set({ ...state, status: "idle" });
  } else if (saved.found && !state.found) set({ ...state, found: saved.found });
  const version = state.found?.version;
  if (!version) return null;
  const latest = await read();
  if (latest.announced === version) return null;
  await write({ ...latest, announced: version });
  return version;
}
