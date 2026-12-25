import type { Entry, WorkspaceState } from "./types";

/**
 * Is this decision true right now?
 *
 * "Sessions stay in Redis until March." "From Q3 we only support Node 24."
 * People write down when a decision applies, and memory used to ignore it: an
 * expired decision read as current, and a replacement planned for April
 * retired the old one the day it was typed. The log keeps when something was
 * *recorded*. This reads when it *applies*, and every reader asks `standing`
 * before calling a decision current.
 *
 * Checked when a memory is read, not when it's written, which is the step
 * agent-memory systems were found to miss (Shen, Toyoda & Leung, "Revoked but
 * Still Authoritative", 2026). Nothing is stored: the window is derived from
 * the words, so the log stays the only source and old entries get it too.
 *
 * It only acts on a date it can name. "For now" and "by Friday" (a deadline)
 * say nothing about when a decision stops being true. Measured in
 * bench/validity.
 */
export interface Window {
  /** First moment it applies, ISO. Missing: from when it was written. */
  from?: string;
  /** First moment it no longer applies, ISO. Missing: open-ended. */
  until?: string;
  /** The words it was read from, so the screen can show why. */
  said: string[];
}

export type Standing =
  /** `until`: when it stops, by its own words or because `by` takes over then. */
  | { now: "holds"; until?: string; by?: string }
  | { now: "later"; from: string }
  | { now: "ended"; at: string }
  | { now: "replaced"; by: string }
  /** Proposed or unresolved: never in force. */
  | { now: "open" };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAY = `(?:${DAYS.join("|")})`;
const YEAR = "(?:20\\d\\d)";
const ORD = "(?:st|nd|rd|th)?";
const PERIOD = "(?:week|month|quarter|year)";
/** Longest first, so "15 March 2027" isn't read as "March". */
const DATE = [
  `${YEAR}-\\d\\d-\\d\\d`,
  `\\d{1,2}${ORD}(?: of)? ${MONTH}(?:,? ${YEAR})?`, `${MONTH} \\d{1,2}${ORD}\\b(?!:\\d)(?:,? ${YEAR})?`, `${MONTH}(?:,? ${YEAR})?`,
  `q[1-4](?:,? ${YEAR})?`, `(?:the )?(?:next|this) (?:${PERIOD}|${WEEKDAY})`, WEEKDAY, "tomorrow", "today", `${YEAR}`,
].join("|");
const END = `(?:the )?end of (?:the )?(?:${DATE}|${PERIOD})`;
/** A word after a number that makes it a count: "up to 2048 entries", "2027 ms". */
const UNIT = "(?:[kmgt]i?b|bytes?|bits?|chars?|characters|ms|millis\\w*|s|secs?|seconds|min(?:ute)?s|hours|px|pixels|tickets?|issues?|jobs?|tests?|retries|emails?|pages?|tokens?|rows?|entries|items?|records?|messages?|events?|requests?|users?|files?|lines?|connections?|threads?|workers?|keys?|rpm|rps|qps|hz)";
/**
 * Not half of something longer: "Q1-Q3", "March-based", "Friday's", "may.yml". And
 * "a trip starting on 1 January is…" dates the trip, not the decision.
 */
