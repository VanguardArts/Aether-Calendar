/** Finds what can be tapped in an event's place and notes. Pure text work; nothing is fetched. */
export interface Piece {
  text: string;
  url?: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** Google and Outlook write notes as HTML. Turn that into plain text, keeping link addresses. */
export function plainText(s: string): string {
  if (!/<\/?(?:a|b|br|div|html|i|li|ol|p|span|strong|u|ul)\b[^>]*>/i.test(s)) return s;
  return s
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<a\b[^>]*?href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, url: string, inner: string) => {
      const label = inner.replace(/<[^>]*>/g, "").trim();
      return !label || label === url || !/^https?:/i.test(url) ? label || url : `${label} (${url})`;
    })
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<br\b[^>]*>|<\/(?:p|div|ul|ol)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#39|\w+);/g, (all, name: string) => ENTITIES[name] ?? all)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// A web address, an email address, or a phone number that starts with + or 0.
const FIND = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+\.[^\s<>"]+)|([^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[a-z]{2,})|((?<![\d\w/.-])(?:\+|0)[\d ()/.-]{6,}\d(?![\w/-]))/gi;

const DATE = /^\d{1,2}[./ -]\d{1,2}[./ -]\d{2,4}$/;

/** Sentences end with characters that are also allowed in addresses. */
function trimUrl(u: string): string {
  let s = u.replace(/[.,;:!?'"»”]+$/, "");
  while (s.endsWith(")") && s.split("(").length < s.split(")").length) s = s.slice(0, -1).replace(/[.,;:!?]+$/, "");
  return s;
}

export function linkify(s: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of s.matchAll(FIND)) {
    const text = m[1] ? trimUrl(m[0]) : m[0].replace(/\.+$/, "");
    const digits = m[0].replace(/\D/g, "").length;
    if (m[3] && (digits < 7 || digits > 15 || DATE.test(m[3]))) continue;
    const url = m[1] ? (/^www\./i.test(text) ? `https://${text}` : text) : m[2] ? `mailto:${text}` : `tel:${text.replace(/[^\d+]/g, "")}`;
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text, url });
    last = m.index + text.length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

const CALLS = /^https:\/\/(?:[\w-]+\.)*(?:zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|meet\.jit\.si|whereby\.com|gotomeeting\.com|bluejeans\.com)\//i;
const WEB = /^https?:\/\//i;

/** The video call of an event, wherever the sender wrote it down. */
export function callLink(e: { link?: string; location?: string; notes?: string }): string | undefined {
  const urls = [e.link, e.location, e.notes].flatMap((s) => (s ? linkify(plainText(s)).map((p) => p.url ?? "") : []));
  return urls.find((u) => CALLS.test(u));
}
export const isWebLink = (s?: string): s is string => !!s && WEB.test(s);
