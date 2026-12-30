import * as chrono from "chrono-node";

import { WEEKDAYS } from "./rrule";
import { localDateToWall, localDay } from "./tz";

export type Lang = "en" | "ro" | "de" | "es" | "fr";

export interface QuickAdd {
  title: string;
  location?: string;
  allDay: boolean;
  start: string;
  end: string; // exclusive for all-day
  rrule: string | null;
}

/** Romanian has no parser, so its date words are read through English. */
const RO: [RegExp, string][] = [
  [/\bpoim[âa]ine\b/gi, "in 2 days"], [/\bm[âa]ine\b/gi, "tomorrow"], [/\bast[ăa]zi\b|\bazi\b/gi, "today"],
  [/\bieri\b/gi, "yesterday"], [/\bluni\b/gi, "monday"], [/\bmar[țţt]i\b/gi, "tuesday"], [/\bmiercuri\b/gi, "wednesday"],
  [/\bjoi\b/gi, "thursday"], [/\bvineri\b/gi, "friday"], [/\bs[âa]mb[ăa]t[ăa]\b/gi, "saturday"], [/\bduminic[ăa]\b/gi, "sunday"],
  [/\bianuarie\b/gi, "january"], [/\bfebruarie\b/gi, "february"], [/\bmartie\b/gi, "march"], [/\baprilie\b/gi, "april"],
  [/\bmai\b(?=\s|$)/gi, "may"], [/\biunie\b/gi, "june"], [/\biulie\b/gi, "july"], [/\bseptembrie\b/gi, "september"],
  [/\boctombrie\b/gi, "october"], [/\bnoiembrie\b/gi, "november"], [/\bdecembrie\b/gi, "december"],
  [/\b(?:la )?ora (\d{1,2})\b/gi, "at $1"], [/\bla (\d{1,2}(?::\d\d)?)\b/gi, "at $1"],
  [/\b(?:[îi]n fiecare|fiecare)\b/gi, "every"], [/\bzilnic\b/gi, "every day"], [/\bs[ăa]pt[ăa]m[âa]nal\b/gi, "every week"],
  [/\bevery zi\b/gi, "every day"], [/\bevery s[ăa]pt[ăa]m[âa]n[ăa]\b/gi, "every week"], [/\bevery lun[ăa]\b/gi, "every month"], [/\bevery an\b/gi, "every year"],
];

const PARSERS: Record<Lang, chrono.Chrono> = {
  en: chrono.casual, ro: chrono.en.GB, de: chrono.de.casual, es: chrono.es.casual, fr: chrono.fr.casual,
};

