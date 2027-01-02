import { XMLParser } from "fast-xml-parser";
import { getDomain } from "tldts";

import { toBase64 } from "../core/crypto";

export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{
  status: number;
  url: string;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface Collection {
  url: string;
  title: string;
  color?: string;
  ctag?: string;
  readOnly: boolean;
  events: boolean;
  tasks: boolean;
}

export type CalDavErrorCode = "auth" | "insecure" | "notfound" | "network" | "server" | "host";
export class CalDavError extends Error {
  constructor(readonly code: CalDavErrorCode, message: string = code, readonly status = 0) {
    super(message);
  }
}

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  parseTagValue: false,
  trimValues: false,
  htmlEntities: true,
  isArray: (name) => ["response", "propstat", "comp", "privilege"].includes(name),
});

type Node = Record<string, any>;
const str = (n: unknown): string =>
  typeof n === "string" ? n : n && typeof n === "object" ? String((n as Node)["#text"] ?? "") : "";
const has = (n: unknown, key: string) => !!n && typeof n === "object" && key in (n as Node);

const NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:s="http://calendarserver.org/ns/" xmlns:a="http://apple.com/ns/ical/"';
const propfind = (props: string) => `<?xml version="1.0" encoding="utf-8"?><d:propfind ${NS}><d:prop>${props}</d:prop></d:propfind>`;
const escapeXml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

const isLocal = (host: string) => host === "localhost" || host === "127.0.0.1";
/** Who owns an address. Under "co.uk" or "github.io" every name has its own owner. */
const site = (host: string) => getDomain(host, { allowPrivateDomains: true }) ?? host;

export class CalDavClient {
  private readonly auth: string;
  private readonly home: URL;

  constructor(serverUrl: string, username: string, password: string, private readonly fetcher: Fetch) {
    const url = serverUrl.trim();
    this.home = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    this.auth = `Basic ${toBase64(new TextEncoder().encode(`${username}:${password}`))}`;
  }

  /** The password only ever goes over HTTPS, and only to the server's own site. */
  private check(raw: string, base: string | URL = this.home): string {
    const url = new URL(raw, base);
    if (url.protocol !== "https:" && !(isLocal(url.hostname) && isLocal(this.home.hostname))) {
      throw new CalDavError("insecure");
    }
    if (site(url.hostname) !== site(this.home.hostname)) throw new CalDavError("host", url.hostname);
    return url.toString();
  }

  private async request(method: string, rawUrl: string, headers: Record<string, string> = {}, body?: string) {
    const url = this.check(rawUrl);
    let res;
    try {
      res = await this.fetcher(url, {
        method,
        headers: {
          Authorization: this.auth,
          ...(body ? { "Content-Type": body.startsWith("<") ? "application/xml; charset=utf-8" : "text/calendar; charset=utf-8" } : {}),
          ...headers,
        },
        body,
      });
    } catch (e) {
      throw new CalDavError("network", e instanceof Error ? e.message : String(e));
    }
    if (res.url) this.check(res.url);
    if (res.status === 401 || (res.status === 403 && method === "PROPFIND")) throw new CalDavError("auth", "auth", res.status);
    return res;
  }

  private async multistatus(method: string, url: string, depth: "0" | "1", body: string) {
    const res = await this.request(method, url, { Depth: depth }, body);
    if (res.status === 404 || res.status === 405) throw new CalDavError("notfound", "notfound", res.status);
    if (res.status !== 207) throw new CalDavError("server", `HTTP ${res.status}`, res.status);
    const base = res.url || url;
    const root = parser.parse(await res.text())?.multistatus;
    return ((root?.response ?? []) as Node[]).map((r) => {
      const props: Node = {};
      for (const ps of (r.propstat ?? []) as Node[]) {
        if (/\s2\d\d\s/.test(`${str(ps.status)} `) && ps.prop && typeof ps.prop === "object") Object.assign(props, ps.prop);
      }
      return { url: this.check(str(r.href).trim(), base), status: str(r.status), props };
    });
  }

  private async property(url: string, xml: string, name: string): Promise<string | null> {
    const [r] = await this.multistatus("PROPFIND", url, "0", propfind(xml));
    const href = str(r?.props[name]?.href).trim();
    return href ? this.check(href, r.url) : null;
  }

  /** The account's own email addresses, to find it among an event's guests. */
  emails: string[] = [];

