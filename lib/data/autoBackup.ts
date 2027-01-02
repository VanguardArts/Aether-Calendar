import AsyncStorage from "@react-native-async-storage/async-storage";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { Directory, File } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { backupKey, bytesToHex, hexToBytes, openBackupWithKey, sealBackup } from "../core/crypto";
import { localDateToWall } from "../core/tz";
import { randomBytes } from "./privateStore";
import { backupText } from "./transfer";

/**
 * Writes an encrypted backup to a folder you choose, at most once a day and
 * only when something changed. The passphrase itself is never stored: only the
 * key made from it, in the Android Keystore.
 */
export interface AutoBackup {
  uri: string;
  folder: string;
  /** When a backup was last written, and a fingerprint of what was in it. */
  lastAt?: number;
  lastPrint?: string;
  checkedAt?: number;
  failed?: boolean;
}

// iOS does not let an app keep access to a folder outside its own.
export const canAutoBackup = Platform.OS === "android";
const STATE = "aether.autobackup.v1";
const KEY = "aether.autobackup.key";
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const EVERY_MS = 20 * 3600000;
const KEEP = 10;
const OURS = /^aether-auto-[\d-]+\.aetherbackup$/;

export async function readAutoBackup(): Promise<AutoBackup | null> {
  if (!canAutoBackup) return null;
  try {
    return JSON.parse((await AsyncStorage.getItem(STATE)) ?? "null") as AutoBackup | null;
  } catch {
    return null;
  }
}
const write = (s: AutoBackup) => AsyncStorage.setItem(STATE, JSON.stringify(s));

/** Null when no folder was chosen. */
export async function pickBackupFolder(): Promise<{ uri: string; folder: string } | null> {
  try {
    const { uri } = await Directory.pickDirectoryAsync();
    const id = decodeURIComponent(uri.split("/tree/").pop() ?? uri);
    return { uri, folder: id.split("/document/")[0].split(":").pop()?.replace(/\/+$/, "") || id };
  } catch (e) {
    console.warn("No folder", e);
    return null;
  }
}

/** One at a time: a backup that is being written must not bring back settings that have just changed. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const p = queue.then(job);
  queue = p.catch(() => undefined);
  return p;
}

export const startAutoBackup = (passphrase: string, place: { uri: string; folder: string }): Promise<boolean> =>
  inTurn(async () => {
    const { salt, key } = await backupKey(passphrase, randomBytes);
    // Kept together: with another salt, the passphrase would not open the backups.
    await SecureStore.setItemAsync(KEY, `${salt}:${bytesToHex(key)}`, OPTIONS);
    await write(place);
    return (await run(true)) === "saved";
  });

export const stopAutoBackup = (): Promise<void> =>
  inTurn(async () => {
    await AsyncStorage.removeItem(STATE);
    await SecureStore.deleteItemAsync(KEY, OPTIONS);
  });

/** Safe to call often. */
export const runAutoBackup = (force = false) => inTurn(() => run(force));

async function run(force: boolean): Promise<"saved" | "nothing" | "failed"> {
  const s = await readAutoBackup();
  if (!s) return "nothing";
  const now = Date.now();
  if (!force && !s.failed && Math.abs(now - (s.checkedAt ?? 0)) < EVERY_MS) return "nothing";
  try {
    const stored = await SecureStore.getItemAsync(KEY, OPTIONS);
    if (!stored) throw new Error("The key is missing");
    const [salt, hex] = stored.split(":");
    const key = hexToBytes(hex);
    const { text, empty } = await backupText();
    const folder = new Directory(s.uri);
    const ours = () => folder.list().filter((f): f is File => f instanceof File && OURS.test(f.name));
    const before = ours(); // also proves that the folder is still there
    const print = bytesToHex(sha256(utf8ToBytes(stored + text))).slice(0, 32);
    if (!force && (empty || (print === s.lastPrint && before.length > 0))) {
      await write({ ...s, checkedAt: now, failed: false });
      return "nothing";
    }
    const name = `aether-auto-${localDateToWall(new Date(now)).replace("T", "-").replace(/:/g, "")}.aetherbackup`;
    const file = folder.createFile(name, "application/octet-stream");
    file.write(sealBackup(text, salt, key, randomBytes));
    // A backup that cannot be read back is worse than none.
    if (openBackupWithKey(await file.text(), key) !== text) throw new Error("The backup is damaged");
    // The names sort by date. Only files made here are ever removed.
    for (const old of ours().sort((a, b) => b.name.localeCompare(a.name)).slice(KEEP)) old.delete();
    await write({ ...s, lastAt: now, checkedAt: now, lastPrint: print, failed: false });
    return "saved";
  } catch (e) {
    console.warn("Automatic backup failed", e);
    await write({ ...s, failed: true });
    return "failed";
  }
}
