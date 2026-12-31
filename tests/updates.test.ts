import { describe, expect, it } from "vitest";
import { findUpdate, isNewer, plainNotes, releasePage } from "@/lib/core/updates";

const answer = (body: unknown, status = 200) => {
  const calls: [string, RequestInit][] = [];
  const f = (async (u: string, i: RequestInit) => (calls.push([u, i]), new Response(JSON.stringify(body), { status }))) as unknown as typeof fetch;
  return { f, calls };
};
const release = (tag_name: string, extra = {}) => ({ tag_name, body: "Hi\n\n### Fixed\n\n- A bug", assets: [{ name: "aether-calendar.apk" }], ...extra });

describe("updates", () => {
  it("compares versions as numbers", () => {
    expect(isNewer("1.0.1", "1.0.0")).toBe(true);
    expect(isNewer("1.0.10", "1.0.9")).toBe(true);
    expect(isNewer("2.0.0", "1.9.9")).toBe(true);
    for (const [a, b] of [["1.0.0", "1.0.0"], ["1.0.9", "1.0.10"], ["1.9.9", "2.0.0"], ["1.0", "0.9.0"], ["2.0.0-beta", "1.0.0"], ["", "1.0.0"]]) {
      expect(isNewer(a, b)).toBe(false);
    }
  });
  it("finds a newer release and asks only GitHub, without cookies", async () => {
    const { f, calls } = answer(release("v1.0.1"));
    expect(await findUpdate("1.0.0", f)).toEqual({ version: "1.0.1", notes: "Fixed\n\n• A bug" });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe("https://api.github.com/repos/VanguardArts/Aether-Calendar/releases/latest");
    expect(calls[0][1].credentials).toBe("omit");
  });
  it("ignores the same, older and unusable releases", async () => {
    for (const r of [release("v1.0.1"), release("v1.0.0"), release("v9.0.0", { assets: [] })]) expect(await findUpdate("1.0.1", answer(r).f)).toBeNull();
  });
  it("fails on odd answers instead of trusting them", async () => {
    for (const [b, s] of [[{}, 200], [release("v1.0.1/../../evil"), 200], [release("v2.0.0"), 403]] as const) {
      await expect(findUpdate("1.0.0", answer(b, s).f)).rejects.toThrow();
    }
  });
  it("opens our own page only", () => {
    expect(releasePage("1.0.1")).toBe("https://github.com/VanguardArts/Aether-Calendar/releases/tag/v1.0.1");
  });
  it("turns release notes into short plain text", () => {
    expect(plainNotes("Intro\n\n### Fixed\r\n\r\n- **One** `two`\n  three\n- [Four](https://x.y)")).toBe("Fixed\n\n• One two three\n• Four");
    expect(plainNotes("Only text")).toBe("Only text");
    const long = plainNotes(`### A\n\n${"word ".repeat(400)}`);
    expect(long.length).toBeLessThanOrEqual(402);
    expect(long.endsWith("word…")).toBe(true);
    expect(plainNotes(`### A\n\n${"- One change here\n".repeat(60)}`)).toMatch(/• One change here\n…$/);
  });
});