  private async readEmails(principal: string) {
    try {
      const [r] = await this.multistatus("PROPFIND", principal, "0", propfind("<c:calendar-user-address-set/>"));
      const set = r?.props["calendar-user-address-set"]?.href;
      this.emails = [set ?? []].flat().map((h) => str(h).trim()).filter((h) => /^mailto:/i.test(h)).map((h) => h.slice(7).toLowerCase());
    } catch (e) {
      if (e instanceof CalDavError && ["auth", "network"].includes(e.code)) throw e;
      // Not every server tells; the username may still be an address.
    }
  }

  async discover(): Promise<Collection[]> {
    const tries = [this.home.toString(), new URL("/.well-known/caldav", this.home).toString()];
    let last: unknown;
    for (const url of tries) {
      try {
        const principal = (await this.property(url, "<d:current-user-principal/>", "current-user-principal")) ?? url;
        const home = (await this.property(principal, "<c:calendar-home-set/>", "calendar-home-set")) ?? url;
        const found = await this.collections(home);
        if (found.length) {
          await this.readEmails(principal);
          return found;
        }
      } catch (e) {
        if (e instanceof CalDavError && ["auth", "insecure", "network"].includes(e.code)) throw e;
        last = e;
      }
    }
    throw last instanceof CalDavError ? last : new CalDavError("notfound");
  }

  private async collections(home: string): Promise<Collection[]> {
    const rows = await this.multistatus("PROPFIND", home, "1", propfind(
      "<d:resourcetype/><d:displayname/><a:calendar-color/><s:getctag/><c:supported-calendar-component-set/><d:current-user-privilege-set/>",
    ));
    return rows.filter((r) => has(r.props.resourcetype, "calendar")).map(({ url, props }) => {
      const comps = ((props["supported-calendar-component-set"]?.comp ?? []) as Node[]).map((c) => String(c["@name"]).toUpperCase());
      const privileges = (props["current-user-privilege-set"]?.privilege ?? null) as Node[] | null;
      const color = /^#[0-9a-f]{6}/i.exec(str(props["calendar-color"]).trim())?.[0];
      return {
        url,
        title: str(props.displayname).trim() || decodeURIComponent(url.replace(/\/$/, "").split("/").pop() ?? "Calendar"),
        color,
        ctag: str(props.getctag) || undefined,
        readOnly: !!privileges && !privileges.some((p) => ["write", "write-content", "all"].some((k) => has(p, k))),
        events: !comps.length || comps.includes("VEVENT"),
        tasks: comps.includes("VTODO"),
      };
    }).filter((c) => c.events || c.tasks);
  }

  /** Every resource in a calendar with its version. */
  async etags(calendarUrl: string): Promise<Map<string, string>> {
    const rows = await this.multistatus("PROPFIND", calendarUrl, "1", propfind("<d:getetag/><d:resourcetype/>"));
    return new Map(
      rows.filter((r) => !has(r.props.resourcetype, "collection") && str(r.props.getetag)).map((r) => [r.url, str(r.props.getetag)]),
    );
  }

  async fetchMany(calendarUrl: string, urls: string[]): Promise<{ url: string; etag: string; data: string }[]> {
    const out: { url: string; etag: string; data: string }[] = [];
    for (let i = 0; i < urls.length; i += 50) {
      const hrefs = urls.slice(i, i + 50).map((u) => `<d:href>${escapeXml(new URL(u).pathname)}</d:href>`).join("");
      const rows = await this.multistatus("REPORT", calendarUrl, "1",
        `<?xml version="1.0" encoding="utf-8"?><c:calendar-multiget ${NS}><d:prop><d:getetag/><c:calendar-data/></d:prop>${hrefs}</c:calendar-multiget>`);
      for (const r of rows) {
        const data = str(r.props["calendar-data"]);
        if (data) out.push({ url: r.url, etag: str(r.props.getetag), data });
      }
    }
    return out;
  }

  /** Returns "conflict" when the server's copy changed since `etag`. */
  async put(url: string, data: string, etag?: string): Promise<{ etag?: string } | "conflict"> {
    const res = await this.request("PUT", url, etag ? { "If-Match": etag } : { "If-None-Match": "*" }, data);
    if (res.status === 412) return "conflict";
    if (res.status < 200 || res.status >= 300) throw new CalDavError("server", `HTTP ${res.status}`, res.status);
    return { etag: res.headers.get("etag") ?? undefined };
  }

  async remove(url: string, etag?: string): Promise<"ok" | "conflict"> {
    const res = await this.request("DELETE", url, etag ? { "If-Match": etag } : {});
    if (res.status === 412) return "conflict";
    if (res.status === 404 || res.status === 410 || (res.status >= 200 && res.status < 300)) return "ok";
    throw new CalDavError("server", `HTTP ${res.status}`, res.status);
  }
}
