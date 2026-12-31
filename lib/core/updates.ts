/** Finds out whether a newer version is on GitHub. It never downloads or installs anything. */
const REPO = "VanguardArts/Aether-Calendar";
const LATEST = `https://api.github.com/repos/${REPO}/releases/latest`;
const TIMEOUT_MS = 15_000;
const NOTES_MAX = 400;

export interface Release {
  version: string;
  notes: string;
}

const parts = (v: string) => /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(v)?.slice(1).map(Number) ?? null;

export function isNewer(version: string, than: string): boolean {
  const a = parts(version), b = parts(than);
  if (!a || !b) return false;
  const i = a.findIndex((n, k) => n !== b[k]);
  return i >= 0 && a[i] > b[i];
}

/** Built here, so that a changed answer can never send anyone to another site. */
export const releasePage = (version: string) => `https://github.com/${REPO}/releases/tag/v${version}`;

/** The list of changes as plain text, without the introduction above it. */
export function plainNotes(markdown: string): string {
  const text = markdown.replace(/\r/g, "");
  const start = text.search(/^#{2,3} /m);
  const plain = text
    .slice(Math.max(start, 0))
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#+ +/gm, "")
    .replace(/^[-*] +/gm, "• ")
    .replace(/\n {2,}(?=\S)/g, " ")
    .replace(/\*\*|`/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (plain.length <= NOTES_MAX) return plain;
  const cut = plain.slice(0, NOTES_MAX);
  // Stop after a whole line if there is one.
  return cut.includes("\n•") ? `${cut.slice(0, cut.lastIndexOf("\n")).trimEnd()}\n…` : `${cut.replace(/\s+\S*$/, "")}…`;
}

/** The latest release if it is newer than `current`, or null. Throws when GitHub cannot be asked. */
export async function findUpdate(current: string, fetcher: typeof fetch = fetch): Promise<Release | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const res = await fetcher(LATEST, { headers: { Accept: "application/vnd.github+json" }, credentials: "omit", signal: stop.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const r = (await res.json()) as { tag_name?: unknown; body?: unknown; assets?: { name?: unknown }[] };
    const tag = parts(String(r.tag_name));
    if (!tag) throw new Error("Unexpected answer");
    const version = tag.join(".");
    // A release without a file for Android is no use here.
    if (!isNewer(version, current) || !r.assets?.some((a) => String(a.name).endsWith(".apk"))) return null;
    return { version, notes: plainNotes(typeof r.body === "string" ? r.body : "") };
  } finally {
    clearTimeout(timer);
  }
}