const DONE = `(?![\\w–~-]|'s|\\.\\w)(?! (?:is|are|was|were|has|have|had|will|would|can|could|may|might|must|should|1[89]\\d\\d|${UNIT})\\b)`;
const re = (lead: string, body: string) => new RegExp(`\\b(${lead}) (${body})${DONE}`, "gi");
const FROM = re("from|starting(?: from| in| on)?|effective(?: from)?|as of|as from|beginning(?: in| on)?", `${END}|${DATE}`);
const UNTIL = re("until|till|up to|through|valid to|ends?(?: on)?|expires?(?: on| in)?", `${END}|${DATE}`);
const NEXT = new RegExp(`\\bfor the next (\\d{1,3}|two|three|four|six) (day|week|month)s\\b|\\bfor the next (${PERIOD})\\b`, "i");
const RANGE = new RegExp(`\\bfrom (${DATE}) (?:to|-|–) (${DATE})(?![\\w-]|'s|\\.\\w)(?! ${UNIT}\\b)`, "i");
/** "January 1 to 10": the second day borrows the month. */
const DAYSPAN = new RegExp(`\\bfrom (${MONTH}) (\\d{1,2})${ORD} (?:to|-|–) (\\d{1,2})${ORD}(?! ${MONTH})(?![\\w:-])`, "i");
/** "Move the launch from March to May", "bump the target from 2022 to 2024": the old value and the new one, not a window. */
const MOVED = /\b(?:mov(?:e|ed|es|ing)|chang(?:e|ed|es|ing)|bump(?:ed|s|ing)?|shift(?:ed|s|ing)?|postpon(?:e|ed|es|ing)|delay(?:ed|s|ing)?|push(?:ed|es|ing)?|reschedul(?:e|ed|es|ing)|slip(?:ped|s|ping)?|updat(?:e|ed|es|ing)|upgrad(?:e|ed|es|ing)|switch(?:ed|es|ing)?|extend(?:ed|s|ing)?|brought forward|bring forward)\b[^.;:,]*$/i;
/** "We used Redis until March 2026": how it was, not when a decision ends. */
const WAS = /\b(?:was|were|had|used to|(?:we|they|it|i) (?:used|ran|stayed|lived|kept|worked|supported|stored))\b(?:(?! to )[^.;:,])*$/i;
/** "Backups run from Monday to Friday" is a weekly habit, not a window. */
const HABIT = new RegExp(`\\bfrom ${WEEKDAY} (?:to|till|until|through|-|–) ${WEEKDAY}\\b`, "i");
const COUNT: Record<string, number> = { two: 2, three: 3, four: 4, six: 6 };

