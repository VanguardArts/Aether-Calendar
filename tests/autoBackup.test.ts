import { beforeEach, expect, it, vi } from "vitest";

import { openBackup } from "@/lib/core/crypto";

const h = vi.hoisted(() => ({ files: new Map<string, string>(), secure: new Map<string, string>(), plain: new Map<string, string>(), text: "one", slow: 0 }));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => h.plain.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.plain.set(k, v),
    removeItem: async (k: string) => void h.plain.delete(k),
  },
}));
vi.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k: string) => h.secure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void h.secure.set(k, v),
  deleteItemAsync: async (k: string) => void h.secure.delete(k),
}));
vi.mock("expo-file-system", () => {
  class File {
    constructor(public name: string) {}
    write(s: string) { h.files.set(this.name, s); }
    async text() { await new Promise((r) => setTimeout(r, h.slow)); return h.files.get(this.name)!; }
    delete() { h.files.delete(this.name); }
  }
  class Directory {
    list() { return [...h.files.keys()].map((n) => new File(n)); }
    createFile(n: string) { h.files.set(n, ""); return new File(n); }
  }
  return { File, Directory };
});
vi.mock("@/lib/data/privateStore", () => ({ randomBytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)) }));
vi.mock("@/lib/data/transfer", () => ({ backupText: async () => ({ text: h.text, empty: !h.text }) }));

import { readAutoBackup, runAutoBackup, startAutoBackup, stopAutoBackup } from "@/lib/data/autoBackup";

const place = { uri: "content://x", folder: "Docs" };
const newest = () => h.files.get([...h.files.keys()].filter((n) => n.startsWith("aether-auto-")).sort().at(-1)!)!;
beforeEach(() => {
  h.files.clear(); h.secure.clear(); h.plain.clear();
  Object.assign(h, { text: "one", slow: 0 });
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 5, 8) });
});
const later = (hours: number) => vi.setSystemTime(Date.now() + hours * 3600000);

it("backs up at most once a day, and only changes", async () => {
  expect(await startAutoBackup("first passphrase", place)).toBe(true);
  h.text = "two";
  expect(await runAutoBackup()).toBe("nothing");
  later(24);
  expect(await runAutoBackup()).toBe("saved");
  expect(await openBackup(newest(), "first passphrase")).toBe("two");
  later(24);
  expect(await runAutoBackup()).toBe("nothing");
});

it("keeps the last ten and never touches other files", async () => {
  h.files.set("holiday.jpg", "x");
  h.files.set("my.aetherbackup", "x");
  await startAutoBackup("first passphrase", place);
  for (let i = 0; i < 12; i++) { later(24); h.text = `v${i}`; await runAutoBackup(); }
  expect([...h.files.keys()].filter((n) => n.startsWith("aether-auto-"))).toHaveLength(10);
  expect(h.files.has("holiday.jpg") && h.files.has("my.aetherbackup")).toBe(true);
  expect(await openBackup(newest(), "first passphrase")).toBe("v11");
});

it("a change of passphrase during a backup wins", async () => {
  await startAutoBackup("first passphrase", place);
  later(24); h.text = "two"; h.slow = 50;
  const busy = runAutoBackup();
  await Promise.resolve();
  const change = startAutoBackup("second passphrase", { uri: "content://y", folder: "Other" });
  later(1);
  await Promise.all([busy, change]);
  later(24); h.text = "three";
  expect(await runAutoBackup()).toBe("saved");
  expect(await openBackup(newest(), "second passphrase")).toBe("three");
  expect((await readAutoBackup())?.folder).toBe("Other");
});

it("stays off when turned off during a backup", async () => {
  await startAutoBackup("first passphrase", place);
  later(24); h.text = "two"; h.slow = 50;
  const busy = runAutoBackup();
  await Promise.all([busy, stopAutoBackup()]);
  expect(await readAutoBackup()).toBeNull();
  expect(h.secure.size).toBe(0);
});