const EVERY: Record<Lang, [RegExp, string][]> = {
  en: [[/\b(?:every ?day|daily)\b/i, "DAILY"], [/\b(?:every week|weekly)\b/i, "WEEKLY"], [/\b(?:every month|monthly)\b/i, "MONTHLY"], [/\b(?:every year|yearly|annually)\b/i, "YEARLY"], [/\bevery weekday\b/i, "WEEKDAYS"]],
  ro: [],
  de: [[/\b(?:jeden tag|täglich)\b/i, "DAILY"], [/\b(?:jede woche|wöchentlich)\b/i, "WEEKLY"], [/\b(?:jeden monat|monatlich)\b/i, "MONTHLY"], [/\b(?:jedes jahr|jährlich)\b/i, "YEARLY"]],
  es: [[/\b(?:cada día|cada dia|todos los días|diariamente)\b/i, "DAILY"], [/\b(?:cada semana|semanalmente)\b/i, "WEEKLY"], [/\b(?:cada mes|mensualmente)\b/i, "MONTHLY"], [/\b(?:cada año|anualmente)\b/i, "YEARLY"]],
  fr: [[/\b(?:chaque jour|tous les jours)\b/i, "DAILY"], [/\b(?:chaque semaine|toutes les semaines)\b/i, "WEEKLY"], [/\b(?:chaque mois|tous les mois)\b/i, "MONTHLY"], [/\b(?:chaque année|tous les ans)\b/i, "YEARLY"]],
};
/** "every monday": drop the word, keep the weekday for the date parser. */
const EVERY_WEEKDAY: Record<Lang, RegExp> = {
  en: /\bevery (?=(?:mon|tues|wednes|thurs|fri|satur|sun)day)/i,
  ro: /\bevery (?=(?:mon|tues|wednes|thurs|fri|satur|sun)day)/i,
  de: /\bjeden (?=(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch)/i,
  es: /\b(?:cada|todos los) (?=lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo)/i,
  fr: /\b(?:chaque|tous les) (?=lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)/i,
};
const PLACE: Record<Lang, RegExp> = {
  en: /\s(?:at|in)\s+(\p{Lu}[^,]*)$/u, ro: /\s(?:la|în|in|at)\s+(\p{Lu}[^,]*)$/u, de: /\s(?:im|in|bei|am)\s+(\p{Lu}[^,]*)$/u,
  es: /\sen\s+(\p{Lu}[^,]*)$/u, fr: /\s(?:à|au|chez)\s+(\p{Lu}[^,]*)$/u,
};

const translate = (text: string, lang: Lang) =>
  lang === "ro" ? RO.reduce((t, [re, to]) => t.replace(re, to), text) : text;

/**
 * Turn "Lunch with Sam tomorrow 1pm at Cafe Lumen" into an event. Words like
 * "tomorrow" count from `now`; without any date it goes to `day`.
 */
export function parseQuickAdd(input: string, lang: Lang, now = new Date(), day = now, minutes = 60): QuickAdd | null {
  let text = translate(input.trim(), lang);
  if (!text) return null;
  let rrule: string | null = null;
  let weekly = false;
  for (const [re, freq] of EVERY[lang === "ro" ? "en" : lang]) {
    if (!re.test(text)) continue;
    text = text.replace(re, " ");
    rrule = freq === "WEEKDAYS" ? "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" : `FREQ=${freq}`;
    break;
  }
  if (!rrule && EVERY_WEEKDAY[lang].test(text)) {
    text = text.replace(EVERY_WEEKDAY[lang], "");
    weekly = true;
  }
  let location: string | undefined;
  const tagged = /\s@\s*([^@]+)$/.exec(text);
  if (tagged) {
    location = tagged[1].trim();
    text = text.slice(0, tagged.index);
  }

  const hit = PARSERS[lang].parse(text, now, { forwardDate: true })[0];
  if (hit) text = `${text.slice(0, hit.index)} ${text.slice(hit.index + hit.text.length)}`;
  text = text.replace(/\s+/g, " ").trim();
  if (!location) {
    const place = PLACE[lang].exec(` ${text}`);
    if (place && place.index > 0) {
      location = place[1].trim();
      text = ` ${text}`.slice(0, place.index).trim();
    }
  }
  const title = text.replace(/^[\s,–-]+|[\s,–-]+$/g, "") || input.trim();
  const start = hit ? hit.start.date() : new Date(day);
  const dated = !!hit && (["day", "weekday", "month"] as const).some((c) => hit.start.isCertain(c));
  const length = hit?.end ? hit.end.date().getTime() - start.getTime() : 0;
  if (!dated && !weekly && day.toDateString() !== now.toDateString()) start.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
  const allDay = !hit?.start.isCertain("hour");
  if (weekly) rrule = `FREQ=WEEKLY;BYDAY=${WEEKDAYS[start.getDay()]}`;
  if (allDay) {
    const last = new Date(start.getTime() + length);
    last.setDate(last.getDate() + 1);
    return { title, location, allDay, start: localDay(start), end: localDay(last), rrule };
  }
  const end = new Date(start.getTime() + (length > 0 ? length : minutes * 60000));
  return { title, location, allDay, start: localDateToWall(start), end: localDateToWall(end), rrule };
}

/** A date to jump to, only when the whole query is a date. */
export function parseDateQuery(input: string, lang: Lang, now = new Date()): Date | null {
  const q = translate(input.trim(), lang);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(q);
  if (iso) {
    const d = new Date(+iso[1], +iso[2] - 1, +iso[3]);
    return d.getMonth() === +iso[2] - 1 ? d : null;
  }
  const hit = PARSERS[lang].parse(q, now, { forwardDate: true })[0];
  if (!hit || hit.text.length < q.length - 1) return null;
  const s = hit.start;
  if (!s.isCertain("day") && !s.isCertain("weekday") && !s.isCertain("month")) return null;
  const d = s.date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
