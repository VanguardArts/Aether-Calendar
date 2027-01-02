import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export type RandomBytes = (n: number) => Uint8Array;
export { bytesToHex, hexToBytes };

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function toBase64(b: Uint8Array): string {
  const out: string[] = [];
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out.push(
      B64[n >> 18] + B64[(n >> 12) & 63] +
        (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") +
        (i + 2 < b.length ? B64[n & 63] : "="),
    );
  }
  return out.join("");
}

export function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const v = [0, 1, 2, 3].map((k) => (clean[i + k] ? B64.indexOf(clean[i + k]) : 0));
    const n = (v[0] << 18) | (v[1] << 12) | (v[2] << 6) | v[3];
    if (o < out.length) out[o++] = n >> 16;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

const decoder = new TextDecoder();
const STORE_AAD = utf8ToBytes("aether-store-v1");

/** Encrypt text with a 32-byte key. Tampering is detected when opening. */
export function seal(text: string, key: Uint8Array, random: RandomBytes, aad = STORE_AAD): string {
  const nonce = random(24);
  const box = xchacha20poly1305(key, nonce, aad).encrypt(utf8ToBytes(text));
  const all = new Uint8Array(24 + box.length);
  all.set(nonce);
  all.set(box, 24);
  return toBase64(all);
}

export function open(sealed: string, key: Uint8Array, aad = STORE_AAD): string {
  const all = fromBase64(sealed);
  if (all.length < 40) throw new Error("Encrypted data is incomplete");
  return decoder.decode(
    xchacha20poly1305(key, all.subarray(0, 24), aad).decrypt(all.subarray(24)),
  );
}

// 32 MB of memory: slow to guess, but still bearable on a phone.
const SCRYPT = { N: 2 ** 15, r: 8, p: 1 };
export const MIN_PASSPHRASE = 10;

interface BackupFile {
  format: "aether-backup";
  version: 1;
  kdf: "scrypt";
  N: number;
  r: number;
  p: number;
  salt: string;
  data: string;
}

async function derive(passphrase: string, salt: Uint8Array, c = SCRYPT, onProgress?: (n: number) => void) {
  return scryptAsync(utf8ToBytes(passphrase.normalize("NFKC")), salt, { ...c, dkLen: 32, onProgress });
}

export async function createBackup(
  text: string,
  passphrase: string,
  random: RandomBytes,
  onProgress?: (n: number) => void,
): Promise<string> {
  const { salt, key } = await backupKey(passphrase, random, onProgress);
  return sealBackup(text, salt, key, random);
}

const BACKUP_AAD = utf8ToBytes("aether-backup-v1");

/** The slow step on its own, so that automatic backups need it only once. */
export async function backupKey(passphrase: string, random: RandomBytes, onProgress?: (n: number) => void): Promise<{ salt: string; key: Uint8Array }> {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error("Passphrase is too short");
  const salt = random(16);
  return { salt: toBase64(salt), key: await derive(passphrase, salt, SCRYPT, onProgress) };
}

export function sealBackup(text: string, salt: string, key: Uint8Array, random: RandomBytes): string {
  const file: BackupFile = { format: "aether-backup", version: 1, kdf: "scrypt", ...SCRYPT, salt, data: seal(text, key, random, BACKUP_AAD) };
  return JSON.stringify(file);
}
export const openBackupWithKey = (json: string, key: Uint8Array) => open((JSON.parse(json) as BackupFile).data, key, BACKUP_AAD);

export async function openBackup(
  json: string,
  passphrase: string,
  onProgress?: (n: number) => void,
): Promise<string> {
  const f = JSON.parse(json) as BackupFile;
  if (f.format !== "aether-backup" || f.version !== 1) throw new Error("Not an Aether backup");
  // The file is untrusted: do not let it ask for gigabytes of memory.
  if (!(f.N <= 2 ** 17 && f.r <= 8 && f.p <= 2)) throw new Error("Unsupported backup settings");
  const key = await derive(passphrase, fromBase64(f.salt), { N: f.N, r: f.r, p: f.p }, onProgress);
  return open(f.data, key, BACKUP_AAD);
}