type Span = { start: Date; end: Date };
const day = (y: number, m: number, d: number) => new Date(y, m, d);
const plus = (d: Date, n: number) => day(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** The day, month, quarter or year a phrase names, in the writer's local time. `back`: it may already have started. */
function spanOf(phrase: string, wrote: Date, back: boolean): Span | null {
  const p = phrase.toLowerCase().replace(/^the /, "").replace(/,/g, "").replace(/\s+/g, " ").trim();
  const y = wrote.getFullYear(), today = day(y, wrote.getMonth(), wrote.getDate());
  const oneDay = (d: Date): Span => ({ start: d, end: plus(d, 1) });
  const real = (yy: number, m: number, d: number) => { const x = day(yy, m, d); return x.getMonth() === m && x.getDate() === d ? x : null; };
  /** No year given: the coming one, unless it only just went by and that reading makes sense. */
  const nearest = (make: (yy: number) => Span | null): Span | null => {
    const cur = make(y);
    if (!cur) return make(y + 1);
    if (cur.end > wrote) {
      const prev = back ? make(y - 1) : null;
      return prev && cur.start.getTime() - today.getTime() > 300 * 864e5 ? prev : cur;
    }
    return back && today.getTime() - cur.end.getTime() < 62 * 864e5 ? cur : make(y + 1);
  };
  let m: RegExpMatchArray | null;
  if ((m = p.match(/^(20\d\d)-(\d\d)-(\d\d)$/))) { const d = real(+m[1]!, +m[2]! - 1, +m[3]!); return d && oneDay(d); }
  if ((m = p.match(/^(20\d\d)$/))) return { start: day(+m[1]!, 0, 1), end: day(+m[1]! + 1, 0, 1) };
  if ((m = p.match(/^q([1-4])(?: (20\d\d))?$/))) {
    const q = (+m[1]! - 1) * 3, make = (yy: number): Span => ({ start: day(yy, q, 1), end: day(yy, q + 3, 1) });
    return m[2] ? make(+m[2]) : nearest(make);
  }
  const mon = (w: string) => MONTHS.indexOf(w.slice(0, 3));
  const dm = p.match(/^(\d{1,2})(?:st|nd|rd|th)?(?: of)? ([a-z]+)(?: (20\d\d))?$/), md = p.match(/^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?(?: (20\d\d))?$/);
  const named = dm ? [mon(dm[2]!), +dm[1]!, dm[3]] as const : md ? [mon(md[1]!), +md[2]!, md[3]] as const : null;
  if (named && named[0] >= 0) {
    const make = (yy: number): Span | null => { const d = real(yy, named[0], named[1]); return d && oneDay(d); };
    return named[2] ? make(+named[2]) : nearest(make);
  }
  if ((m = p.match(/^([a-z]+)(?: (20\d\d))?$/)) && mon(m[1]!) >= 0 && new RegExp(`^${MONTH}$`).test(m[1]!)) {
    const k = mon(m[1]!), make = (yy: number): Span => ({ start: day(yy, k, 1), end: day(yy, k + 1, 1) });
    return m[2] ? make(+m[2]) : nearest(make);
  }
  if (p === "today") return oneDay(today);
  if (p === "tomorrow") return oneDay(plus(today, 1));
  if ((m = p.match(/^(?:(next|this) )?([a-z]+)$/))) {
    const wd = DAYS.indexOf(m[2]!);
    if (wd >= 0) return oneDay(plus(today, ((wd - today.getDay() + 7) % 7) || 7));
    const k = m[1] === "next" ? 1 : 0, mo = today.getMonth();
    if (m[2] === "week") { const s = plus(today, -((today.getDay() + 6) % 7) + 7 * k); return { start: s, end: plus(s, 7) }; }
    if (m[2] === "month") return { start: day(y, mo + k, 1), end: day(y, mo + k + 1, 1) };
    if (m[2] === "quarter") { const q = Math.floor(mo / 3) * 3 + 3 * k; return { start: day(y, q, 1), end: day(y, q + 3, 1) }; }
    if (m[2] === "year") return { start: day(y + k, 0, 1), end: day(y + k + 1, 0, 1) };
  }
  return null;
}

/** When a decision applies, by its own words, or null when it doesn't say. `wrote` anchors "next month" and "from March". */
export function windowOf(text: string, wrote: Date): Window | null {
  const t = text.replace(/[’]/g, "'").replace(/\s+/g, " ").replace(DAYSPAN, "from $1 $2 to $1 $3");
  if (HABIT.test(t)) return null;
  /** What the match can't be a date of, from the words before it and its own. */
  const not = (at: number, lead: string, phrase: string) =>
    (/^up to$/i.test(lead) && /^20\d\d$/.test(phrase)) // "up to 2048" is a limit
    || (phrase === "may" && /^ \w/.test(t.slice(at + lead.length + 1 + phrase.length))); // "requests starting may be retried"
  const said: string[] = [];
  let from: Date | undefined, until: Date | undefined;
  /** "Until Friday" keeps Friday; "until March" stops when March starts; "through March" keeps it. */
  const last = (lead: string, phrase: string, after = wrote): Date | undefined => {
    const atEnd = phrase.match(/^(?:the )?end of (?:the )?(.+)$/i);
    const s = spanOf(atEnd ? atEnd[1]! : phrase, after, false);
    if (!s) return undefined;
    const oneDay = s.end.getTime() - s.start.getTime() < 26 * 36e5;
    return atEnd || oneDay || /^(?:through|ends?|expires?|valid to)/i.test(lead) ? s.end : s.start;
  };
  const range = t.match(RANGE);
  if (range && MOVED.test(t.slice(0, range.index))) return null;
  // Bare numbers that started years ago are a range of something else, like ports.
  if (range && /^20\d\d$/.test(range[1]!) && /^20\d\d$/.test(range[2]!) && +range[1]! < wrote.getFullYear() - 2) return null;
  if (range) {
    const a = spanOf(range[1]!, wrote, true), b = a && spanOf(range[2]!, a.start, false);
    if (a && b && b.end > a.start) { from = a.start; until = b.end; said.push(range[0]); }
  }
  if (!range) {
    for (const m of t.matchAll(FROM)) {
      if (not(m.index, m[1]!, m[2]!)) continue;
      const atEnd = m[2]!.match(/^(?:the )?end of (?:the )?(.+)$/i);
      const s = spanOf(atEnd ? atEnd[1]! : m[2]!, wrote, true);
      const at = s && (atEnd ? s.end : s.start);
      // "Images from July 17" says where they came from. A start that has passed changes nothing anyway.
      if (at && at <= wrote && /^from$/i.test(m[1]!)) continue;
      if (at) { from = at; said.push(m[0]); break; }
    }
    for (const m of t.matchAll(UNTIL)) {
      if (not(m.index, m[1]!, m[2]!) || WAS.test(t.slice(0, m.index))) continue;
      // "From October until March" ends in the March after that October.
      const d = last(m[1]!, m[2]!, from && from > wrote && t.indexOf(said[0]!) < m.index ? from : wrote);
      if (d) { until = d; said.push(m[0]); break; }
    }
    const n = until ? null : t.match(NEXT);
    if (n) {
      const today = day(wrote.getFullYear(), wrote.getMonth(), wrote.getDate()), k = n[1] ? COUNT[n[1].toLowerCase()] ?? Number(n[1]) : 1, unit = (n[2] ?? n[3])!.toLowerCase();
      until = unit === "day" ? plus(today, k) : unit === "week" ? plus(today, 7 * k) : day(today.getFullYear(), today.getMonth() + k * (unit === "year" ? 12 : unit === "quarter" ? 3 : 1), today.getDate());
      said.push(n[0]);
    }
  }
  // "Until March, then from April" is two decisions in one line; don't guess which is meant.
  if (from && until && until <= from) return null;
  if (!from && !until) return null;
  return { ...(from ? { from: from.toISOString() } : {}), ...(until ? { until: until.toISOString() } : {}), said };
}

/** Word for word the same, give or take two letters in a word: a correction, not a new decision. Numbers have to match. */
function onlyRespelled(a: string, b: string): boolean {
  const split = (t: string) => t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [], x = split(a), y = split(b);
  return x.length === y.length && x.every((w, i) => w === y[i] || (w.length > 3 && !/\d/.test(w + y[i]!) && !new RegExp(`^(?:${MONTH}|${WEEKDAY})$`).test(y[i]!) && within2(w, y[i]!)));
}
/** At most two letters added, dropped or changed. */
function within2(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) { const next = [i + 1]; for (let j = 0; j < b.length; j++) next.push(Math.min(row[j]! + (a[i] === b[j] ? 0 : 1), next[j]! + 1, row[j + 1]! + 1)); row = next; }
  return row[b.length]! <= 2;
}

