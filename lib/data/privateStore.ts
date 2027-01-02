import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { bytesToHex, hexToBytes, open, seal } from "../core/crypto";
import { upgradeDoc } from "../core/ics";
import { emptyDoc, parseDoc, type StoreDoc } from "../core/store";

/**
 * Keeps the private store on disk. On phones the file is encrypted with a key
 * held by the Android Keystore or iOS Keychain. Browsers have no such place,
 * so the web preview stores plain text and says so in its settings.
 */
const KEY = "aether.store.key";
const FILE = "aether.store";
const WEB_KEY = "aether.store.v1";

let doc: StoreDoc | null = null;
let loading: Promise<StoreDoc> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let damaged = false;
const listeners = new Set<() => void>();

export const randomBytes = (n: number) => Crypto.getRandomBytes(n);
export const newId = () => Crypto.randomUUID();
/** True when an unreadable store was set aside at startup. */
export const wasDamaged = () => damaged;

const secureOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

async function key(create: boolean): Promise<Uint8Array | null> {
  const saved = await SecureStore.getItemAsync(KEY, secureOptions);
  if (saved) return hexToBytes(saved);
  if (!create) return null;
  const fresh = randomBytes(32);
  await SecureStore.setItemAsync(KEY, bytesToHex(fresh), secureOptions);
  return fresh;
}

async function read(): Promise<StoreDoc> {
  if (Platform.OS === "web") {
    const raw = await AsyncStorage.getItem(WEB_KEY);
    return raw ? parseDoc(raw) : emptyDoc();
  }
  // A half-written replacement is ignored; the previous file is still whole.
  const file = new File(Paths.document, FILE);
  if (!file.exists) return emptyDoc();
  const k = await key(false); // throws if the keystore is unavailable: do not guess
  try {
    if (!k) throw new Error("The key is missing");
    return upgradeDoc(parseDoc(open(await file.text(), k)));
  } catch (e) {
    console.warn("The private store could not be opened", e);
    file.move(new File(Paths.document, `${FILE}.damaged-${Date.now()}`));
    damaged = true;
    return emptyDoc();
  }
}

async function write(next: StoreDoc) {
  if (Platform.OS === "web") return AsyncStorage.setItem(WEB_KEY, JSON.stringify(next));
  const text = seal(JSON.stringify(next), (await key(true))!, randomBytes);
  const temp = new File(Paths.document, `${FILE}.new`);
  if (temp.exists) temp.delete();
  temp.create();
  temp.write(text);
  const old = new File(Paths.document, FILE);
  const previous = new File(Paths.document, `${FILE}.old`);
  if (previous.exists) previous.delete();
  if (old.exists) old.move(previous);
  temp.move(new File(Paths.document, FILE));
}

/** If the app stopped between the two moves above, finish the job. */
function recover() {
  if (Platform.OS === "web") return;
  const file = new File(Paths.document, FILE);
  if (file.exists) return;
  for (const name of [`${FILE}.new`, `${FILE}.old`]) {
    const f = new File(Paths.document, name);
    if (f.exists && (f.size ?? 0) > 0) return f.move(new File(Paths.document, FILE));
  }
}

export async function loadStore(): Promise<StoreDoc> {
  if (doc) return doc;
  loading ??= (async () => {
    recover();
    return read();
  })();
  try {
    doc ??= await loading;
    return doc;
  } finally {
    loading = null;
  }
}

/** Changes run one at a time, and are only visible once safely on disk. */
export function updateStore(fn: (doc: StoreDoc) => StoreDoc): Promise<void> {
  const run = queue.then(async () => {
    const current = await loadStore();
    const next = fn(current);
    if (next === current) return;
    await write(next);
    doc = next;
    listeners.forEach((l) => l());
  });
  queue = run.catch(() => {});
  return run;
}

export function onStoreChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

const passwordKey = (accountId: string) => `aether.caldav.${accountId}`;
export async function savePassword(accountId: string, password: string) {
  if (Platform.OS === "web") throw new Error("Not available in the browser");
  await SecureStore.setItemAsync(passwordKey(accountId), password, secureOptions);
}
export const loadPassword = (accountId: string) =>
  Platform.OS === "web" ? Promise.resolve(null) : SecureStore.getItemAsync(passwordKey(accountId), secureOptions);
export async function deletePassword(accountId: string) {
  if (Platform.OS !== "web") await SecureStore.deleteItemAsync(passwordKey(accountId), secureOptions);
}