const cache = new WeakMap<Entry, { version: number; window: Window | null }>();
/** The window of a decision, read from its latest wording and when that was written. */
export function windowOfEntry(e: Entry): Window | null {
  if (e.kind !== "decided") return null;
  const hit = cache.get(e);
  if (hit?.version === e.version) return hit.window;
  let window = windowOf(e.text, new Date(e.history.at(-1)?.at ?? e.createdAt));
  // Fixing a typo in May doesn't move "until March" to next year. Saying it again in new words does.
  for (let i = e.history.length - 2; window && i >= 0 && onlyRespelled(e.history[i]!.text, e.text); i--) window = windowOf(e.history[i]!.text, new Date(e.history[i]!.at));
  cache.set(e, { version: e.version, window });
  return window;
}

/**
 * Whether a decision is in force at `at`. A replacement counts from the day it
 * starts, so the old decision holds until then. An end date stops counting
 * once someone has answered "does this still hold?" after it passed.
 */
export function standing(state: WorkspaceState, e: Entry, at: Date): Standing {
  const t = at.getTime(), w = windowOfEntry(e);
  const next = e.supersededBy ? state.entries.get(e.supersededBy) : undefined;
  if (e.supersededBy) {
    const starts = next && windowOfEntry(next)?.from;
    if (!starts || Date.parse(starts) <= t) return { now: "replaced", by: e.supersededBy };
    if (!w?.until || Date.parse(w.until) > t) return { now: "holds", until: w?.until && w.until < starts ? w.until : starts, by: e.supersededBy };
  } else if (e.status === "proposed" || e.status === "unresolved") return { now: "open" };
  if (w?.from && Date.parse(w.from) > t) return { now: "later", from: w.from };
  if (w?.until && Date.parse(w.until) <= t) {
    const asked = e.memory?.reviews ? Date.parse(e.memory.lastReview) : 0;
    if (asked < Date.parse(w.until)) return { now: "ended", at: w.until };
    return { now: "holds" };
  }
  return { now: "holds", ...(w?.until ? { until: w.until } : {}) };
}

/** Two windows with no moment in common can't contradict each other. */
export function apart(a: Window | null, b: Window | null): boolean {
  return !!((a?.until && b?.from && a.until <= b.from) || (b?.until && a?.from && b.until <= a.from));
}
